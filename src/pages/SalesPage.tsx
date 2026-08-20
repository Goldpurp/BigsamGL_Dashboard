import { AppSelect } from "../components/AppSelect";
import {
  CalendarDays,
  CheckCircle2,
  CircleAlert,
  Download,
  Eye,
  FilePlus2,
  Pencil,
  Plane,
  Plus,
  ReceiptText,
  Search,
  Send,
  ShieldCheck,
  Ship,
  Trash2,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { useNavigate, useSearchParams } from "react-router-dom";
import { DocumentCompanyHeader } from "../components/DocumentCompanyHeader";
import { newestSalesFirst } from "../lib/sales-history";
import {
  Button,
  Card,
  ConfirmDialog,
  Drawer,
  DrawerHero,
  EmptyState,
  ExportMenu,
  FilterBar,
  PageHeader,
  Pagination,
  PdfDownloadButton,
  ReadOnlyValue,
  RecordActionsMenu,
  SectionHeader,
  StatusPill,
  WorkspaceSpotlight,
} from "../components/ui";
import { useApp } from "../context/AppContext";
import { useAuth } from "../context/AuthContext";
import { useOperations } from "../context/OperationsContext";
import { usePagination } from "../hooks/usePagination";
import {
  companyDocumentInfo,
  companyPaymentAccounts,
} from "../lib/company";
import { nextCompanyNumber } from "../lib/company-numbering";
import { money } from "../lib/format";
import {
  freightModeFilterOptions,
  matchesFreightMode,
  type FreightModeFilter,
} from "../lib/freight-mode";
import {
  airPackageWeights,
  isManagedAirBaseRate,
  managedAirBaseRate,
  quotationTotals,
} from "../lib/commercial-rules";
import {
  countryCodeFromText,
  countryNameFromCode,
  countryRouteFromText,
  groupServiceRoutesByCountry,
  serviceRouteCorridorKey,
} from "../lib/manifest-corridor";
import { downloadRenderedDocumentPdf } from "../lib/rendered-document-pdf";
import { destinationHubLabel } from "../lib/shipment-destination";
import type {
  Currency,
  Customer,
  Quotation,
  QuotationLine,
  QuotationStatus,
  SeaCargoSize,
} from "../types";

const statuses: QuotationStatus[] = [
  "Draft",
  "Sent",
  "Accepted",
  "Converted",
  "Expired",
  "Cancelled",
];

function tone(status: QuotationStatus) {
  return status === "Accepted" || status === "Converted"
    ? "green"
    : status === "Expired" || status === "Cancelled"
      ? "red"
      : status === "Sent"
        ? "blue"
        : "slate";
}
function branchDetails(value: string): {
  branch: Quotation["branch"];
  currency: Currency;
} {
  if (value.toLowerCase().startsWith("lagos"))
    return { branch: "Lagos", currency: "NGN" };
  if (value.toLowerCase().startsWith("guangzhou"))
    return { branch: "Guangzhou", currency: "USD" };
  return { branch: "Manchester", currency: "GBP" };
}

function todayInputValue() {
  return new Date().toISOString().slice(0, 10);
}

function inputDate(value: string) {
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime())
    ? todayInputValue()
    : parsed.toISOString().slice(0, 10);
}

