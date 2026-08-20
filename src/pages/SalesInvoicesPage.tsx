import { AppSelect } from '../components/AppSelect'
import {
  CheckCircle2,
  CircleAlert,
  Download,
  Edit3,
  Eye,
  FilePlus2,
  LockKeyhole,
  Plus,
  ReceiptText,
  Search,
  ShieldCheck,
  Ship,
  Trash2,
} from "lucide-react";
import { type RefObject, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { Link, MemoryRouter, useNavigate, useSearchParams } from "react-router-dom";
import { DocumentCompanyHeader } from "../components/DocumentCompanyHeader";
import { createUuid } from "../lib/uuid";
import { addressWithOptionalCity } from "../lib/shipment-destination";
import {
  Button,
  Card,
  ConfirmDialog,
  Drawer,
  EmptyState,
  ExportMenu,
  FilterBar,
  PageHeader,
  Pagination,
  PdfDownloadButton,
  RecordActionsMenu,
  StatusPill,
  WorkspaceSpotlight,
} from "../components/ui";
import { useApp } from "../context/AppContext";
import { useAuth } from "../context/AuthContext";
import { useOperations } from "../context/OperationsContext";
import { usePagination } from "../hooks/usePagination";
import { branchCurrencies } from "../lib/branch-scope";
import { formatPersonName } from "../lib/client-matching";
import {
  companyDocumentInfo,
  companyPaymentAccounts,
} from "../lib/company";
import { money } from "../lib/format";
import {
  buildInvoiceFreightModeIndex,
  freightModeFilterOptions,
  matchesFreightMode,
  type FreightModeFilter,
} from "../lib/freight-mode";
import { linkedInvoiceEditorPath } from "../lib/invoice-editor";
import { downloadRenderedDocumentPdf } from "../lib/rendered-document-pdf";
import { newestSalesFirst } from "../lib/sales-history";
import { seaShipmentChargeUnit } from "../lib/shipment-pricing";
import type {
  Customer,
  CustomerShipment,
  Invoice,
  InvoiceLineItem,
  Receipt,
} from "../types";

function paymentTone(status: Invoice["paymentStatus"]) {
  return status === "Paid" || status === "Credit used"
    ? "green"
    : status === "Overdue"
      ? "red"
      : status === "Part paid" || status === "Credit part used"
        ? "blue"
        : status === "Credit available"
          ? "violet"
          : "amber";
}

function fallbackLines(invoice: Invoice, shipment?: CustomerShipment): InvoiceLineItem[] {
  const customerDescription = shipment?.description || shipment?.contents;
  return invoice.lineItems?.length
    ? invoice.lineItems.map((line, index) => ({
        ...line,
        description:index === 0 && customerDescription &&
          /^logistics service(?: payment)?$/i.test(line.description.trim())
          ? customerDescription
          : line.description,
      }))
    : [
        {
          id: `${invoice.id}-legacy`,
          description: shipment?.description
            || shipment?.contents
            || invoice.notes
            || (invoice.legacySource ? "Imported shipment charge" : "Shipment charge"),
          quantity: 1,
          unit: shipment?.pricingMethod === "Weight"
            ? "kg"
            : seaShipmentChargeUnit(shipment),
          unitPrice: invoice.amount,
          discountAmount: 0,
          vatRate: 0,
        },
      ];
}

function shipmentLifecycleLabel(shipment?: CustomerShipment) {
  if (!shipment) return ''
  if (shipment.status === 'On the way') return 'Shipped · On the move'
  if (shipment.status === 'Arrived') return 'Shipped · Arrived'
  if (shipment.status === 'Delivered') return 'Delivered'
  if (shipment.status === 'Cancelled') return 'Cancelled'
  return 'At warehouse'
}

function InvoiceSheet({
  invoice,
  customer,
  shipment,
  receipts,
  canManagePayments,
  documentRef,
}: {
  invoice: Invoice;
  customer?: Customer;
  shipment?: CustomerShipment;
  receipts: Receipt[];
  canManagePayments: boolean;
  documentRef?: RefObject<HTMLElement | null>;
}) {
  const lines = fallbackLines(invoice, shipment);
  const usedPhysicalLineIds = new Set<string>();
  const takePhysicalLine = (
    preferred: (line: InvoiceLineItem) => boolean,
    fallback: (line: InvoiceLineItem) => boolean,
  ) => {
    const matchingLine = lines.find(
      (line) => !usedPhysicalLineIds.has(line.id) && preferred(line),
    ) ?? lines.find(
      (line) => !usedPhysicalLineIds.has(line.id) && fallback(line),
    );
    if (matchingLine) usedPhysicalLineIds.add(matchingLine.id);
    return matchingLine;
  };
  const physicalEntries = shipment?.service === "Air freight"
    ? (shipment.airPackages ?? []).map((entry, index) => {
        const entryName = (entry.description || `Box ${index + 1}`)
          .trim()
          .toLowerCase();
        const invoiceLine = takePhysicalLine(
          (line) =>
            line.unit.trim().toLowerCase() === "kg" &&
            line.description.trim().toLowerCase().startsWith(entryName),
          (line) =>
            line.unit.trim().toLowerCase() === "kg" &&
            !/minimum air weight/i.test(line.description),
        );
        return {
          id: entry.id,
          description: entry.description || `Box ${index + 1}`,
          size: "Air package",
          quantity: entry.quantity,
          actualWeightKg: entry.actualWeightKg,
          volumetricWeightKg: entry.volumetricWeightKg,
          chargeableWeightKg: entry.chargeableWeightKg,
          rate: invoiceLine?.unitPrice ?? 0,
          discountAmount: invoiceLine?.discountAmount ?? entry.discountAmount ?? 0,
          amount: invoiceLine
            ? Math.max(0,invoiceLine.quantity * invoiceLine.unitPrice -
              (invoiceLine.discountAmount ?? 0)) *
              (1 + invoiceLine.vatRate / 100)
            : 0,
        };
      })
    : shipment?.service === "Sea freight"
      ? (shipment.seaEntries ?? []).map((entry) => {
          const entryName = (entry.description || `${entry.size} box`)
            .trim()
            .toLowerCase();
          const invoiceLine = takePhysicalLine(
            (line) => line.description.trim().toLowerCase() === entryName,
            (line) =>
              ["box", "item", "piece"].some((unit) =>
                line.unit.trim().toLowerCase().includes(unit),
              ) ||
              Math.abs(
                line.quantity * line.unitPrice - entry.quantity * entry.amount,
              ) < 0.005,
          );
          return {
            id: entry.id,
            description: entry.description || `${entry.size} box`,
            size: entry.size,
            quantity: entry.quantity,
            actualWeightKg: undefined,
            volumetricWeightKg: undefined,
            chargeableWeightKg: undefined,
            rate: entry.amount,
            discountAmount: invoiceLine?.discountAmount ?? entry.discountAmount ?? 0,
            amount: invoiceLine
              ? Math.max(0,invoiceLine.quantity * invoiceLine.unitPrice -
                (invoiceLine.discountAmount ?? 0)) *
                (1 + invoiceLine.vatRate / 100)
              : Math.max(0,entry.quantity * entry.amount - (entry.discountAmount ?? 0)),
          };
        })
      : [];
  const additionalChargeLines = physicalEntries.length
    ? lines.filter((line) => !usedPhysicalLineIds.has(line.id))
    : lines;
  const shipmentEntriesTotal = physicalEntries.reduce(
    (sum, entry) => sum + entry.amount,
    0,
  );
  const additionalChargesTotal = additionalChargeLines.reduce(
    (sum, line) =>
      sum + Math.max(0,line.quantity * line.unitPrice - (line.discountAmount ?? 0)) *
        (1 + line.vatRate / 100),
    0,
  );
  const grossSubtotal = lines.reduce(
    (sum, line) => sum + line.quantity * line.unitPrice,
    0,
  );
  const itemDiscountAmount = lines.reduce(
    (sum,line) => sum + Math.min(
      line.quantity * line.unitPrice,
      Math.max(0,line.discountAmount ?? 0),
    ),
    0,
  );
  const subtotal = grossSubtotal - itemDiscountAmount;
  const vat = lines.reduce(
    (sum, line) => sum +
      (Math.max(0,line.quantity * line.unitPrice - (line.discountAmount ?? 0)) *
        line.vatRate) / 100,
    0,
  );
  const discountAmount = Math.max(
    0,
    invoice.discountAmount ?? subtotal + vat - invoice.amount,
  );
  const paid = Math.max(
    0,
    invoice.amount - invoice.balance - (invoice.creditApplied ?? 0),
  );
  const isCredit = invoice.invoiceType === "Credit note";
  const shipmentQuantity = invoice.shipmentQuantity ?? shipment?.pieces;
  const actualWeightKg = invoice.actualWeightKg ?? shipment?.actualWeightKg;
  const shipmentContents = invoice.shipmentContents ?? shipment?.contents;
  const destinationCity = shipment?.city ?? invoice.destinationCity;
  const deliveryAddress = addressWithOptionalCity(
    invoice.deliveryAddress ?? shipment?.deliveryAddress ?? "",
    shipment?.deliveryCity,
  );

  return (
    <div className="invoice-preview-shell">
      <article className="invoice-print-area" ref={documentRef}>
        <DocumentCompanyHeader />

        <div className="invoice-reference-title">
          <div>
            <span>{isCredit ? "CREDIT NOTE" : "TAX INVOICE"}</span>
            <strong>{invoice.id}</strong>
          </div>
          <div className="invoice-reference-statuses">
            <small>Payment · {invoice.paymentStatus}</small>
            {shipment ? <small>Shipment · {shipmentLifecycleLabel(shipment)}</small> : null}
          </div>
        </div>

        <section className="invoice-overview" aria-label="Invoice overview">
          <div className="invoice-overview-primary">
            <div className="invoice-party-card">
              <span>BILL TO</span>
              <strong>{invoice.customer}</strong>
              <div className="invoice-party-contact">
                {(invoice.customerPhone || customer?.phone) && (
                  <p>{invoice.customerPhone || customer?.phone}</p>
                )}
                {(invoice.customerEmail || customer?.email) && (
                  <p>{invoice.customerEmail || customer?.email}</p>
                )}
              </div>
            </div>
            <div className="invoice-meta-card">
              <div>
                <span>Issued</span>
                <strong>{invoice.issued}</strong>
              </div>
              <div>
                <span>Due</span>
                <strong>{invoice.due}</strong>
              </div>
              <div>
                <span>Service</span>
                <strong>{shipment?.service || "Shipment service"}</strong>
              </div>
              {invoice.referredByName && (
                <div className="invoice-meta-wide">
                  <span>Referral</span>
                  <strong>
                    {invoice.referredByName} · {invoice.loyaltyPointsAwarded ?? 0}{" "}
                    loyalty points
                  </strong>
                </div>
              )}
            </div>
          </div>

          {!isCredit && (
            <div className="invoice-shipment-facts">
              <div className="invoice-shipment-fact-quantity">
                <span>Quantity</span>
                <strong>{shipmentQuantity ?? lines[0]?.quantity ?? "—"}</strong>
              </div>
              <div className="invoice-shipment-fact-weight">
                <span>Actual kg</span>
                <strong>{actualWeightKg != null ? actualWeightKg.toFixed(3) : "—"}</strong>
              </div>
              <div className="invoice-shipment-fact-city">
                <span>Destination state / country</span>
                <strong>{destinationCity || "—"}</strong>
              </div>
              <div className="invoice-shipment-fact-address">
                <span>Final delivery address</span>
                <strong>{deliveryAddress || "Hub pickup"}</strong>
              </div>
              <div className="invoice-shipment-fact-payment">
                <span>Payment method</span>
                <strong>{invoice.paymentMethod}</strong>
              </div>
              <div className="invoice-shipment-fact-contents">
                <span>Contents</span>
                <strong>{shipmentContents || "Not separately supplied"}</strong>
              </div>
            </div>
          )}
        </section>

        {(physicalEntries.length > 0 || additionalChargeLines.length > 0) && (
          <section className="invoice-entry-breakdown">
            <div className="invoice-entry-breakdown-head">
              <div>
                <span>INVOICE ITEMS</span>
                <strong>Shipment entries and approved charges in one list</strong>
              </div>
              <small>
                {shipment?.service === "Air freight"
                  ? "Each Air entry keeps its weights; charges are added as normal rows."
                  : shipment?.service === "Sea freight"
                    ? "Each Sea box size or item keeps its own quantity and price."
                    : "Every invoice line is shown once."}
              </small>
            </div>
            <div className="invoice-line-table-wrap">
              <table className="invoice-line-table invoice-entry-table">
                <thead>
                  <tr>
                    <th>Entry</th>
                    {shipment?.service === "Sea freight" && <th>Size / item</th>}
                    <th>Qty</th>
                    {shipment?.service === "Air freight" && (
                      <>
                        <th>Actual kg</th>
                        <th>Volumetric kg</th>
                        <th>Charged kg</th>
                      </>
                    )}
                    <th>Rate</th>
                    <th>Discount</th>
                    <th>After discount</th>
                  </tr>
                </thead>
                <tbody>
                  {physicalEntries.map((entry) => (
                    <tr key={entry.id}>
                      <td data-label="Entry">{entry.description}</td>
                      {shipment?.service === "Sea freight" && <td data-label="Size / item">{entry.size}</td>}
                      <td data-label="Quantity">{entry.quantity}</td>
                      {shipment?.service === "Air freight" && (
                        <>
                          <td data-label="Actual kg">{entry.actualWeightKg ?? "—"}</td>
                          <td data-label="Volumetric kg">{entry.volumetricWeightKg ?? "—"}</td>
                          <td data-label="Charged kg">{entry.chargeableWeightKg ?? "—"}</td>
                        </>
                      )}
                      <td data-label="Rate">{money(entry.rate, invoice.currency)}</td>
                      <td data-label="Discount">{money(entry.discountAmount, invoice.currency)}</td>
                      <td data-label="After discount">{money(entry.amount, invoice.currency)}</td>
                    </tr>
                  ))}
                  {additionalChargeLines.map((line) => {
                    const lineTotal = Math.max(
                      0,
                      line.quantity * line.unitPrice - (line.discountAmount ?? 0),
                    ) * (1 + line.vatRate / 100);
                    return (
                      <tr className="invoice-charge-row" key={line.id}>
                        <td data-label="Entry">{line.description}</td>
                        {shipment?.service === "Sea freight" && <td data-label="Size / item">{line.unit}</td>}
                        <td data-label="Quantity">{line.quantity}</td>
                        {shipment?.service === "Air freight" && (
                          <>
                            <td data-label="Actual kg">—</td>
                            <td data-label="Volumetric kg">—</td>
                            <td data-label="Charged kg">—</td>
                          </>
                        )}
                        <td data-label="Rate">{money(line.unitPrice, invoice.currency)}</td>
                        <td data-label="Discount">{money(line.discountAmount ?? 0, invoice.currency)}</td>
                        <td data-label="After discount">{money(lineTotal, invoice.currency)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}

        <section className="invoice-settlement invoice-settlement-totals-only">
          <div className="invoice-financial-summary">
            <div className="invoice-financial-summary-head">
              <div>
                <span>{isCredit ? "CREDIT SUMMARY" : "PAYMENT SUMMARY"}</span>
                <strong>{isCredit ? "Credit balance" : "Invoice balance"}</strong>
              </div>
              <small>{isCredit ? "Available credit after use" : "Total charged, payments received and amount remaining"}</small>
            </div>
            {!isCredit && (
              <div className="invoice-financial-breakdown" aria-label="Invoice calculation">
                <div><span>{shipment?.service === "Sea freight" ? "Boxes and items" : "Shipment"}</span><strong>{money(shipmentEntriesTotal, invoice.currency)}</strong></div>
                {additionalChargesTotal > 0 && <div><span>Additional charges</span><strong>{money(additionalChargesTotal, invoice.currency)}</strong></div>}
                <div><span>Rows before discounts</span><strong>{money(grossSubtotal, invoice.currency)}</strong></div>
                {itemDiscountAmount > 0 && <div className="discount"><span>Item discounts</span><strong>−{money(itemDiscountAmount, invoice.currency)}</strong></div>}
                {discountAmount > 0 && <div className="discount"><span>Final discount</span><strong>−{money(discountAmount, invoice.currency)}</strong></div>}
                {vat > 0 && <div><span>VAT included</span><strong>{money(vat, invoice.currency)}</strong></div>}
              </div>
            )}
            <div className="invoice-totals">
            {isCredit ? (
              <>
                <div className="invoice-final-amount">
                  <span>Credit total</span>
                  <strong>{money(invoice.amount, invoice.currency)}</strong>
                </div>
                <div>
                  <span>Credit used</span>
                  <strong>
                    {money(invoice.amount - invoice.balance, invoice.currency)}
                  </strong>
                </div>
                <div className="invoice-balance">
                  <span>Credit available</span>
                  <strong>{money(invoice.balance, invoice.currency)}</strong>
                </div>
              </>
            ) : (
              <>
                <div className="invoice-final-amount">
                  <span>Total</span>
                  <strong>{money(invoice.amount, invoice.currency)}</strong>
                </div>
                <div>
                  <span>Paid</span>
                  <strong>{money(paid, invoice.currency)}</strong>
                </div>
                <div className={`invoice-balance ${invoice.balance <= 0 ? "settled" : "outstanding"}`}>
                  <span>Balance</span>
                  <strong>{money(invoice.balance, invoice.currency)}</strong>
                </div>
              </>
            )}
            </div>
          </div>
        </section>

        <section className="invoice-receipt-history no-print" aria-label="Internal payment history">
          <div className="invoice-entry-breakdown-head">
            <div>
              <span>RECEIPTS ON THIS INVOICE</span>
              <strong>Every payment remains linked to {invoice.id}</strong>
            </div>
            <div className="invoice-receipt-history-actions">
              <small>{receipts.length} receipt{receipts.length === 1 ? "" : "s"}</small>
              {canManagePayments && !isCredit && invoice.balance > 0 && (
                <Link
                  className="button button-primary button-sm no-print"
                  to={`/sales/receipts?invoice=${encodeURIComponent(invoice.id)}&action=payment`}
                >
                  <ReceiptText size={13} />
                  Add payment
                </Link>
              )}
            </div>
          </div>
          {receipts.length ? (
            <div className="invoice-line-table-wrap">
              <table className="invoice-line-table invoice-receipt-table">
                <thead>
                  <tr>
                    <th>Receipt</th>
                    <th>Issued</th>
                    <th>Method</th>
                    <th>Amount received</th>
                    <th>Remaining invoice balance</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {receipts.map((receipt) => (
                    <tr key={receipt.receiptNumber}>
                      <td>
                        <Link to={`/sales/receipts?receipt=${receipt.receiptNumber}&edit=1`}>
                          {receipt.receiptNumber}
                        </Link>
                      </td>
                      <td>{receipt.issuedAt}</td>
                      <td>{receipt.paymentMethod}</td>
                      <td>{money(receipt.amount, receipt.currency)}</td>
                      <td>
                        {receipt.balanceAfterPayment === undefined
                          ? "—"
                          : money(receipt.balanceAfterPayment, receipt.currency)}
                      </td>
                      <td>{receipt.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <EmptyState compact className="invoice-receipt-empty" icon={<ReceiptText size={18}/>} eyebrow="Payment history ready" title="No payment receipts yet" description="The first recorded payment will create a numbered receipt and keep it linked to this invoice."/>}
        </section>

        {invoice.notes && (
          <section className="invoice-notes">
            <span>NOTE</span>
            <p>{invoice.notes}</p>
          </section>
        )}
        <section className="receipt-reference-footer invoice-reference-footer">
          <div className="receipt-reference-bank-list">
            {companyPaymentAccounts.map((account) => (
              <article className={account.currency === invoice.currency ? "active" : undefined} key={account.currency}>
                <strong>Bank Detail For {account.currency === "GBP" ? "Pounds" : account.currency === "NGN" ? "Naira" : "Dollar"} Payment</strong>
                {account.paymentNote && <small>{account.paymentNote}</small>}
                <dl>
                  <div><dt>Bank Name</dt><dd>{account.bankName}</dd></div>
                  <div><dt>Account Name</dt><dd>{account.accountName}</dd></div>
                  <div><dt>Account No.</dt><dd>{account.accountNumber}</dd></div>
                  {account.sortCode && <div><dt>Sort / Branch Code</dt><dd>{account.sortCode}</dd></div>}
                  {account.swiftCode && <div><dt>Swift Code</dt><dd>{account.swiftCode}</dd></div>}
                </dl>
              </article>
            ))}
          </div>
          <aside className="receipt-reference-disclaimer">
            <strong>Disclaimer Notice</strong>
            <p>{companyDocumentInfo.customerDocumentNotice}</p>
          </aside>
        </section>

        <footer className="invoice-document-footer">
          <div>
            <strong>Thank you for choosing BiGSAM.</strong>
            <p>Keep {invoice.id} as the reference for payment and support.</p>
          </div>
          <p>
            Services are subject to current BiGSAM terms and applicable carrier
            conditions. This document keeps a unique number and a recorded
            activity log.
          </p>
        </footer>
      </article>
    </div>
  );
}

export async function downloadInvoiceSheetPdf({
  invoice,
  customer,
  shipment,
  receipts,
  canManagePayments,
}: {
  invoice: Invoice;
  customer?: Customer;
  shipment?: CustomerShipment;
  receipts: Receipt[];
  canManagePayments: boolean;
}) {
  const host = document.createElement("div");
  host.setAttribute("aria-hidden", "true");
  Object.assign(host.style, {
    position: "fixed",
    left: "-10000px",
    top: "0",
    width: "760px",
    visibility: "hidden",
    pointerEvents: "none",
  });
  document.body.appendChild(host);
  const root = createRoot(host);
  try {
    flushSync(() => root.render(
      <MemoryRouter>
        <InvoiceSheet
          invoice={invoice}
          customer={customer}
          shipment={shipment}
          receipts={receipts}
          canManagePayments={canManagePayments}
        />
      </MemoryRouter>,
    ));
    const source = host.querySelector<HTMLElement>(".invoice-print-area");
    if (!source) throw new Error("The invoice print template could not be prepared.");
    await downloadRenderedDocumentPdf(source, `${invoice.id}.pdf`);
  } finally {
    root.unmount();
    host.remove();
  }
}

function InvoiceDetails({
  invoice,
  onClose,
  onEdit,
  canEdit,
}: {
  invoice: Invoice | null;
  onClose: () => void;
  onEdit: () => void;
  canEdit: boolean;
}) {
  const { manifests, customers, customerShipments, receipts } = useOperations();
  const { notify } = useApp();
  const documentRef = useRef<HTMLElement>(null);
  const [pdfDownloading, setPdfDownloading] = useState(false);
  if (!invoice) return null;
  const manifest = manifests.find((item) =>
    item.lineItems.some((line) => line.invoiceNumber === invoice.id),
  );
  const customer = customers.find((item) => item.id === invoice.customerId);
  const shipment = customerShipments.find((item) => item.id === invoice.id);
  const invoiceReceipts = receipts
    .filter((item) => item.invoiceId === invoice.id)
    .sort((left, right) => left.issuedAt.localeCompare(right.issuedAt));
  const downloadPdf = async () => {
    if (pdfDownloading) return;
    if (!documentRef.current) {
      notify({
        title: "Invoice PDF is not ready",
        detail: "Wait for the invoice preview to finish loading, then try again.",
        tone: "danger",
      });
      return;
    }

    setPdfDownloading(true);
    try {
      await downloadRenderedDocumentPdf(documentRef.current, `${invoice.id}.pdf`);
      notify({
        title: `${invoice.id} downloaded`,
        detail: "The invoice PDF is ready in your Downloads folder.",
        presentation: "toast",
      });
    } catch (error) {
      notify({
        title: "Invoice PDF could not be downloaded",
        detail: error instanceof Error ? error.message : "Please try again.",
        tone: "danger",
      });
    } finally {
      setPdfDownloading(false);
    }
  };
  return (
    <Drawer
      open
      onClose={onClose}
      title={invoice.id}
      description={`${invoice.customer} · ${invoice.invoiceType} · ${invoice.currency}`}
      width="xl"
      footer={
        <>
          <Button onClick={onClose}>Close</Button>
          {canEdit && (
            <Button onClick={onEdit}>
              <Edit3 size={15} />
              Edit invoice
            </Button>
          )}
          {invoice.invoiceType === "Sales invoice" && (
            <PdfDownloadButton
              loading={pdfDownloading}
              onClick={() => void downloadPdf()}
            />
          )}
          {invoice.invoiceType === "Sales invoice" && (
            <Link
              className="button button-primary button-md"
              to={
                manifest
                  ? `/operations/manifests/${manifest.id}`
                  : "/operations/manifests"
              }
            >
              <Ship size={15} />
              {manifest ? "View shipment manifest" : "Attach to shipment later"}
            </Link>
          )}
        </>
      }
    >
      <InvoiceSheet
        invoice={invoice}
        customer={customer}
        shipment={shipment}
        receipts={invoiceReceipts}
        canManagePayments={canEdit}
        documentRef={documentRef}
      />
    </Drawer>
  );
}

function newLine(
  description = "",
  unit = "box / item",
  unitPrice = 0,
  vatRate = 0,
): InvoiceLineItem {
  return {
    id: createUuid(),
    description,
    quantity: 1,
    unit,
    unitPrice,
    discountAmount: 0,
    vatRate,
  };
}

function EditInvoiceDrawer({
  invoice,
  onClose,
}: {
  invoice: Invoice | null;
  onClose: () => void;
}) {
  const { receipts, customers, customerShipments, updateInvoice } = useOperations();
  const { notify } = useApp();
  const { user } = useAuth();
  const [contactName] = useState(
    invoice?.customerContactName ?? invoice?.customer ?? "",
  );
  const [phone] = useState(invoice?.customerPhone ?? "");
  const [due, setDue] = useState(invoice?.dueDate ?? "");
  const linkedShipment = invoice ? customerShipments.find((item) => item.id === invoice.id) : undefined;
  const linkedCustomer = invoice ? customers.find((item) => item.id === invoice.customerId) : undefined;
  const [lines, setLines] = useState<InvoiceLineItem[]>(
    invoice ? fallbackLines(invoice, linkedShipment).map((item) => ({ ...item })) : [],
  );
  const [reason, setReason] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  if (!invoice) return null;
  const hasRecordedPayment =
    receipts.some((item) => item.invoiceId === invoice.id) ||
    invoice.balance < invoice.amount ||
    ["Paid", "Part paid", "Credit part used", "Credit used"].includes(
      invoice.paymentStatus,
    );
  const grossSubtotal = lines.reduce(
    (sum, line) => sum + line.quantity * line.unitPrice,
    0,
  );
  const itemDiscountAmount = lines.reduce(
    (sum,line) => sum + Math.max(0,line.discountAmount ?? 0),
    0,
  );
  const subtotal = Math.max(0,grossSubtotal-itemDiscountAmount);
  const vat = lines.reduce(
    (sum,line) => sum +
      (Math.max(0,line.quantity*line.unitPrice-(line.discountAmount??0))*line.vatRate)/100,
    0,
  );
  const total = Number(Math.max(
    0,
    subtotal + vat - (invoice.discountAmount ?? 0),
  ).toFixed(2));
  const validLines =
    lines.length > 0 &&
    lines.every(
      (line) =>
        line.description.trim().length >= 3 &&
        line.quantity > 0 &&
        line.unit.trim() &&
        line.unitPrice > 0 &&
        (line.discountAmount ?? 0) >= 0 &&
        (line.discountAmount ?? 0) <= line.quantity * line.unitPrice &&
        line.vatRate >= 0,
    );
  const valid = Boolean(
    formatPersonName(contactName) &&
      phone.trim().length >= 7 &&
      due.trim() &&
      validLines &&
      total > 0 &&
      reason.trim().length >= 8,
  );
  const updateLine = (id: string, patch: Partial<InvoiceLineItem>) =>
    setLines((items) =>
      items.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    );
  const save = async () => {
    if (!valid) return;
    const ok = await updateInvoice(
      invoice.id,
      {
        invoiceType: invoice.invoiceType,
        amount: hasRecordedPayment ? invoice.amount : total,
        balance: hasRecordedPayment ? invoice.balance : total,
        due: new Intl.DateTimeFormat("en-GB", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        }).format(new Date(`${due.trim()}T12:00:00`)),
        dueDate: due.trim(),
        status: invoice.status,
        paymentStatus: invoice.paymentStatus,
        paymentMethod: invoice.paymentMethod,
        paymentReference: invoice.paymentReference,
        customerContactName: formatPersonName(contactName),
        customerPhone: phone.trim(),
        lineItems: hasRecordedPayment ? undefined : lines,
        editReason: reason.trim(),
      },
      user?.fullName ?? "Sales staff",
    );
    setConfirmOpen(false);
    notify({
      title: ok ? "Invoice updated" : "Invoice was not updated",
      detail: ok
        ? `${invoice.id} was checked, saved and added to the activity log.`
        : "The totals, payment protection or required checks did not pass.",
      tone: ok ? "success" : "warning",
    });
    if (ok) onClose();
  };
  return (
    <>
    <Drawer
      open
      onClose={onClose}
      title={`Edit ${invoice.id}`}
      description="The invoice number, customer record, branch and currency stay protected"
      width="xl"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!valid} onClick={() => setConfirmOpen(true)}>
            <CheckCircle2 size={15} />
            Review changes
          </Button>
        </>
      }
    >
      <div className="invoice-number-rule">
        <LockKeyhole size={17} />
        <div>
          <strong>Protected invoice identity</strong>
          <span>
            {invoice.id} · {linkedCustomer?.clientNumber || invoice.customer} · {invoice.issuerBranch} ·{" "}
            {invoice.currency}. These details cannot be changed.
          </span>
        </div>
      </div>
      {hasRecordedPayment && (
        <div className="shipment-attempt-alert">
          <ShieldCheck size={17} />
          <div>
            <strong>Payment records protect the totals</strong>
            <span>
              Contact details, due date and note can be corrected. Item prices
              and totals stay locked because a receipt or payment already
              exists.
            </span>
          </div>
        </div>
      )}
      <div className="form-section">
        <div className="form-grid">
          <div>
            <label className="field-label" htmlFor="edit-invoice-contact">
              Customer name
            </label>
            <input
              id="edit-invoice-contact"
              className="field-input protected-output"
              readOnly
              value={contactName}
            />
            <small className="field-help">Update customer identity from Contacts so every linked record stays aligned.</small>
          </div>
          <div>
            <label className="field-label" htmlFor="edit-invoice-phone">
              Customer phone number
            </label>
            <input
              id="edit-invoice-phone"
              className="field-input protected-output"
              readOnly
              value={phone}
            />
          </div>
          <div>
            <label className="field-label" htmlFor="edit-invoice-due">
              Due date
            </label>
            <input
              id="edit-invoice-due"
              type="date"
              className="field-input"
              value={due}
              onChange={(event) => setDue(event.target.value)}
            />
          </div>
          <div>
            <label className="field-label">Payment state</label>
            <input
              className="field-input protected-output"
              readOnly
              value={`${invoice.paymentStatus} · balance ${money(invoice.balance, invoice.currency)}`}
            />
          </div>
        </div>
      </div>
      <div className="form-section invoice-builder">
        <div className="invoice-builder-heading">
          <div>
            <span>INVOICE ITEMS</span>
            <strong>
              {hasRecordedPayment
                ? "Protected by the payment record"
                : "Edit descriptions, quantities and prices"}
            </strong>
          </div>
          <Button
            size="sm"
            disabled={hasRecordedPayment}
            onClick={() => setLines((items) => [...items, newLine()])}
          >
            <Plus size={13} />
            Add item
          </Button>
        </div>
        <div className="invoice-line-editor">
          {lines.map((line, index) => (
            <div className="invoice-line-edit" key={line.id}>
              <div className="invoice-line-number">{index + 1}</div>
              <div className="invoice-line-description">
                <label
                  className="field-label"
                  htmlFor={`edit-line-description-${line.id}`}
                >
                  Description
                </label>
                <input
                  id={`edit-line-description-${line.id}`}
                  className="field-input"
                  readOnly={hasRecordedPayment}
                  value={line.description}
                  onChange={(event) =>
                    updateLine(line.id, { description: event.target.value })
                  }
                />
              </div>
              <div>
                <label
                  className="field-label"
                  htmlFor={`edit-line-quantity-${line.id}`}
                >
                  Qty
                </label>
                <input
                  id={`edit-line-quantity-${line.id}`}
                  className="field-input"
                  type="number"
                  min="0.01"
                  step="0.01"
                  readOnly={hasRecordedPayment}
                  value={line.quantity}
                  onChange={(event) =>
                    updateLine(line.id, {
                      quantity: Number(event.target.value),
                    })
                  }
                />
              </div>
              <div>
                <label
                  className="field-label"
                  htmlFor={`edit-line-unit-${line.id}`}
                >
                  Unit
                </label>
                <input
                  id={`edit-line-unit-${line.id}`}
                  className="field-input"
                  readOnly={hasRecordedPayment}
                  value={line.unit}
                  onChange={(event) =>
                    updateLine(line.id, { unit: event.target.value })
                  }
                />
              </div>
              <div>
                <label
                  className="field-label"
                  htmlFor={`edit-line-price-${line.id}`}
                >
                  Unit price
                </label>
                <input
                  id={`edit-line-price-${line.id}`}
                  className="field-input"
                  type="number"
                  min="0.01"
                  step="0.01"
                  readOnly={hasRecordedPayment}
                  value={line.unitPrice}
                  onChange={(event) =>
                    updateLine(line.id, {
                      unitPrice: Number(event.target.value),
                    })
                  }
                />
              </div>
              <div>
                <label
                  className="field-label"
                  htmlFor={`edit-line-vat-${line.id}`}
                >
                  VAT
                </label>
                <AppSelect
                  id={`edit-line-vat-${line.id}`}
                  className="field-select"
                  disabled={hasRecordedPayment}
                  value={line.vatRate}
                  onChange={(event) =>
                    updateLine(line.id, { vatRate: Number(event.target.value) })
                  }
                >
                  <option value="0">0%</option>
                  <option value="5">5%</option>
                  <option value="7.5">7.5%</option>
                  <option value="13">13%</option>
                  <option value="20">20%</option>
                </AppSelect>
              </div>
              <div>
                <label
                  className="field-label"
                  htmlFor={`edit-line-discount-${line.id}`}
                >
                  Discount
                </label>
                <input
                  id={`edit-line-discount-${line.id}`}
                  className="field-input"
                  type="number"
                  min="0"
                  max={line.quantity * line.unitPrice}
                  step="0.01"
                  readOnly={hasRecordedPayment}
                  value={line.discountAmount ?? 0}
                  onChange={(event) =>
                    updateLine(line.id, {
                      discountAmount: Number(event.target.value),
                    })
                  }
                />
              </div>
              <Button
                size="icon"
                variant="ghost"
                disabled={hasRecordedPayment || lines.length === 1}
                onClick={() =>
                  setLines((items) =>
                    items.filter((item) => item.id !== line.id),
                  )
                }
                aria-label={`Remove invoice item ${index + 1}`}
              >
                <Trash2 size={15} />
              </Button>
            </div>
          ))}
        </div>
        <div className="invoice-builder-total">
          <div>
            <span>Rows before discounts</span>
            <strong>{money(grossSubtotal, invoice.currency)}</strong>
          </div>
          <div>
            <span>Item discounts</span>
            <strong>−{money(itemDiscountAmount, invoice.currency)}</strong>
          </div>
          <div>
            <span>Subtotal</span>
            <strong>{money(subtotal, invoice.currency)}</strong>
          </div>
          <div>
            <span>VAT</span>
            <strong>{money(vat, invoice.currency)}</strong>
          </div>
          {(invoice.discountAmount ?? 0) > 0 && <div>
            <span>Final discount</span>
            <strong>−{money(invoice.discountAmount ?? 0, invoice.currency)}</strong>
          </div>}
          <div>
            <span>Invoice total</span>
            <strong>{money(total, invoice.currency)}</strong>
          </div>
        </div>
        <div className="mt-4">
          <label className="field-label" htmlFor="edit-invoice-reason">
            Reason for this change
          </label>
          <textarea
            id="edit-invoice-reason"
            className="field-textarea"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder="Explain what was corrected for the activity log."
          />
        </div>
        <div className="issue-caution mt-4">
          <ShieldCheck size={16} />
          <p>
            <strong>Double-check required.</strong> Saving records the staff
            member, time and reason. The invoice number never changes, and paid
            totals cannot be rewritten.
          </p>
        </div>
      </div>
    </Drawer>
    <ConfirmDialog
      open={confirmOpen}
      onClose={() => setConfirmOpen(false)}
      onConfirm={save}
      title={`Save changes to ${invoice.id}?`}
      description="This protected financial correction updates the invoice and records the staff member, time and reason in its audit history."
      impact={`${invoice.id} · ${invoice.customer} · due ${due} · ${money(hasRecordedPayment ? invoice.amount : total, invoice.currency)} · ${reason.trim()}`}
      phrase="UPDATE"
      confirmLabel="Save invoice changes"
    />
    </>
  );
}

function CreditNoteDrawer({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { customers, nextInvoiceId, createInvoice } = useOperations();
  const { branch, notify } = useApp();
  const { user } = useAuth();
  const [customerId, setCustomerId] = useState("");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [checked, setChecked] = useState(false);
  const branchDetails =
    branch === "manchester"
      ? { name: "Manchester", currency: "GBP" as const }
      : branch === "lagos"
        ? { name: "Lagos", currency: "NGN" as const }
        : branch === "guangzhou"
          ? { name: "Guangzhou", currency: "USD" as const }
          : null;
  const customer = customers.find((item) => item.id === customerId);
  const noteNumber = nextInvoiceId;
  const valid = Boolean(
    branchDetails &&
      customer &&
      Number(amount) > 0 &&
      reason.trim().length >= 8 &&
      checked,
  );
  const close = () => {
    setCustomerId("");
    setAmount("");
    setReason("");
    setChecked(false);
    onClose();
  };
  const save = async () => {
    if (!valid || !branchDetails || !customer) return;
    const now = new Date();
    const issued = new Intl.DateTimeFormat("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    })
      .format(now)
      .replace(",", " ·");
    const total = Number(amount);
    const ok = await createInvoice(
      {
        id: noteNumber,
        customerId: customer.id,
        customer: customer.company || customer.name,
        customerContactName: customer.name,
        customerPhone: customer.phone,
        customerEmail: customer.email || undefined,
        invoiceType: "Credit note",
        issued,
        due: "Use on a future shipment",
        amount: total,
        balance: total,
        currency: branchDetails.currency,
        status: "Issued",
        paymentStatus: "Credit available",
        paymentMethod: "Bank transfer",
        branch: branchDetails.name,
        issuerBranch: branchDetails.name,
        updatedAt: issued,
        notes: `Customer credit: ${reason.trim()}`,
        lineItems: [
          {
            id: `${noteNumber}-1`,
            description: reason.trim(),
            quantity: 1,
            unit: "credit",
            unitPrice: total,
            vatRate: 0,
          },
        ],
      },
      user?.fullName ?? "Finance staff",
    );
    notify(
      ok
        ? {
            title: "Credit note issued",
            detail: `${noteNumber} keeps ${money(total, branchDetails.currency)} for ${customer.name} to use on a future shipment.`,
            tone: "success",
          }
        : {
            title: "Credit note was not issued",
            detail: "Check the customer, amount and reason, then try again.",
            tone: "warning",
          },
    );
    if (ok) close();
  };
  return (
    <Drawer
      open={open}
      onClose={close}
      title="Issue a customer credit note"
      description={`${noteNumber} will be a protected, non-cash customer credit`}
      width="lg"
      footer={
        <>
          <Button onClick={close}>Cancel</Button>
          <Button variant="primary" disabled={!valid} onClick={save}>
            <ReceiptText size={15} />
            Issue credit note
          </Button>
        </>
      }
    >
      {!branchDetails && (
        <div className="shipment-attempt-alert">
          <CircleAlert size={17} />
          <div>
            <strong>Choose one hub first</strong>
            <span>
              Manchester, Lagos and Guangzhou keep separate credit balances and
              currencies.
            </span>
          </div>
        </div>
      )}
      <div className="invoice-number-rule">
        <ReceiptText size={17} />
        <div>
          <strong>Credit is kept for a later shipment</strong>
          <span>
            No cash transaction or receipt is created. When this customer starts
            another shipment in this hub, staff will see the available credit
            automatically.
          </span>
        </div>
      </div>
      <div className="form-section">
        <div className="form-grid">
          <div className="form-grid-full">
            <label className="field-label" htmlFor="credit-customer">
              Customer <span className="field-required">*</span>
            </label>
            <AppSelect
              id="credit-customer"
              className="field-select"
              value={customerId}
              onChange={(event) => setCustomerId(event.target.value)}
              disabled={!branchDetails}
              required
            >
              <option value="">Choose a saved customer</option>
              {customers.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} · {item.clientNumber || item.phone || item.branch}
                </option>
              ))}
            </AppSelect>
          </div>
          <div>
            <label className="field-label" htmlFor="credit-note-number">
              Credit note number
            </label>
            <input
              id="credit-note-number"
              className="field-input protected-output"
              value={noteNumber}
              readOnly
            />
          </div>
          <div>
            <label className="field-label" htmlFor="credit-note-amount">
              Credit amount · {branchDetails?.currency ?? "choose hub"}{" "}
              <span className="field-required">*</span>
            </label>
            <input
              id="credit-note-amount"
              className="field-input"
              type="number"
              min="0.01"
              step="0.01"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              required
            />
          </div>
          <div className="form-grid-full">
            <label className="field-label" htmlFor="credit-note-reason">
              Reason for the credit <span className="field-required">*</span>
            </label>
            <textarea
              id="credit-note-reason"
              className="field-textarea"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder="Explain why this credit is being issued for the record."
              required
            />
          </div>
        </div>
        <label className="invoice-edit-check">
          <input
            type="checkbox"
            checked={checked}
            onChange={(event) => setChecked(event.target.checked)}
          />
          <span>
            I checked the customer, issuing hub, currency, amount and reason.
            This value will be offered on the customer&apos;s next shipment.
          </span>
        </label>
      </div>
    </Drawer>
  );
}

export default function SalesInvoicesPage() {
  const { invoices, manifests, customerShipments, customers, receipts } = useOperations();
  const { branch, notify } = useApp();
  const { hasPermission } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [query, setQuery] = useState("");
  const [payment, setPayment] = useState("All");
  const [type, setType] = useState("All");
  const [currency, setCurrency] = useState("All");
  const [freightMode, setFreightMode] = useState<FreightModeFilter>("All");
  const [editOpen, setEditOpen] = useState(false);
  const [creditOpen, setCreditOpen] = useState(false);
  const lockedCurrency = branch === "all" ? null : branchCurrencies[branch];
  const currencyOptions = useMemo(() => lockedCurrency ? [lockedCurrency] : ["All", "GBP", "NGN", "CNY"], [lockedCurrency]);
  const activeCurrency = lockedCurrency ?? currency;
  const invoiceFreightModes = useMemo(
    () => buildInvoiceFreightModeIndex(customerShipments),
    [customerShipments],
  );

  useEffect(() => {
    if (lockedCurrency) setCurrency(lockedCurrency);
    else if (!currencyOptions.includes(currency)) setCurrency("All");
  }, [currency, currencyOptions, lockedCurrency]);

  const visible = useMemo(
    () =>
      newestSalesFirst(invoices.filter(
        (item) =>
          `${item.id} ${item.customer} ${item.customerContactName ?? ""} ${item.customerPhone ?? ""} ${item.customerEmail ?? ""}`
            .toLowerCase()
            .includes(query.toLowerCase()) &&
          (payment === "All" || item.paymentStatus === payment) &&
          (type === "All" || item.invoiceType === type) &&
          (activeCurrency === "All" || item.currency === activeCurrency) &&
          matchesFreightMode(invoiceFreightModes.get(item.id), freightMode),
      ), (item) => item.createdAt),
    [activeCurrency, freightMode, invoiceFreightModes, invoices, payment, query, type],
  );
  const pages = usePagination(
    visible,
    10,
    `${query}-${payment}-${type}-${activeCurrency}-${freightMode}`,
  );
  const selected =
    invoices.find((item) => item.id === searchParams.get("invoice")) ?? null;
  const rows = visible.map((item) => ({
    Invoice: item.id,
    Client: item.customer,
    Transport: invoiceFreightModes.get(item.id) ?? "",
    Type: item.invoiceType,
    Branch: item.issuerBranch,
    Issued: item.issued,
    Due: item.due,
    Amount: item.amount,
    Balance: item.balance,
    CreditApplied: item.creditApplied ?? 0,
    CreditNotes: item.creditNoteIds?.join("; ") ?? "",
    Currency: item.currency,
    Payment: item.paymentStatus,
    ShipmentStatus: shipmentLifecycleLabel(customerShipments.find((shipment) =>
      shipment.id === item.id || shipment.invoiceNumber === item.id)),
    Shipment:
      manifests.find((manifest) =>
        manifest.lineItems.some((line) => line.invoiceNumber === item.id),
      )?.manifestNumber ??
      (item.invoiceType === "Credit note" ? "Not a shipment invoice" : "Pending"),
  }));
  const downloadInvoice = async (item: Invoice) => {
    try {
      await downloadInvoiceSheetPdf({
        invoice:item,
        customer:customers.find((customer) => customer.id === item.customerId),
        shipment:customerShipments.find((shipment) =>
          shipment.id === item.id || shipment.invoiceNumber === item.id,
        ),
        receipts:receipts
          .filter((receipt) => receipt.invoiceId === item.id)
          .sort((left, right) => left.issuedAt.localeCompare(right.issuedAt)),
        canManagePayments:hasPermission("sales:manage"),
      });
      notify({ title: `${item.id} downloaded`, detail: "The invoice PDF is ready.", tone: "success", presentation:"toast" });
    } catch (error) {
      notify({
        title: "Invoice could not be downloaded",
        detail: error instanceof Error ? error.message : "Please try again.",
        tone: "danger",
      });
    }
  };
  const openInvoiceEditor = (item: Invoice) => {
    const linkedShipment = customerShipments.find((shipment) =>
      shipment.id === item.id || shipment.invoiceNumber === item.id,
    );
    if (item.invoiceType === "Sales invoice" && linkedShipment) {
      setEditOpen(false);
      navigate(linkedInvoiceEditorPath(item.id, linkedShipment.id));
      return;
    }
    setSearchParams({ invoice:item.id });
    setEditOpen(true);
  };

  return (
    <>
      <PageHeader
        eyebrow="Sales · Invoices"
        title="Invoices created from customer shipments"
        description="Saving a new shipment automatically creates its protected invoice. Use this page to review, edit, print and download existing invoices."
        actions={
          <>
            <ExportMenu filename="sales-invoices" rows={rows} />
            {hasPermission("sales:manage") && (
              <Button onClick={() => setCreditOpen(true)}>
                <ReceiptText size={15} />
                Issue credit note
              </Button>
            )}
            {hasPermission("sales:manage") && (
              <Link className="button button-primary button-md" to="/shipments">
                <Ship size={15} />
                Start shipment
              </Link>
            )}
          </>
        }
      />
      <WorkspaceSpotlight
        icon={<ReceiptText size={28} />}
        eyebrow="Invoice control"
        title="Every shipment has one protected invoice."
        description="Review sales invoices, check balances, open linked manifests and issue credit notes without asking staff to enter the same shipment twice."
        badges={["Auto-created from shipments", "Credit notes only, no refunds"]}
      />
      <div className="invoice-number-rule sales-invoice-rule">
        <ReceiptText size={17} />
        <div>
          <strong>One shipment creates one invoice</strong>
          <span>
            Enter the customer, goods and payment once in Shipments. The
            matching BGL…INV record appears here automatically, so staff do not
            repeat the work.
          </span>
        </div>
      </div>
      <div className="mini-stat-grid invoice-stat-grid">
        {[
          {
            label: "Invoices",
            value: String(
              invoices.filter((item) => item.invoiceType === "Sales invoice")
                .length,
            ),
            meta: "Sales invoices only",
            icon: FilePlus2,
            tone: "slate",
          },
          {
            label: "Fully paid",
            value: String(
              invoices.filter(
                (item) =>
                  item.invoiceType === "Sales invoice" &&
                  item.paymentStatus === "Paid",
              ).length,
            ),
            meta: "Balance is zero",
            icon: CheckCircle2,
            tone: "green",
          },
          {
            label: "Needs payment",
            value: String(
              invoices.filter(
                (item) =>
                  item.invoiceType === "Sales invoice" && item.balance > 0,
              ).length,
            ),
            meta: "Open or overdue sales balance",
            icon: CircleAlert,
            tone: "red",
          },
          {
            label: "Customer credits",
            value: String(
              invoices.filter(
                (item) =>
                  item.invoiceType === "Credit note" && item.balance > 0,
              ).length,
            ),
            meta: "Available for future shipments",
            icon: ReceiptText,
            tone: "violet",
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <Card className={`mini-stat invoice-stat ${item.tone}`} key={item.label}>
              <div className="mini-stat-head">
                <span>{item.label}</span>
                <Icon size={15} />
              </div>
              <strong>{item.value}</strong>
              <small>{item.meta}</small>
            </Card>
          );
        })}
      </div>
      <FilterBar
        searchValue={query}
        onSearchChange={setQuery}
        searchPlaceholder="Search invoice, client, phone or customer number…"
        selects={[
          { label: "Transport", value: freightMode, onChange: (value) => setFreightMode(value as FreightModeFilter), options: freightModeFilterOptions },
          { label: "Document", value: type, onChange: setType, options: ["All", "Sales invoice", "Credit note"] },
          { label: "Payment", value: payment, onChange: setPayment, options: ["All", "Unpaid", "Part paid", "Paid", "Overdue", "Credit available", "Credit part used", "Credit used"] },
          { label: "Currency", value: activeCurrency, onChange: setCurrency, options: currencyOptions, disabled: Boolean(lockedCurrency) },
        ]}
        onClear={() => {
          setQuery("");
          setType("All");
          setPayment("All");
          setCurrency(lockedCurrency ?? "All");
          setFreightMode("All");
        }}
      />
      {visible.length ? (
        <Card className="data-card invoice-table-card">
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Invoice</th>
                  <th>Customer</th>
                  <th>Amount</th>
                  <th>Payment / credit</th>
                  <th>Due</th>
                  <th>Shipment manifest</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {pages.pageItems.map((item) => {
                  const manifest = manifests.find((value) =>
                    value.lineItems.some(
                      (line) => line.invoiceNumber === item.id,
                    ),
                  );
                  const linkedShipment = customerShipments.find((shipment) =>
                    shipment.id === item.id || shipment.invoiceNumber === item.id);
                  return (
                    <tr
                      key={item.id}
                      onClick={() => setSearchParams({ invoice: item.id })}
                    >
                      <td>
                        <span className="table-id sales-full-value">{item.id}</span>
                        <small className="block text-slate-400">
                          {item.invoiceType}
                        </small>
                      </td>
                      <td>
                        <strong className="block text-slate-700 sales-full-value">
                          {item.customer}
                        </strong>
                        {item.customerPhone && <small className="block text-slate-400 sales-full-value">{item.customerPhone}</small>}
                        {item.customerEmail && <small className="block text-slate-400 sales-full-value">{item.customerEmail}</small>}
                        <small className="block text-slate-400">{item.issuerBranch}</small>
                      </td>
                      <td className="table-amount">
                        {money(item.amount, item.currency)}
                        <small className="block font-normal text-slate-400">
                          {item.invoiceType === "Credit note"
                            ? "Available"
                            : "Balance"}{" "}
                          {money(item.balance, item.currency)}
                        </small>
                      </td>
                      <td>
                        <StatusPill tone={paymentTone(item.paymentStatus)}>
                          {item.paymentStatus}
                        </StatusPill>
                      </td>
                      <td>{item.due}</td>
                      <td>
                        {manifest ? (
                          <>
                            <StatusPill tone="green">
                              {manifest.mode} · {manifest.manifestNumber}
                            </StatusPill>
                            {linkedShipment ? <small className="block text-slate-400 mt-1">{shipmentLifecycleLabel(linkedShipment)}</small> : null}
                          </>
                        ) : item.invoiceType === "Credit note" ? (
                          <span className="text-slate-400">
                            Not a shipment invoice
                          </span>
                        ) : (
                          <StatusPill tone="red">Manifest missing</StatusPill>
                        )}
                      </td>
                      <td>
                        <RecordActionsMenu
                          label="Select action"
                          actions={[
                            { label: "View invoice", icon: Eye, onSelect: () => setSearchParams({ invoice:item.id }) },
                            { label: "Edit invoice", icon: Edit3, disabled: !hasPermission("sales:manage"), onSelect: () => openInvoiceEditor(item) },
                            { label: "Download PDF", icon: Download, onSelect: () => downloadInvoice(item) },
                            { label: "Open manifest", icon: Ship, disabled: !manifest, onSelect: () => manifest && navigate(`/operations/manifests/${manifest.id}`) },
                            { label: "Issue credit note", icon: ReceiptText, disabled: !hasPermission("sales:manage") || item.invoiceType !== "Sales invoice", onSelect: () => setCreditOpen(true) },
                          ]}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pagination
            page={pages.page}
            pageSize={pages.pageSize}
            total={visible.length}
            onPageChange={pages.setPage}
            onPageSizeChange={pages.setPageSize}
            noun="invoices"
          />
        </Card>
      ) : (
        <Card className="invoice-table-card data-card">
          <EmptyState
            icon={<Search size={20} />}
            eyebrow="Invoice workspace ready"
            title="No invoices match"
            description="Change the filters, or start a shipment to create its invoice automatically."
          />
          <Pagination
            page={pages.page}
            pageSize={pages.pageSize}
            total={0}
            onPageChange={pages.setPage}
            onPageSizeChange={pages.setPageSize}
            noun="invoices"
          />
        </Card>
      )}
      <InvoiceDetails
        invoice={selected}
        canEdit={hasPermission("sales:manage")}
        onEdit={() => selected && openInvoiceEditor(selected)}
        onClose={() => {
          setEditOpen(false);
          setSearchParams({});
        }}
      />
      <EditInvoiceDrawer
        key={editOpen && selected ? selected.id : "closed"}
        invoice={editOpen ? selected : null}
        onClose={() => setEditOpen(false)}
      />
      <CreditNoteDrawer
        open={creditOpen}
        onClose={() => setCreditOpen(false)}
      />
    </>
  );
}