function displayDate(value: string) {
  if (!value) return "";
  const parsed = new Date(`${value}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

const quotationSeaSizes: SeaCargoSize[] = [
  "Extra small",
  "Small",
  "Medium",
  "Large",
  "Extra large",
  "Other",
];

function quotationSeaSizeFromPrice(value: string): SeaCargoSize | null {
  const normalized = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ");
  if (/\b(extra small|x small|xs)\b/.test(normalized)) return "Extra small";
  if (/\b(extra large|x large|xl)\b/.test(normalized)) return "Extra large";
  if (/\bsmall\b/.test(normalized)) return "Small";
  if (/\bmedium\b/.test(normalized)) return "Medium";
  if (/\blarge\b/.test(normalized)) return "Large";
  return null;
}

function newQuotationLine(mode: "Air" | "Sea"): Omit<QuotationLine, "id"> {
  return mode === "Air"
    ? {
        entryKind: "AirPackage",
        description: "Box",
        quantity: 1,
        unitPrice: 0,
        discountAmount: 0,
        actualWeightKg: 0,
        lengthCm: 0,
        widthCm: 0,
        heightCm: 0,
      }
    : {
        entryKind: "SeaEntry",
        seaSize: "Medium",
        description: "",
        quantity: 1,
        unitPrice: 0,
        discountAmount: 0,
      };
}

function quotationFinancialQuantity(line: Omit<QuotationLine, "id">) {
  return line.chargeableQuantity ?? line.quantity;
}

function quotationLineBasis(line: QuotationLine) {
  if (line.entryKind === "AirPackage") {
    return `${quotationFinancialQuantity(line)} charged kg`;
  }
  if (line.entryKind === "Charge") return "Additional charge";
  return line.seaSize ?? "Item";
}

function QuotationSheet({
  quote,
  customer,
}: {
  quote: Quotation;
  customer?: Customer;
}) {
  const grossSubtotal = quote.lines.reduce(
    (sum, line) => sum + quotationFinancialQuantity(line) * line.unitPrice,
    0,
  );
  const itemDiscountAmount = quote.lines.reduce(
    (sum, line) =>
      sum +
      Math.min(
        quotationFinancialQuantity(line) * line.unitPrice,
        Math.max(0, line.discountAmount ?? 0),
      ),
    0,
  );
  const subtotalAfterItemDiscounts =
    quote.subtotal ?? Math.max(0, grossSubtotal - itemDiscountAmount);
  const finalDiscountAmount = Math.max(
    0,
    quote.discountAmount ?? subtotalAfterItemDiscounts - quote.total,
  );
  const physicalLines = quote.lines.filter(
    (line) => line.entryKind !== "Charge",
  );
  const physicalQuantity = physicalLines.reduce(
    (sum, line) => sum + line.quantity,
    0,
  );
  const shipmentItemsTotal = physicalLines.reduce(
    (sum, line) =>
      sum +
      Math.max(
        0,
        quotationFinancialQuantity(line) * line.unitPrice -
          (line.discountAmount ?? 0),
      ),
    0,
  );
  const additionalChargesTotal = quote.lines
    .filter((line) => line.entryKind === "Charge")
    .reduce(
      (sum, line) =>
        sum +
        Math.max(
          0,
          quotationFinancialQuantity(line) * line.unitPrice -
            (line.discountAmount ?? 0),
        ),
      0,
    );
  const finalDestination =
    countryNameFromCode(countryCodeFromText(quote.destinationCountry)) ||
    quote.destinationCountry ||
    quote.route ||
    "Not selected";
  const serviceLabel = quote.mode ? `${quote.mode} freight` : "Freight service";

  return (
    <div className="invoice-preview-shell quotation-preview-shell">
      <article className="invoice-print-area quotation-print-area">
        <DocumentCompanyHeader />

        <div className="invoice-reference-title">
          <div>
            <span>SHIPPING QUOTATION</span>
            <strong>{quote.id}</strong>
          </div>
          <small>{quote.status}</small>
        </div>

        <section className="invoice-overview" aria-label="Quotation overview">
          <div className="invoice-overview-primary">
            <div className="invoice-party-card">
              <span>QUOTATION FOR</span>
              <strong>{quote.customerName}</strong>
              <div className="invoice-party-contact">
                {customer?.phone && <p>{customer.phone}</p>}
                {customer?.email && <p>{customer.email}</p>}
              </div>
            </div>
            <div className="invoice-meta-card">
              <div>
                <span>Issued</span>
                <strong>{displayDate(quote.issuedAt)}</strong>
              </div>
              <div>
                <span>Valid until</span>
                <strong>{displayDate(quote.validUntil)}</strong>
              </div>
              <div>
                <span>Service</span>
                <strong>{serviceLabel}</strong>
              </div>
            </div>
          </div>

          <div className="invoice-shipment-facts">
            <div className="invoice-shipment-fact-quantity">
              <span>Quantity</span>
              <strong>{physicalQuantity || "—"}</strong>
            </div>
            <div className="invoice-shipment-fact-weight">
              <span>Handling</span>
              <strong>{quote.goodsType ?? "Non-fragile"}</strong>
            </div>
            <div className="invoice-shipment-fact-city">
              <span>Destination</span>
              <strong>{finalDestination}</strong>
            </div>
            <div className="invoice-shipment-fact-address">
              <span>Route</span>
              <strong>{quote.route}</strong>
            </div>
            <div className="invoice-shipment-fact-payment">
              <span>Branch</span>
              <strong>{quote.branch}</strong>
            </div>
            <div className="invoice-shipment-fact-contents">
              <span>Contents</span>
              <strong>{quote.contents || "Not separately supplied"}</strong>
            </div>
          </div>
        </section>

        {quote.lines.length > 0 && (
          <section className="invoice-entry-breakdown">
            <div className="invoice-entry-breakdown-head">
              <div>
                <span>QUOTATION ITEMS</span>
                <strong>Shipment entries and estimated charges in one list</strong>
              </div>
              <small>
                Each item keeps its own quantity, charge basis, rate and discount.
              </small>
            </div>
            <div className="invoice-line-table-wrap">
              <table className="invoice-line-table invoice-entry-table">
                <thead>
                  <tr>
                    <th>Entry</th>
                    <th>Basis / size</th>
                    <th>Qty</th>
                    <th>Rate</th>
                    <th>Discount</th>
                    <th>After discount</th>
                  </tr>
                </thead>
                <tbody>
                  {quote.lines.map((line) => {
                    const gross = quotationFinancialQuantity(line) * line.unitPrice;
                    const lineTotal = Math.max(
                      0,
                      gross - (line.discountAmount ?? 0),
                    );
                    return (
                      <tr
                        className={line.entryKind === "Charge" ? "invoice-charge-row" : undefined}
                        key={line.id}
                      >
                        <td data-label="Entry">{line.description}</td>
                        <td data-label="Basis / size">{quotationLineBasis(line)}</td>
                        <td data-label="Quantity">{line.quantity}</td>
                        <td data-label="Rate">{money(line.unitPrice, quote.currency)}</td>
                        <td data-label="Discount">{money(line.discountAmount ?? 0, quote.currency)}</td>
                        <td data-label="After discount">{money(lineTotal, quote.currency)}</td>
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
                <span>QUOTATION SUMMARY</span>
                <strong>Estimated service total</strong>
              </div>
              <small>Item prices, approved discounts and the final quoted amount</small>
            </div>
            <div className="invoice-financial-breakdown" aria-label="Quotation calculation">
              <div><span>Rows before discounts</span><strong>{money(grossSubtotal, quote.currency)}</strong></div>
              {itemDiscountAmount > 0 && (
                <div className="discount"><span>Item discounts</span><strong>−{money(itemDiscountAmount, quote.currency)}</strong></div>
              )}
              <div><span>After item discounts</span><strong>{money(subtotalAfterItemDiscounts, quote.currency)}</strong></div>
              {finalDiscountAmount > 0 && (
                <div className="discount"><span>Final discount</span><strong>−{money(finalDiscountAmount, quote.currency)}</strong></div>
              )}
            </div>
            <div className="invoice-totals">
              <div className="invoice-final-amount">
                <span>Shipment items</span>
                <strong>{money(shipmentItemsTotal, quote.currency)}</strong>
              </div>
              <div>
                <span>Additional charges</span>
                <strong>{money(additionalChargesTotal, quote.currency)}</strong>
              </div>
              <div className="invoice-balance settled">
                <span>Quoted total</span>
                <strong>{money(quote.total, quote.currency)}</strong>
              </div>
            </div>
          </div>
        </section>

        {quote.note && (
          <section className="invoice-notes">
            <span>QUOTATION NOTE</span>
            <p>{quote.note}</p>
          </section>
        )}

        <section className="receipt-reference-footer invoice-reference-footer">
          <div className="receipt-reference-bank-list">
            {companyPaymentAccounts.map((account) => (
              <article className={account.currency === quote.currency ? "active" : undefined} key={account.currency}>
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
            <p>Keep {quote.id} as the reference for this quotation.</p>
          </div>
          <p>
            This quotation remains valid until {displayDate(quote.validUntil)} and
            is subject to current BiGSAM terms, carrier capacity and applicable
            service conditions.
          </p>
        </footer>
      </article>
    </div>
  );
}

async function downloadQuotationSheetPdf({
  quote,
  customer,
}: {
  quote: Quotation;
  customer?: Customer;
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
    flushSync(() => root.render(<QuotationSheet quote={quote} customer={customer} />));
    const source = host.querySelector<HTMLElement>(".quotation-print-area");
    if (!source) throw new Error("The quotation print template could not be prepared.");
    await downloadRenderedDocumentPdf(source, `${quote.id}.pdf`);
  } finally {
    root.unmount();
    host.remove();
  }
}

function QuoteDrawer({
  quote,
  onClose,
  onEdit,
  startAction,
}: {
  quote: Quotation | null;
  onClose: () => void;
  onEdit: (quote: Quotation) => void;
  startAction?: "cancel";
}) {
  const { customers, setQuotationStatus } = useOperations();
  const { user } = useAuth();
  const { notify } = useApp();
  const navigate = useNavigate();
  const [cancelOpen, setCancelOpen] = useState(false);
  const [pdfDownloading, setPdfDownloading] = useState(false);
  useEffect(() => {
    if (!quote) return;
    setCancelOpen(startAction === "cancel");
  }, [quote?.id, startAction]);
  if (!quote) return null;
  const customer = customers.find((item) => item.id === quote.customerId);
  const finalDestination = countryCodeFromText(quote.destinationCountry);
  const update = async (status: QuotationStatus) => {
    const ok = await setQuotationStatus(
      quote.id,
      status,
      user?.fullName ?? "Sales staff",
    );
    notify({
      title: ok ? "Quotation updated" : "Change blocked",
      detail: ok
        ? `${quote.id} is now ${status.toLowerCase()}.`
        : "Accepted or cancelled quotations stay locked.",
      tone: ok ? "success" : "warning",
    });
  };
  const startShipment = () => {
    onClose();
    navigate(`/shipments?quote=${encodeURIComponent(quote.id)}`);
  };
  const downloadPdf = async () => {
    if (pdfDownloading) return;
    setPdfDownloading(true);
    try {
      await downloadQuotationSheetPdf({ quote, customer });
      notify({
        title: `${quote.id} downloaded`,
        detail: "The quotation PDF is ready in your Downloads folder.",
        presentation: "toast",
      });
    } catch (error) {
      notify({
        title: "Quotation PDF could not be downloaded",
        detail: error instanceof Error ? error.message : "Please try again.",
        tone: "danger",
      });
    } finally {
      setPdfDownloading(false);
    }
  };
  return (
    <>
      <Drawer
        open
        onClose={onClose}
        title={quote.id}
        description={`${quote.customerName} · ${quote.route}`}
        width="lg"
        footer={
          <>
            <Button onClick={onClose}>Close</Button>
            <PdfDownloadButton
              loading={pdfDownloading}
              onClick={() => void downloadPdf()}
            />
            {["Draft", "Sent"].includes(quote.status) && (
              <Button onClick={() => onEdit(quote)}>
                <Pencil size={15} />
                Edit
              </Button>
            )}
            {quote.status === "Draft" && (
              <Button onClick={() => update("Sent")}>
                <Send size={15} />
                Mark sent
              </Button>
            )}
            {quote.status === "Sent" && (
              <Button onClick={() => update("Accepted")}>
                <CheckCircle2 size={15} />
                Mark accepted
              </Button>
            )}
            {!["Accepted", "Converted", "Cancelled"].includes(quote.status) && (
              <Button variant="danger" onClick={() => setCancelOpen(true)}>
                Cancel quote
              </Button>
            )}
            {quote.status === "Accepted" && (
              <Button variant="primary" onClick={startShipment}>
                <ReceiptText size={15} />
                Start shipment
              </Button>
            )}
            {quote.status === "Converted" && quote.convertedInvoiceId && (
              <Button
                variant="primary"
                onClick={() =>
                  navigate(
                    `/sales/invoices?invoice=${encodeURIComponent(String(quote.convertedInvoiceId))}`,
                  )
                }
              >
                <ReceiptText size={15} />
                Open invoice
              </Button>
            )}
          </>
        }
      >
        <DrawerHero
          icon={<FilePlus2 size={22} />}
          title={money(quote.total, quote.currency)}
          description={`${quote.customerName} · valid until ${displayDate(quote.validUntil)}`}
          badges={[
            <StatusPill tone={tone(quote.status)}>{quote.status}</StatusPill>,
            quote.route,
          ]}
          stats={[
            {
              label: "Customer phone",
              value: customer?.phone || "Not supplied",
            },
            { label: "Branch", value: quote.branch },
            { label: "Currency", value: quote.currency },
          ]}
          tone={tone(quote.status)}
        />
        <div className="form-section">
          <SectionHeader
            title="Quoted items"
            description="Physical counts, measurements and row discounts are preserved for shipment creation"
          />
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Description</th>
                  <th>Quantity</th>
                  <th>Charge basis</th>
                  <th>Unit price</th>
                  <th>Discount</th>
                  <th>After discount</th>
                </tr>
              </thead>
              <tbody>
                {quote.lines.map((line) => {
                  const financialQuantity =
                    line.chargeableQuantity ?? line.quantity;
                  const gross = financialQuantity * line.unitPrice;
                  return (
                    <tr key={line.id}>
                      <td>
                        {line.description}
                        {line.entryKind === "AirPackage" && (
                          <small className="block text-slate-400">
                            Actual {line.actualWeightKg ?? 0} kg each ·{" "}
                            {line.lengthCm ?? 0} × {line.widthCm ?? 0} ×{" "}
                            {line.heightCm ?? 0} cm
                          </small>
                        )}
                        {line.entryKind === "SeaEntry" && (
                          <small className="block text-slate-400">
                            {line.seaSize ?? "Sea item"}
                          </small>
                        )}
                      </td>
                      <td>{line.quantity}</td>
                      <td>
                        {line.entryKind === "AirPackage"
                          ? `${financialQuantity} charged kg`
                          : line.entryKind === "Charge"
                            ? "Additional charge"
                            : (line.seaSize ?? "Item")}
                      </td>
                      <td>{money(line.unitPrice, quote.currency)}</td>
                      <td>{money(line.discountAmount ?? 0, quote.currency)}</td>
                      <td className="table-amount">
                        {money(
                          Math.max(0, gross - (line.discountAmount ?? 0)),
                          quote.currency,
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
        <div className="detail-list">
          <div className="detail-row">
            <span>Rows before discounts</span>
            <strong>
              {money(
                quote.lines.reduce(
                  (sum, line) =>
                    sum +
                    (line.chargeableQuantity ?? line.quantity) * line.unitPrice,
                  0,
                ),
                quote.currency,
              )}
            </strong>
          </div>
          {quote.lines.some((line) => (line.discountAmount ?? 0) > 0) && (
            <div className="detail-row">
              <span>Item discounts</span>
              <strong>
                -
                {money(
                  quote.lines.reduce(
                    (sum, line) => sum + (line.discountAmount ?? 0),
                    0,
                  ),
                  quote.currency,
                )}
              </strong>
            </div>
          )}
          <div className="detail-row">
            <span>Subtotal after item discounts</span>
            <strong>
              {money(
                quote.subtotal ?? quote.total + (quote.discountAmount ?? 0),
                quote.currency,
              )}
            </strong>
          </div>
          {(quote.discountAmount ?? 0) > 0 && (
            <div className="detail-row">
              <span>Final quotation discount</span>
              <strong>
                -{money(quote.discountAmount ?? 0, quote.currency)}
              </strong>
            </div>
          )}
          <div className="detail-row">
            <span>Physical boxes / items</span>
            <strong>
              {quote.lines
                .filter(
                  (line) =>
                    line.entryKind === "AirPackage" ||
                    line.entryKind === "SeaEntry",
                )
                .reduce((sum, line) => sum + line.quantity, 0)}
            </strong>
          </div>
          <div className="detail-row">
            <span>Handling</span>
            <strong>{quote.goodsType ?? "Non-fragile"}</strong>
          </div>
          {quote.contents && (
            <div className="detail-row">
              <span>Contents</span>
              <strong>{quote.contents}</strong>
            </div>
          )}
          <div className="detail-row">
            <span>Final destination</span>
            <strong>
              {countryNameFromCode(finalDestination) || "Not selected"}
            </strong>
          </div>
          {customer?.phone && (
            <div className="detail-row">
              <span>Customer phone</span>
              <strong>{customer.phone}</strong>
            </div>
          )}
          {customer?.email && (
            <div className="detail-row">
              <span>Customer email</span>
              <strong>{customer.email}</strong>
            </div>
          )}
          <div className="detail-row">
            <span>Issued</span>
            <strong>{displayDate(quote.issuedAt)}</strong>
          </div>
          <div className="detail-row">
            <span>Branch and currency</span>
            <strong>
              {quote.branch} · {quote.currency}
            </strong>
          </div>
          <div className="detail-row">
            <span>Prepared by</span>
            <strong>{quote.createdBy}</strong>
          </div>
        </div>
        {quote.note && (
          <div className="record-note">
            <strong>Quote note</strong>
            <p>{quote.note}</p>
          </div>
        )}
        {quote.status === "Accepted" && (
          <div className="shipment-validation-ready mt-4">
            <ShieldCheck size={16} />
            <div>
              <strong>Ready to start the shipment</strong>
              <span>
                The complete shipment form will carry this customer, route,
                quoted items and discount forward. The invoice is created only
                after the shipment, manifest and payment details pass
                validation.
              </span>
            </div>
          </div>
        )}
      </Drawer>
      <ConfirmDialog
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        onConfirm={() => {
          update("Cancelled");
          setCancelOpen(false);
        }}
        title="Cancel this quotation?"
        description="The quotation remains in history and cannot start a shipment."
        impact={`${quote.id} · ${quote.customerName} · ${money(quote.total, quote.currency)}`}
        phrase="CANCEL"
        confirmLabel="Cancel quotation"
      />
    </>
  );
}

function NewQuoteDrawer({
  open,
  onClose,
  quotation,
}: {
  open: boolean;
  onClose: () => void;
  quotation?: Quotation | null;
}) {
  const {
    customers,
    quotations,
    servicePriceItems,
    serviceRoutes,
    createQuotation,
    updateQuotation,
  } = useOperations();
  const { user } = useAuth();
  const { notify, branch: workingBranch } = useApp();
  const editing = Boolean(quotation);
  const defaultValidUntil = useMemo(() => {
    const date = new Date();
    date.setDate(date.getDate() + 14);
    return date.toISOString().slice(0, 10);
  }, []);
  const sourceRoute = serviceRoutes.find(
    (item) => item.id === quotation?.serviceRouteId,
  );
  const initialMode = sourceRoute?.mode ?? quotation?.mode ?? "";
  const [customerId, setCustomerId] = useState(quotation?.customerId ?? "");
  const [quoteMode, setQuoteMode] = useState<"Air" | "Sea" | "">(initialMode);
  const [routeCorridorKey, setRouteCorridorKey] = useState(
    sourceRoute ? serviceRouteCorridorKey(sourceRoute) : "",
  );
  const [serviceRouteId, setServiceRouteId] = useState(
    quotation?.serviceRouteId ?? "",
  );
  const [destinationCountry, setDestinationCountry] = useState(
    quotation?.destinationCountry ?? "",
  );
  const [validUntil, setValidUntil] = useState(
    quotation ? inputDate(quotation.validUntil) : defaultValidUntil,
  );
  const [status, setStatus] = useState<"Draft" | "Sent">(
    quotation?.status === "Sent" ? "Sent" : "Draft",
  );
  const [note, setNote] = useState(quotation?.note ?? "");
  const [goodsType, setGoodsType] = useState<
    "Fragile" | "Non-fragile" | "Mixed"
  >(quotation?.goodsType ?? "Non-fragile");
  const [contents, setContents] = useState(quotation?.contents ?? "");
  const [discount, setDiscount] = useState(
    String(quotation?.discountAmount ?? ""),
  );
  const [editReason, setEditReason] = useState("");
  const [validationAttempted, setValidationAttempted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [lines, setLines] = useState<Array<Omit<QuotationLine, "id">>>(
    () =>
      quotation?.lines.map(({ id: _, ...line }) => ({
        ...line,
        entryKind:
          line.entryKind ?? (initialMode === "Sea" ? "SeaEntry" : "AirPackage"),
        seaSize: line.seaSize ?? (initialMode === "Sea" ? "Other" : undefined),
        discountAmount: line.discountAmount ?? 0,
      })) ?? (initialMode ? [newQuotationLine(initialMode)] : []),
  );
  const customer = customers.find((item) => item.id === customerId);
  const assigned = branchDetails(user?.branch ?? "Manchester");
  const origin =
    workingBranch === "lagos"
      ? "lagos"
      : workingBranch === "guangzhou"
        ? "guangzhou"
        : workingBranch === "manchester"
          ? "manchester"
          : assigned.branch === "Lagos"
            ? "lagos"
            : assigned.branch === "Guangzhou"
              ? "guangzhou"
              : "manchester";
  const details = branchDetails(origin);
  const quoteNumber =
    quotation?.id ??
    nextCompanyNumber(
      quotations.map((item) => item.id),
      "QTE",
    );
  const availableCorridors = useMemo(
    () =>
      groupServiceRoutesByCountry(
        serviceRoutes.filter(
          (item) =>
            item.origin === origin && (!quoteMode || item.mode === quoteMode),
        ),
      ),
    [origin, quoteMode, serviceRoutes],
  );
  const selectedCorridor = availableCorridors.find(
    (item) => item.key === routeCorridorKey,
  );
  const selectedRoute = selectedCorridor?.routes.find(
    (item) => item.id === serviceRouteId,
  );
  const managedPrices = servicePriceItems.filter(
    (item) =>
      item.status === "Active" &&
      item.isPublic !== false &&
      item.price > 0 &&
      item.currency === details.currency &&
      item.method === quoteMode &&
      (item.branch === "All branches" || item.branch === details.branch) &&
      (!selectedRoute ||
        (item.serviceRouteId
          ? item.serviceRouteId === selectedRoute.id
          : countryRouteFromText(item.route ?? "") ===
            selectedCorridor?.label)),
  );
  const managedAirRateItem =
    quoteMode === "Air" ? managedAirBaseRate(managedPrices) : undefined;
  const selectableManagedPrices = managedPrices.filter(
    (item) => !isManagedAirBaseRate(item),
  );
  const chooseMode = (mode: "Air" | "Sea") => {
    setQuoteMode(mode);
    setRouteCorridorKey("");
    setServiceRouteId("");
    setDestinationCountry("");
    setLines([newQuotationLine(mode)]);
  };
  const chooseRoute = (key: string) => {
    setRouteCorridorKey(key);
    setServiceRouteId("");
    setDestinationCountry("");
  };
  const chooseService = (id: string) => {
    const route = selectedCorridor?.routes.find((item) => item.id === id);
    setServiceRouteId(id);
    setDestinationCountry(
      route?.destinationCountries?.length === 1
        ? route.destinationCountries[0]
        : route && !route.destinationCountries?.length
          ? countryCodeFromText(route.destinationCountry)
          : "",
    );
  };
  const updateLine = (
    index: number,
    patch: Partial<Omit<QuotationLine, "id">>,
  ) =>
    setLines((items) =>
      items.map((item, itemIndex) =>
        itemIndex === index ? { ...item, ...patch } : item,
      ),
    );
  const addPrice = (id: string) => {
    const price = servicePriceItems.find((item) => item.id === id);
    if (!price || isManagedAirBaseRate(price)) return;
    const seaSize =
      quoteMode === "Sea"
        ? quotationSeaSizeFromPrice(`${price.code} ${price.name}`)
        : null;
    setLines((items) => [
      ...items,
      {
        entryKind: quoteMode === "Sea" && seaSize ? "SeaEntry" : "Charge",
        seaSize: seaSize ?? undefined,
        description: price.name,
        quantity: 1,
        unitPrice: price.price,
        discountAmount: 0,
      },
    ]);
  };
  const normalizedLines = lines.map((item) => {
    const enteredDescription = item.description.trim();
    const description =
      enteredDescription ||
      (item.entryKind === "AirPackage"
        ? "Box"
        : item.entryKind === "SeaEntry" && item.seaSize !== "Other"
          ? (item.seaSize ?? "Sea item")
          : "");
    const base = {
      ...item,
      description,
      quantity: Number(item.quantity) || 0,
      unitPrice:
        item.entryKind === "AirPackage"
          ? (managedAirRateItem?.price ?? 0)
          : Number(item.unitPrice) || 0,
      discountAmount: Number(item.discountAmount) || 0,
    };
    if (base.entryKind === "AirPackage") {
      const weights = airPackageWeights({
        quantity: base.quantity,
        actualWeightKg: Number(base.actualWeightKg) || 0,
        lengthCm: Number(base.lengthCm) || 0,
        widthCm: Number(base.widthCm) || 0,
        heightCm: Number(base.heightCm) || 0,
      });
      return {
        ...base,
        actualWeightKg: Number(base.actualWeightKg) || 0,
        lengthCm: Number(base.lengthCm) || 0,
        widthCm: Number(base.widthCm) || 0,
        heightCm: Number(base.heightCm) || 0,
        volumetricWeightKg: weights.volumetricWeightKg,
        chargeableWeightKg: weights.chargeableWeightKg,
        chargeableQuantity: weights.chargeableWeightKg,
      };
    }
    return { ...base, chargeableQuantity: base.quantity };
  });
  const linesValid =
    normalizedLines.length > 0 &&
    normalizedLines.every((item) => {
      const gross = quotationFinancialQuantity(item) * item.unitPrice;
      const common =
        item.description.length >= 2 &&
        item.description.length <= 160 &&
        item.quantity > 0 &&
        Number.isInteger(item.quantity) &&
        item.unitPrice > 0 &&
        (item.discountAmount ?? 0) >= 0 &&
        (item.discountAmount ?? 0) <= gross;
      if (!common) return false;
      if (item.entryKind === "AirPackage")
        return (
          (item.actualWeightKg ?? 0) > 0 &&
          (item.lengthCm ?? 0) > 0 &&
          (item.widthCm ?? 0) > 0 &&
          (item.heightCm ?? 0) > 0 &&
          (item.chargeableQuantity ?? 0) > 0
        );
      if (item.entryKind === "SeaEntry")
        return (
          Boolean(item.seaSize) &&
          (item.seaSize !== "Other" || item.description.length >= 2)
        );
      return true;
    });
  const validLines = linesValid ? normalizedLines : [];
  const calculatedTotals = quotationTotals(
    normalizedLines,
    Number(discount) || 0,
  );
  const {
    grossSubtotal,
    itemDiscount,
    subtotal,
    discount: discountAmount,
    total,
  } = calculatedTotals;
  const validDate = new Date(`${validUntil}T23:59:59`);
  const validityValid =
    !Number.isNaN(validDate.getTime()) &&
    validDate.getTime() > Date.now() &&
    validDate.getTime() <= Date.now() + 90 * 24 * 60 * 60 * 1000;
  const close = () => onClose();
  const disabledReasons = [
    !customer && "Choose the customer",
    !quoteMode && "Choose Air or Sea",
    !selectedCorridor && "Choose the country route",
    !selectedRoute && "Choose the destination service",
    !destinationCountry && "Choose the final destination country",
    quoteMode === "Air" &&
      selectedRoute &&
      !managedAirRateItem &&
      "Configure an active Air rate for this service under Sales → Shipping prices",
    !linesValid &&
      (quoteMode === "Air"
        ? "Complete every Air row with its count, actual kg, dimensions and valid discount"
        : "Complete every Sea row with its count, box or item type, price and valid discount"),
    !validityValid && "Choose a future validity date within 90 days",
    subtotal > 0 &&
      discountAmount >= subtotal &&
      "Discount must be below the subtotal",
    editing && editReason.trim().length < 8 && "Add a clear edit reason",
  ].filter(Boolean);
  const save = async () => {
    setValidationAttempted(true);
    if (
      disabledReasons.length ||
      !customer ||
      !selectedRoute ||
      !selectedCorridor ||
      !destinationCountry ||
      !validLines.length ||
      total <= 0 ||
      saving
    )
      return;
    setSaving(true);
    try {
      const quote: Quotation = {
        ...quotation,
        id: quoteNumber,
        apiId: quotation?.apiId,
        rowVersion: quotation?.rowVersion,
        customerId: customer.id,
        customerName: customer.name,
        branch: details.branch,
        currency: details.currency,
        serviceRouteId: selectedRoute.id,
        mode: selectedRoute.mode,
        route: selectedCorridor.label,
        destinationCountry,
        issuedAt: quotation?.issuedAt ?? todayInputValue(),
        validUntil,
        status,
        createdBy: quotation?.createdBy ?? user?.fullName ?? "Sales staff",
        note: note.trim(),
        goodsType,
        contents: contents.trim(),
        lines: validLines.map((item, index) => ({
          ...item,
          id: quotation?.lines[index]?.id ?? `QTL-${Date.now()}-${index}`,
        })),
        subtotal,
        discountAmount,
        total,
      };
      const ok = editing
        ? await updateQuotation(
            quote.id,
            quote,
            editReason,
            user?.fullName ?? "Sales staff",
          )
        : await createQuotation(quote, user?.fullName);
      notify({
        title: ok
          ? editing
            ? "Quotation updated"
            : "Quotation created"
          : editing
            ? "Quotation not updated"
            : "Quotation not created",
        detail: ok
          ? `${quote.id} · ${money(total, details.currency)} · ${status}`
          : "Check the customer, route, destination, validity, physical cargo rows, discount and amounts.",
        tone: ok ? "success" : "danger",
      });
      if (ok) close();
    } finally {
      setSaving(false);
    }
  };
  const physicalLines = normalizedLines.filter(
    (item) => item.entryKind === "AirPackage" || item.entryKind === "SeaEntry",
  );
  const physicalCount = physicalLines.reduce(
    (sum, item) => sum + item.quantity,
    0,
  );
  const airActualTotal = normalizedLines
    .filter((item) => item.entryKind === "AirPackage")
    .reduce((sum, item) => sum + (item.actualWeightKg ?? 0) * item.quantity, 0);
  const airChargedTotal = normalizedLines
    .filter((item) => item.entryKind === "AirPackage")
    .reduce((sum, item) => sum + (item.chargeableWeightKg ?? 0), 0);
  const removeLine = (index: number) =>
    setLines((items) => items.filter((_, itemIndex) => itemIndex !== index));
  return (
    <Drawer
      open={open}
      onClose={close}
      title={editing ? "Edit quotation" : "Create a quotation"}
      description="Build the customer offer using the active hub, managed route and item prices"
      width="xl"
      footer={
        <>
          <Button onClick={close} disabled={saving}>
            Cancel
          </Button>
          <Button
            variant="primary"
            className={disabledReasons.length ? "button-soft-disabled" : ""}
            data-incomplete={disabledReasons.length > 0}
            disabled={saving}
            onClick={save}
          >
            {editing ? <Pencil size={15} /> : <FilePlus2 size={15} />}{" "}
            {saving
              ? "Saving quotation…"
              : editing
                ? "Review and save"
                : "Check and create quotation"}
          </Button>
        </>
      }
    >
      <div className="shipment-create-shell">
        <section className="shipment-create-hero">
          <div className="shipment-create-hero-icon">
            <FilePlus2 size={24} />
          </div>
          <div className="shipment-create-hero-copy">
            <span>{editing ? "Edit quotation" : "New quotation"}</span>
            <h3>
              Prepare a clear, route-based offer before the shipment begins.
            </h3>
            <p>
              The quotation uses the active hub currency and carries its
              approved customer, route, items and discount into shipment
              creation.
            </p>
          </div>
          <div className="shipment-create-id-card">
            <small>Quotation number</small>
            <strong>{editing ? quoteNumber : "Generated on save"}</strong>
            <span>No invoice or shipment yet</span>
          </div>
        </section>
        <div
          className="shipment-create-guide"
          aria-label="Quotation creation steps"
        >
          <span>
            <strong>1</strong> Customer
          </span>
          <span>
            <strong>2</strong> Route
          </span>
          <span>
            <strong>3</strong> Items & price
          </span>
          <span>
            <strong>4</strong> Validity
          </span>
          <span>
            <strong>5</strong> Review
          </span>
        </div>
        <div className="invoice-number-rule shipment-create-rule">
          <ShieldCheck size={17} />
          <div>
            <strong>Offer first, shipment after acceptance</strong>
            <span>
              This saves a quotation only. An accepted quotation can open the
              complete shipment workflow, where the manifest, invoice and
              payment are confirmed.
            </span>
          </div>
        </div>
        <p className="shipment-required-note">
          <span className="field-required">*</span> Only fields marked with an
          asterisk are required.
        </p>
        {validationAttempted && disabledReasons.length > 0 && (
          <div className="shipment-attempt-alert" role="alert">
            <CircleAlert size={17} />
            <div>
              <strong>Quotation cannot be saved yet</strong>
              <span>
                {disabledReasons.join(" · ")}
                {disabledReasons.length > 3
                  ? ` · and ${disabledReasons.length - 3} more below`
                  : ""}
              </span>
            </div>
          </div>
        )}

        <div className="form-section shipment-step-card">
          <div className="shipment-step-heading">
            <span>1</span>
            <div>
              <h3>Customer and quotation record</h3>
              <p>
                Choose a saved customer from the active hub. The protected
                quotation number is issued safely on save.
              </p>
            </div>
          </div>
          <div className="form-grid">
            <div>
              <span className="field-label">Quotation number</span>
              <ReadOnlyValue
                value={editing ? quoteNumber : "Generated safely when saved"}
              />
            </div>
            <div className="shipment-route-readout">
              <span>Issuing hub and currency</span>
              <strong>
                {details.branch} · {details.currency}
              </strong>
              <small>
                Controlled by the branch selected at the top of the dashboard.
              </small>
            </div>
            <div className="form-grid-full">
              <label className="field-label" htmlFor="quote-client">
                Customer <span className="field-required">*</span>
              </label>
              <AppSelect
                id="quote-client"
                className="field-select"
                value={customerId}
                disabled={editing}
                onChange={(event) => {
                  setCustomerId(event.target.value);
                  setRouteCorridorKey("");
                  setServiceRouteId("");
                  setDestinationCountry("");
                }}
              >
                <option value="">Choose a saved customer</option>
                {customers.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                    {item.phone ? ` · ${item.phone}` : ""}
                  </option>
                ))}
              </AppSelect>
            </div>
          </div>
          {customer && (
            <div className="match-clear">
              <CheckCircle2 size={16} />
              <div>
                <strong>
                  {customer.name} · {customer.clientNumber || "Saved customer"}
                </strong>
                <span>
                  {customer.phone}
                  {customer.email ? ` · ${customer.email}` : ""}
                </span>
              </div>
            </div>
          )}
        </div>

        <div className="form-section shipment-step-card">
          <div className="shipment-step-heading compact">
            <span>2</span>
            <div>
              <h3 className="shipment-form-title">Route and transport</h3>
              <p className="shipment-form-help">
                Choose Air or Sea first, then complete the managed country route
                from left to right.
              </p>
            </div>
          </div>
          <fieldset className="shipment-mode-fieldset mt-4">
            <legend>
              How will the quoted service travel?{" "}
              <span className="field-required">*</span>
            </legend>
            <div className="shipment-mode-choice">
              <button
                type="button"
                className={quoteMode === "Air" ? "active" : ""}
                aria-pressed={quoteMode === "Air"}
                onClick={() => chooseMode("Air")}
              >
                <Plane size={20} />
                <span>
                  <strong>Air</strong>
                  <small>Quote kilograms, packages or Air services</small>
                </span>
              </button>
              <button
                type="button"
                className={quoteMode === "Sea" ? "active" : ""}
                aria-pressed={quoteMode === "Sea"}
                onClick={() => chooseMode("Sea")}
              >
                <Ship size={20} />
                <span>
                  <strong>Sea</strong>
                  <small>Quote box sizes, machines or other items</small>
                </span>
              </button>
            </div>
          </fieldset>
          {quoteMode ? (
            <div className="shipment-substep mt-4">
              <div className="shipment-substep-title">
                <span>Route details</span>
                <small>
                  The active hub is automatic. Delivery city and manifest are
                  confirmed when the quotation becomes a shipment.
                </small>
              </div>
              <div className="form-grid">
                <div className="shipment-route-readout">
                  <span>Route from hub</span>
                  <strong>
                    {selectedCorridor?.label ??
                      `${details.branch} → Choose destination`}
                  </strong>
                  <small>
                    {details.branch} is the automatic issuing and dispatch hub.
                  </small>
                </div>
                <div>
                  <label className="field-label" htmlFor="quote-route">
                    Country route <span className="field-required">*</span>
                  </label>
                  <AppSelect
                    id="quote-route"
                    className="field-select"
                    value={routeCorridorKey}
                    onChange={(event) => chooseRoute(event.target.value)}
                  >
                    <option value="">
                      {availableCorridors.length
                        ? "Choose a country route"
                        : "No active route for this hub and method"}
                    </option>
                    {availableCorridors.map((item) => (
                      <option value={item.key} key={item.key}>
                        {item.label}
                      </option>
                    ))}
                  </AppSelect>
                </div>
                <div>
                  <label className="field-label" htmlFor="quote-service">
                    Destination hub / area <span className="field-required">*</span>
                  </label>
                  <AppSelect
                    id="quote-service"
                    className="field-select"
                    value={serviceRouteId}
                    disabled={!selectedCorridor}
                    onChange={(event) => chooseService(event.target.value)}
                  >
                    <option value="">
                      {selectedCorridor
                        ? "Choose the destination hub or area"
                        : "Choose the country route first"}
                    </option>
                    {selectedCorridor?.routes.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.destinationCountry}
                        {item.destinationCity
                          ? ` · ${destinationHubLabel(item.destinationCity)}`
                          : ""}
                      </option>
                    ))}
                  </AppSelect>
                </div>
                <div>
                  <span className="field-label">
                    Final destination country{" "}
                    <span className="field-required">*</span>
                  </span>
                  {selectedRoute?.destinationCountries &&
                  selectedRoute.destinationCountries.length > 1 ? (
                    <AppSelect
                      id="quote-country"
                      className="field-select"
                      value={destinationCountry}
                      onChange={(event) =>
                        setDestinationCountry(event.target.value)
                      }
                    >
                      <option value="">Choose destination</option>
                      {selectedRoute.destinationCountries.map((code) => (
                        <option value={code} key={code}>
                          {countryNameFromCode(code)}
                        </option>
                      ))}
                    </AppSelect>
                  ) : (
                    <ReadOnlyValue
                      value={
                        destinationCountry
                          ? countryNameFromCode(destinationCountry)
                          : ""
                      }
                      empty="Choose a destination hub or area first"
                    />
                  )}
                </div>
                {selectedRoute && (
                  <div className="shipment-route-hint form-grid-full">
                    <CheckCircle2 size={16} />
                    <div>
                      <strong>{selectedCorridor?.label}</strong>
                      <span>
                        {destinationHubLabel(selectedRoute.destinationCity) ||
                          selectedRoute.destinationCountry}{" "}
                        · {details.currency} pricing from {details.branch}.
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="shipment-method-empty mt-4">
              <CircleAlert size={17} />
              <span>
                Select Air or Sea to see the correct routes and prices.
              </span>
            </div>
          )}
        </div>

        <div className="form-section shipment-step-card">
          <div className="shipment-step-heading compact">
            <span>3</span>
            <div>
              <h3 className="shipment-form-title">Packages and price</h3>
              <p className="shipment-form-help">
                Enter the cargo exactly as it will appear when this quotation
                becomes a shipment.
              </p>
            </div>
          </div>
          {selectedRoute && (
            <div
              className={`shipment-pricing-note shipment-pricing-intro mt-4 ${quoteMode === "Sea" ? "sea" : ""}`}
            >
              {quoteMode === "Air" ? <Plane size={16} /> : <Ship size={16} />}
              <div>
                <strong>{quoteMode} quotation cargo</strong>
                <span>
                  {quoteMode === "Sea"
                    ? "Keep each box size or other item as one row and preserve its quantity."
                    : "Measure every physical package row now. Its quantity, dimensions, charged weight and discount transfer unchanged to the shipment."}
                </span>
              </div>
            </div>
          )}
          {selectedRoute && selectableManagedPrices.length > 0 && (
            <div className="shipment-charge-catalogue mt-4">
              <label className="field-label" htmlFor="quote-price-list">
                Add from managed shipping prices
              </label>
              <AppSelect
                id="quote-price-list"
                className="field-select"
                defaultValue=""
                onChange={(event) => {
                  addPrice(event.target.value);
                  event.target.value = "";
                }}
              >
                <option value="">Choose a managed price</option>
                {selectableManagedPrices.map((item) => (
                  <option value={item.id} key={item.id}>
                    {item.name} · {money(item.price, item.currency)} /{" "}
                    {item.unit}
                  </option>
                ))}
              </AppSelect>
            </div>
          )}
          {quoteMode === "Air" && (
            <div className="air-package-builder mt-4">
              <div className="air-package-builder-head">
                <div>
                  <strong>Measure every physical package separately</strong>
                  <span>
                    One quotation row stays one shipment row. Quantity records
                    how many matching packages exist.
                  </span>
                </div>
                <Button
                  onClick={() =>
                    setLines((items) => [...items, newQuotationLine("Air")])
                  }
                >
                  <Plus size={15} />
                  Add package
                </Button>
              </div>
              <div className="air-package-list">
                {lines.map((line, index) => {
                  if (line.entryKind !== "AirPackage") return null;
                  const calculated = normalizedLines[index];
                  const rowGross =
                    quotationFinancialQuantity(calculated) *
                    calculated.unitPrice;
                  const usesVolumetric =
                    (calculated.volumetricWeightKg ?? 0) >
                    (calculated.actualWeightKg ?? 0) * calculated.quantity;
                  return (
                    <div className="air-package-row" key={`air-${index}`}>
                      <div className="air-package-index">
                        <span>
                          {
                            lines
                              .slice(0, index + 1)
                              .filter((item) => item.entryKind === "AirPackage")
                              .length
                          }
                        </span>
                        <strong>Package</strong>
                      </div>
                      <div className="air-package-fields">
                        <div className="air-package-description">
                          <label className="field-label">Description</label>
                          <input
                            className="field-input"
                            value={line.description}
                            onChange={(event) =>
                              updateLine(index, {
                                description: event.target.value,
                              })
                            }
                            placeholder="Box, parcel, machine…"
                          />
                        </div>
                        <div>
                          <label className="field-label">
                            Quantity <span className="field-required">*</span>
                          </label>
                          <input
                            className="field-input"
                            type="number"
                            min="1"
                            step="1"
                            value={line.quantity || ""}
                            onChange={(event) =>
                              updateLine(index, {
                                quantity: Number(event.target.value),
                              })
                            }
                          />
                        </div>
                        <div>
                          <label className="field-label">
                            Actual kg <span className="field-required">*</span>
                          </label>
                          <input
                            className="field-input"
                            type="number"
                            min="0.01"
                            step="0.01"
                            value={line.actualWeightKg || ""}
                            onChange={(event) =>
                              updateLine(index, {
                                actualWeightKg: Number(event.target.value),
                              })
                            }
                          />
                        </div>
                        <div>
                          <label className="field-label">
                            Length cm <span className="field-required">*</span>
                          </label>
                          <input
                            className="field-input"
                            type="number"
                            min="0.01"
                            step="0.01"
                            value={line.lengthCm || ""}
                            onChange={(event) =>
                              updateLine(index, {
                                lengthCm: Number(event.target.value),
                              })
                            }
                          />
                        </div>
                        <div>
                          <label className="field-label">
                            Width cm <span className="field-required">*</span>
                          </label>
                          <input
                            className="field-input"
                            type="number"
                            min="0.01"
                            step="0.01"
                            value={line.widthCm || ""}
                            onChange={(event) =>
                              updateLine(index, {
                                widthCm: Number(event.target.value),
                              })
                            }
                          />
                        </div>
                        <div>
                          <label className="field-label">
                            Height cm <span className="field-required">*</span>
                          </label>
                          <input
                            className="field-input"
                            type="number"
                            min="0.01"
                            step="0.01"
                            value={line.heightCm || ""}
                            onChange={(event) =>
                              updateLine(index, {
                                heightCm: Number(event.target.value),
                              })
                            }
                          />
                        </div>
                        <div>
                          <label className="field-label">
                            Discount · {details.currency}
                          </label>
                          <input
                            className="field-input"
                            type="number"
                            min="0"
                            max={rowGross || undefined}
                            step="0.01"
                            value={line.discountAmount ?? 0}
                            onChange={(event) =>
                              updateLine(index, {
                                discountAmount: Number(event.target.value),
                              })
                            }
                          />
                        </div>
                      </div>
                      <div
                        className={`air-package-result ${usesVolumetric ? "volumetric" : "actual"}`}
                      >
                        <span>
                          Actual{" "}
                          <strong>
                            {(
                              (calculated.actualWeightKg ?? 0) *
                              calculated.quantity
                            ).toFixed(0)}{" "}
                            kg
                          </strong>
                        </span>
                        <span>
                          Volumetric{" "}
                          <strong>
                            {(calculated.volumetricWeightKg ?? 0).toFixed(0)} kg
                          </strong>
                        </span>
                        <span>
                          Charged{" "}
                          <strong>
                            {(calculated.chargeableWeightKg ?? 0).toFixed(0)} kg
                          </strong>
                        </span>
                        <span>
                          After discount{" "}
                          <strong>
                            {money(
                              Math.max(
                                0,
                                rowGross - (calculated.discountAmount ?? 0),
                              ),
                              details.currency,
                            )}
                          </strong>
                        </span>
                        <small>
                          {usesVolumetric
                            ? "Volumetric is higher"
                            : "Actual is higher"}
                        </small>
                      </div>
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label="Remove package"
                        disabled={
                          lines.filter(
                            (item) => item.entryKind === "AirPackage",
                          ).length === 1
                        }
                        onClick={() => removeLine(index)}
                      >
                        <Trash2 size={15} />
                      </Button>
                    </div>
                  );
                })}
              </div>
              <div className="air-package-totals">
                <span>
                  <small>Physical packages</small>
                  <strong>{physicalCount}</strong>
                </span>
                <span>
                  <small>Total actual kg</small>
                  <strong>{airActualTotal.toFixed(0)}</strong>
                </span>
                <span>
                  <small>Total charged kg</small>
                  <strong>{airChargedTotal.toFixed(0)}</strong>
                </span>
                <span>
                  <small>Package rows</small>
                  <strong>{physicalLines.length}</strong>
                </span>
              </div>
            </div>
          )}
          {quoteMode === "Sea" && (
            <div className="air-package-builder sea-entry-builder mt-4">
              <div className="air-package-builder-head">
                <div>
                  <strong>Add every Sea box or item as a row</strong>
                  <span>
                    Use quantity for matching boxes or items. The row is not
                    split when the quotation becomes a shipment.
                  </span>
                </div>
                <Button
                  onClick={() =>
                    setLines((items) => [...items, newQuotationLine("Sea")])
                  }
                >
                  <Plus size={15} />
                  Add Sea entry
                </Button>
              </div>
              <div className="air-package-list">
                {lines.map((line, index) => {
                  if (line.entryKind !== "SeaEntry") return null;
                  const calculated = normalizedLines[index];
                  const gross = calculated.quantity * calculated.unitPrice;
                  return (
                    <div
                      className="air-package-row sea-entry-row"
                      key={`sea-${index}`}
                    >
                      <div className="air-package-index">
                        <span>
                          {
                            lines
                              .slice(0, index + 1)
                              .filter((item) => item.entryKind === "SeaEntry")
                              .length
                          }
                        </span>
                        <strong>Entry</strong>
                      </div>
                      <div className="air-package-fields sea-entry-fields">
                        <div>
                          <label className="field-label">
                            Box size or item{" "}
                            <span className="field-required">*</span>
                          </label>
                          <AppSelect
                            className="field-select"
                            value={line.seaSize ?? "Medium"}
                            onChange={(event) =>
                              updateLine(index, {
                                seaSize: event.target.value as SeaCargoSize,
                              })
                            }
                          >
                            {quotationSeaSizes.map((size) => (
                              <option key={size}>{size}</option>
                            ))}
                          </AppSelect>
                        </div>
                        <div>
                          <label className="field-label">
                            Quantity <span className="field-required">*</span>
                          </label>
                          <input
                            className="field-input"
                            type="number"
                            min="1"
                            step="1"
                            value={line.quantity || ""}
                            onChange={(event) =>
                              updateLine(index, {
                                quantity: Number(event.target.value),
                              })
                            }
                          />
                        </div>
                        <div>
                          <label className="field-label">
                            Amount · {details.currency}{" "}
                            <span className="field-required">*</span>
                          </label>
                          <input
                            className="field-input"
                            type="number"
                            min="0.01"
                            step="0.01"
                            value={line.unitPrice || ""}
                            onChange={(event) =>
                              updateLine(index, {
                                unitPrice: Number(event.target.value),
                              })
                            }
                          />
                        </div>
                        <div>
                          <label className="field-label">
                            Discount · {details.currency}
                          </label>
                          <input
                            className="field-input"
                            type="number"
                            min="0"
                            max={gross || undefined}
                            step="0.01"
                            value={line.discountAmount ?? 0}
                            onChange={(event) =>
                              updateLine(index, {
                                discountAmount: Number(event.target.value),
                              })
                            }
                          />
                        </div>
                        <div className="air-package-description">
                          <label className="field-label">
                            Description{" "}
                            {line.seaSize === "Other" && (
                              <span className="field-required">*</span>
                            )}
                          </label>
                          <input
                            className="field-input"
                            maxLength={160}
                            value={line.description}
                            onChange={(event) =>
                              updateLine(index, {
                                description: event.target.value,
                              })
                            }
                            placeholder={
                              line.seaSize === "Other"
                                ? "Machine, pallet, furniture or other item"
                                : "Item details"
                            }
                          />
                        </div>
                      </div>
                      <div className="air-package-result actual">
                        <span>
                          Gross{" "}
                          <strong>{money(gross, details.currency)}</strong>
                        </span>
                        <span>
                          Discount{" "}
                          <strong>
                            {money(
                              calculated.discountAmount ?? 0,
                              details.currency,
                            )}
                          </strong>
                        </span>
                        <span>
                          After discount{" "}
                          <strong>
                            {money(
                              Math.max(
                                0,
                                gross - (calculated.discountAmount ?? 0),
                              ),
                              details.currency,
                            )}
                          </strong>
                        </span>
                        <small>
                          {line.seaSize === "Other"
                            ? "Separately priced Sea item"
                            : `${line.seaSize} box`}
                        </small>
                      </div>
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label="Remove Sea entry"
                        disabled={
                          lines.filter((item) => item.entryKind === "SeaEntry")
                            .length === 1
                        }
                        onClick={() => removeLine(index)}
                      >
                        <Trash2 size={15} />
                      </Button>
                    </div>
                  );
                })}
              </div>
              <div className="air-package-totals sea-entry-totals">
                <span>
                  <small>Entry rows</small>
                  <strong>{physicalLines.length}</strong>
                </span>
                <span>
                  <small>Total boxes / items</small>
                  <strong>{physicalCount}</strong>
                </span>
                <span>
                  <small>Rows after discounts</small>
                  <strong>
                    {money(
                      normalizedLines
                        .filter((item) => item.entryKind === "SeaEntry")
                        .reduce(
                          (sum, item) =>
                            sum +
                            Math.max(
                              0,
                              item.quantity * item.unitPrice -
                                (item.discountAmount ?? 0),
                            ),
                          0,
                        ),
                      details.currency,
                    )}
                  </strong>
                </span>
              </div>
            </div>
          )}
          {quoteMode && (
            <section className="shipment-extra-charge-builder mt-4">
              <div className="shipment-extra-charge-head">
                <div>
                  <strong>
                    {quoteMode === "Sea"
                      ? "Packaging and additional charges"
                      : "Additional charges"}
                  </strong>
                  <span>
                    {quoteMode === "Sea"
                      ? "Add packaging supplied by BiGSAM, such as cartons, barrels, Amazon bags, wrapping or another approved fee. These rows do not change the physical cargo count."
                      : "Battery, NAFDAC, pickup, handling and other fees remain separate from package counts."}
                  </span>
                </div>
                <Button
                  onClick={() =>
                    setLines((items) => [
                      ...items,
                      {
                        entryKind: "Charge",
                        description: "",
                        quantity: 1,
                        unitPrice: 0,
                        discountAmount: 0,
                      },
                    ])
                  }
                >
                  <Plus size={15} />
                  {quoteMode === "Sea"
                    ? "Add packaging charge"
                    : "Custom charge"}
                </Button>
              </div>
              {lines.some((item) => item.entryKind === "Charge") && (
                <div className="shipment-extra-charge-list">
                  {lines.map((line, index) => {
                    if (line.entryKind !== "Charge") return null;
                    const gross = line.quantity * line.unitPrice;
                    return (
                      <div
                        className="shipment-extra-charge-row"
                        key={`charge-${index}`}
                      >
                        <span>
                          {
                            lines
                              .slice(0, index + 1)
                              .filter((item) => item.entryKind === "Charge")
                              .length
                          }
                        </span>
                        <label>
                          <small>Charge name</small>
                          <input
                            className="field-input"
                            value={line.description}
                            onChange={(event) =>
                              updateLine(index, {
                                description: event.target.value,
                              })
                            }
                            placeholder={
                              quoteMode === "Sea"
                                ? "Packaging box, barrel, Amazon bag…"
                                : "Battery, NAFDAC, pickup…"
                            }
                          />
                        </label>
                        <label>
                          <small>Qty</small>
                          <input
                            className="field-input"
                            type="number"
                            min="1"
                            step="1"
                            value={line.quantity || ""}
                            onChange={(event) =>
                              updateLine(index, {
                                quantity: Number(event.target.value),
                              })
                            }
                          />
                        </label>
                        <label>
                          <small>Price · {details.currency}</small>
                          <input
                            className="field-input"
                            type="number"
                            min="0.01"
                            step="0.01"
                            value={line.unitPrice || ""}
                            onChange={(event) =>
                              updateLine(index, {
                                unitPrice: Number(event.target.value),
                              })
                            }
                          />
                        </label>
                        <label>
                          <small>Discount · {details.currency}</small>
                          <input
                            className="field-input"
                            type="number"
                            min="0"
                            max={gross || undefined}
                            step="0.01"
                            value={line.discountAmount ?? 0}
                            onChange={(event) =>
                              updateLine(index, {
                                discountAmount: Number(event.target.value),
                              })
                            }
                          />
                        </label>
                        <output>
                          {money(
                            Math.max(0, gross - (line.discountAmount ?? 0)),
                            details.currency,
                          )}
                        </output>
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label="Remove charge"
                          onClick={() => removeLine(index)}
                        >
                          <Trash2 size={15} />
                        </Button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}
          {quoteMode && (
            <div className="form-grid mt-4">
              <div className="shipment-quantity-readout">
                <span>Total physical boxes / items</span>
                <strong>{physicalCount}</strong>
                <small>
                  Calculated from the row quantities above and transferred
                  unchanged.
                </small>
              </div>
              <div>
                <label className="field-label" htmlFor="quote-goods-type">
                  Handling
                </label>
                <AppSelect
                  id="quote-goods-type"
                  className="field-select"
                  value={goodsType}
                  onChange={(event) =>
                    setGoodsType(event.target.value as typeof goodsType)
                  }
                >
                  <option>Non-fragile</option>
                  <option>Fragile</option>
                  <option>Mixed</option>
                </AppSelect>
              </div>
              <div className="form-grid-full">
                <label className="field-label" htmlFor="quote-contents">
                  Contents
                </label>
                <textarea
                  id="quote-contents"
                  className="field-textarea shipment-compact-textarea"
                  value={contents}
                  onChange={(event) => setContents(event.target.value)}
                  placeholder="What is inside, if the customer provided it?"
                />
              </div>
            </div>
          )}
        </div>

        <div className="form-section shipment-step-card">
          <div className="shipment-step-heading compact">
            <span>4</span>
            <div>
              <h3 className="shipment-form-title">
                Validity and customer note
              </h3>
              <p className="shipment-form-help">
                Set how long the offer remains valid and whether it is saved as
                a draft or recorded as sent.
              </p>
            </div>
          </div>
          <div className="form-grid mt-4">
            <div>
              <label className="field-label" htmlFor="quote-valid">
                Valid until <span className="field-required">*</span>
              </label>
              <input
                id="quote-valid"
                className="field-input"
                type="date"
                min={new Date(Date.now() + 86400000).toISOString().slice(0, 10)}
                max={new Date(Date.now() + 90 * 86400000)
                  .toISOString()
                  .slice(0, 10)}
                value={validUntil}
                onChange={(event) => setValidUntil(event.target.value)}
              />
              <small className="field-help">
                Choose a future date within 90 days.
              </small>
            </div>
            <div>
              <label className="field-label" htmlFor="quote-status">
                Starting status
              </label>
              <AppSelect
                id="quote-status"
                className="field-select"
                value={status}
                onChange={(event) =>
                  setStatus(event.target.value as typeof status)
                }
              >
                <option>Draft</option>
                <option>Sent</option>
              </AppSelect>
            </div>
            <div className="form-grid-full">
              <label className="field-label" htmlFor="quote-note">
                Customer-facing note
              </label>
              <textarea
                id="quote-note"
                className="field-textarea shipment-compact-textarea"
                maxLength={1000}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="Delivery limits, price conditions or anything the customer should know."
              />
            </div>
            {editing && (
              <div className="form-grid-full">
                <label className="field-label" htmlFor="quote-edit-reason">
                  Reason for this change{" "}
                  <span className="field-required">*</span>
                </label>
                <textarea
                  id="quote-edit-reason"
                  className="field-textarea shipment-compact-textarea"
                  value={editReason}
                  onChange={(event) => setEditReason(event.target.value)}
                  placeholder="At least 8 characters for the audit history"
                />
              </div>
            )}
          </div>
        </div>

        <div className="form-section shipment-step-card">
          <div className="shipment-step-heading compact">
            <span>5</span>
            <div>
              <h3 className="shipment-form-title">Discount and final review</h3>
              <p className="shipment-form-help">
                Confirm the complete offer before it is saved or sent to the
                customer.
              </p>
            </div>
          </div>
          <div className="form-grid mt-4">
            <div>
              <label className="field-label" htmlFor="quote-discount">
                Discount amount · {details.currency}
              </label>
              <input
                id="quote-discount"
                className="field-input"
                type="number"
                min="0"
                max={subtotal || undefined}
                step="0.01"
                value={discount}
                onChange={(event) => setDiscount(event.target.value)}
                placeholder="0.00"
              />
            </div>
            <div className="shipment-quantity-readout">
              <span>Quotation rows</span>
              <strong>{lines.length}</strong>
              <small>
                {quoteMode || "Transport method not selected"} ·{" "}
                {selectedCorridor?.label || "Route not selected"}
              </small>
            </div>
          </div>
          <div className="finance-check-summary mt-3">
            <span>
              Rows before discounts
              <strong>{money(grossSubtotal, details.currency)}</strong>
            </span>
            <span>
              Item discounts
              <strong>{money(itemDiscount, details.currency)}</strong>
            </span>
            <span>
              Subtotal<strong>{money(subtotal, details.currency)}</strong>
            </span>
            <span>
              Final discount
              <strong>{money(discountAmount, details.currency)}</strong>
            </span>
            <span>
              Amount after discounts
              <strong>{money(total, details.currency)}</strong>
            </span>
          </div>
          {disabledReasons.length > 0 ? (
            <div className="shipment-validation-panel mt-4">
              <CircleAlert size={16} />
              <div>
                <strong>Complete before saving</strong>
                <ul>
                  {disabledReasons.map((item) => (
                    <li key={String(item)}>{item}</li>
                  ))}
                </ul>
              </div>
            </div>
          ) : (
            <div className="shipment-validation-ready mt-4">
              <ShieldCheck size={16} />
              <div>
                <strong>Ready for the final check</strong>
                <span>
                  {money(total, details.currency)} will be saved for{" "}
                  {customer?.name} on the {selectedCorridor?.label} route.
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    </Drawer>
  );
}

export default function SalesPage() {
  const { customers, quotations } = useOperations();
  const { hasPermission } = useAuth();
  const { notify } = useApp();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("All");
  const [currency, setCurrency] = useState("All");
  const [freightMode, setFreightMode] = useState<FreightModeFilter>("All");
  const [newOpen, setNewOpen] = useState(false);
  const [editing, setEditing] = useState<Quotation | null>(null);
  const selected =
    quotations.find((item) => item.id === searchParams.get("quote")) ?? null;
  const visible = useMemo(
    () =>
      newestSalesFirst(quotations.filter(
        (item) =>
          `${item.id} ${item.customerName} ${item.route} ${item.createdBy}`
            .toLowerCase()
            .includes(query.toLowerCase()) &&
          (status === "All" || item.status === status) &&
          (currency === "All" || item.currency === currency) &&
          matchesFreightMode(item.mode, freightMode),
      ), (item) => item.createdAt),
    [currency, freightMode, query, quotations, status],
  );
  const pages = usePagination(
    visible,
    10,
    `${query}-${status}-${currency}-${freightMode}`,
  );
  const rows = visible.map((item) => ({
    Quotation: item.id,
    Client: item.customerName,
    Transport: item.mode ?? "",
    Route: item.route,
    Branch: item.branch,
    Issued: item.issuedAt,
    ValidUntil: item.validUntil,
    Amount: item.total,
    Currency: item.currency,
    Status: item.status,
    CreatedBy: item.createdBy,
  }));
  const decided = quotations.filter((item) =>
    ["Accepted", "Expired", "Cancelled"].includes(item.status),
  );
  const accepted = decided.filter((item) => item.status === "Accepted").length;
  const downloadQuotation = async (item: Quotation) => {
    try {
      await downloadQuotationSheetPdf({
        quote: item,
        customer: customers.find((customer) => customer.id === item.customerId),
      });
      notify({
        title: `${item.id} downloaded`,
        detail: "The quotation PDF is ready.",
        tone: "success",
        presentation: "toast",
      });
    } catch (error) {
      notify({
        title: "Quotation could not be downloaded",
        detail: error instanceof Error ? error.message : "Please try again.",
        tone: "danger",
      });
    }
  };
  const openNewQuotation = () => {
    setQuery("");
    setStatus("All");
    setCurrency("All");
    setFreightMode("All");
    setEditing(null);
    setNewOpen(true);
  };
  const closeQuotationEditor = () => {
    setNewOpen(false);
    setEditing(null);
    setQuery("");
    setStatus("All");
    setCurrency("All");
    setFreightMode("All");
  };
  return (
    <>
      <PageHeader
        eyebrow="Sales · Quotations"
        title="Clear prices before the client is invoiced"
        description="Create and track price offers before a shipment starts."
        actions={
          <>
            <ExportMenu filename="sales-quotations" rows={rows} />
            {hasPermission("sales:manage") && (
              <Button variant="primary" onClick={openNewQuotation}>
                <Plus size={15} />
                New quotation
              </Button>
            )}
          </>
        }
      />
      <WorkspaceSpotlight
        icon={<FilePlus2 size={27} />}
        eyebrow="Quotation desk"
        title="Price first, ship after approval."
        description="Use one clear offer for the client, then turn accepted work into a shipment when ready."
        badges={["Branch currency", "Offer before invoice"]}
        guidance={[
          "Quote is price only.",
          "Accepted quotes can start a shipment.",
          "Closed quotes stay in history.",
        ]}
        tone="blue"
      />
      <div className="mini-stat-grid sales-stat-grid">
        {[
          {
            label: "All quotations",
            value: String(quotations.length),
            meta: "Every status remains visible",
            icon: FilePlus2,
            tone: "slate",
          },
          {
            label: "Waiting for client",
            value: String(
              quotations.filter((item) => item.status === "Sent").length,
            ),
            meta: "Sent and not yet decided",
            icon: Send,
            tone: "blue",
          },
          {
            label: "Accepted",
            value: String(
              quotations.filter((item) => item.status === "Accepted").length,
            ),
            meta: "Ready for shipment",
            icon: CheckCircle2,
            tone: "green",
          },
          {
            label: "Accepted result",
            value: decided.length
              ? `${Math.round((accepted / decided.length) * 100)}%`
              : "—",
            meta: `${accepted} accepted from ${decided.length} decided`,
            icon: CircleAlert,
            tone: "amber",
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <Card
              className={`mini-stat sales-stat ${item.tone}`}
              key={item.label}
            >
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
        searchPlaceholder="Search quotation, client, route or staff member…"
        selects={[
          {
            label: "Transport",
            value: freightMode,
            onChange: (value) => setFreightMode(value as FreightModeFilter),
            options: freightModeFilterOptions,
          },
          {
            label: "Status",
            value: status,
            onChange: setStatus,
            options: ["All", ...statuses],
          },
          {
            label: "Currency",
            value: currency,
            onChange: setCurrency,
            options: ["All", "GBP", "NGN", "USD"],
          },
        ]}
        onClear={() => {
          setQuery("");
          setStatus("All");
          setCurrency("All");
          setFreightMode("All");
        }}
      />
      {visible.length ? (
        <Card className="data-card sales-table-card">
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Quotation</th>
                  <th>Customer</th>
                  <th>Route</th>
                  <th>Valid until</th>
                  <th>Amount</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {pages.pageItems.map((item) => {
                  const customer = customers.find(
                    (entry) => entry.id === item.customerId,
                  );
                  return (
                    <tr
                      key={item.id}
                      onClick={() => setSearchParams({ quote: item.id })}
                    >
                      <td>
                        <span className="table-id sales-full-value">
                          {item.id}
                        </span>
                        <small className="block text-slate-400">
                          <CalendarDays size={11} />{" "}
                          {displayDate(item.issuedAt)}
                        </small>
                      </td>
                      <td>
                        <strong className="block text-slate-700 sales-full-value">
                          {item.customerName}
                        </strong>
                        {customer?.phone && (
                          <small className="block text-slate-400 sales-full-value">
                            {customer.phone}
                          </small>
                        )}
                        {customer?.email && (
                          <small className="block text-slate-400 sales-full-value">
                            {customer.email}
                          </small>
                        )}
                      </td>
                      <td className="sales-full-value">
                        {item.route}
                        <small className="block text-slate-400">
                          {item.branch}
                        </small>
                      </td>
                      <td>{displayDate(item.validUntil)}</td>
                      <td className="table-amount">
                        {money(item.total, item.currency)}
                      </td>
                      <td>
                        <StatusPill tone={tone(item.status)}>
                          {item.status}
                        </StatusPill>
                      </td>
                      <td>
                        <RecordActionsMenu
                          label="Select action"
                          actions={[
                            {
                              label: "View quotation",
                              icon: Eye,
                              onSelect: () =>
                                setSearchParams({ quote: item.id }),
                            },
                            {
                              label: "Edit quotation",
                              icon: Pencil,
                              disabled:
                                !hasPermission("sales:manage") ||
                                !["Draft", "Sent"].includes(item.status),
                              onSelect: () => {
                                setEditing(item);
                                setNewOpen(true);
                              },
                            },
                            {
                              label: "Download PDF",
                              icon: Download,
                              onSelect: () => downloadQuotation(item),
                            },
                            {
                              label: "Start shipment",
                              icon: ReceiptText,
                              disabled: item.status !== "Accepted",
                              onSelect: () =>
                                navigate(
                                  `/shipments?quote=${encodeURIComponent(item.id)}`,
                                ),
                            },
                            {
                              label: "Cancel quotation",
                              icon: Trash2,
                              tone: "danger",
                              disabled:
                                !hasPermission("sales:manage") ||
                                ["Accepted", "Converted", "Cancelled"].includes(
                                  item.status,
                                ),
                              onSelect: () =>
                                setSearchParams({
                                  quote: item.id,
                                  action: "cancel",
                                }),
                            },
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
            noun="quotations"
          />
        </Card>
      ) : (
        <Card className="sales-table-card">
          <EmptyState
            icon={<Search size={20} />}
            title="No quotations match"
            description="Change the filters or create a quotation."
          />
        </Card>
      )}
      {!visible.length && (
        <Pagination
          page={pages.page}
          pageSize={pages.pageSize}
          total={0}
          onPageChange={pages.setPage}
          onPageSizeChange={pages.setPageSize}
          noun="quotations"
        />
      )}
      <QuoteDrawer
        quote={selected}
        startAction={
          searchParams.get("action") === "cancel" ? "cancel" : undefined
        }
        onClose={() => setSearchParams({})}
        onEdit={(quote) => {
          setSearchParams({});
          setEditing(quote);
          setNewOpen(true);
        }}
      />
      <NewQuoteDrawer
        key={editing?.id ?? (newOpen ? "new-quote-open" : "new-quote-closed")}
        open={newOpen}
        quotation={editing}
        onClose={closeQuotationEditor}
      />
    </>
  );
}
