import { AppSelect } from "../components/AppSelect";
import {
  ArrowDownToLine,
  CheckCircle2,
  CircleAlert,
  Download,
  Eye,
  Pencil,
  ReceiptText,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ReceiptPrint } from "../components/ReceiptPrint";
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
import { money } from "../lib/format";
import { newestSalesFirst } from "../lib/sales-history";
import {
  buildInvoiceFreightModeIndex,
  freightModeFilterOptions,
  matchesFreightMode,
  type FreightModeFilter,
} from "../lib/freight-mode";
import { downloadReceiptPdf } from "../lib/receipt-pdf";
import { userFacingError } from "../lib/api-client";
import type { PaymentMethod, Receipt } from "../types";

const methods: PaymentMethod[] = ["Bank transfer", "Card", "Cash"];
const allowedMethods = (branch?: string) =>
  branch?.startsWith("Lagos")
    ? methods.filter((item) => item === "Bank transfer")
    : methods;

function PaymentDrawer({
  open,
  initialInvoiceId,
  onClose,
}: {
  open: boolean;
  initialInvoiceId?: string;
  onClose: () => void;
}) {
  const { invoices, recordPayment } = useOperations();
  const { user } = useAuth();
  const { notify } = useApp();
  const [invoiceId, setInvoiceId] = useState("");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<PaymentMethod>("Bank transfer");
  const [reference, setReference] = useState("");
  const [confirm, setConfirm] = useState(false);
  const invoice = invoices.find((item) => item.id === invoiceId);
  const openInvoices = invoices.filter(
    (item) => item.invoiceType === "Sales invoice" && item.balance > 0,
  );
  const valid = Boolean(
    invoice && Number(amount) > 0 && Number(amount) <= invoice.balance,
  );

  const chooseInvoice = (id: string) => {
    const selectedInvoice = invoices.find((item) => item.id === id);
    setInvoiceId(id);
    setAmount(selectedInvoice ? String(selectedInvoice.balance) : "");
    setMethod(
      selectedInvoice?.issuerBranch.startsWith("Lagos")
        ? "Bank transfer"
        : (selectedInvoice?.paymentMethod ?? "Bank transfer"),
    );
  };

  useEffect(() => {
    if (!open || !initialInvoiceId) return;
    const selectedInvoice = invoices.find(
      (item) =>
        item.id === initialInvoiceId &&
        item.invoiceType === "Sales invoice" &&
        item.balance > 0,
    );
    if (selectedInvoice) chooseInvoice(selectedInvoice.id);
  }, [initialInvoiceId, invoices, open]);

  const close = () => {
    setInvoiceId("");
    setAmount("");
    setMethod("Bank transfer");
    setReference("");
    setConfirm(false);
    onClose();
  };
  const save = async () => {
    const result = await recordPayment({
      invoiceId,
      amount: Number(amount),
      paymentMethod: method,
      reference,
      actor: user?.fullName ?? "Sales staff",
    });
    setConfirm(false);
    notify({
      title: result.ok ? "Payment and receipt saved" : "Payment not saved",
      detail: result.message,
      tone: result.ok ? "success" : "danger",
    });
    if (result.ok) close();
  };

  return (
    <>
      <Drawer
        open={open}
        onClose={close}
        title="Add payment to invoice"
        description="Each payment creates another numbered receipt until the invoice balance reaches zero"
        width="lg"
        footer={
          <>
            <Button onClick={close}>Cancel</Button>
            <Button
              variant="primary"
              disabled={!valid}
              onClick={() => setConfirm(true)}
            >
              <ReceiptText size={15} />
              Review payment
            </Button>
          </>
        }
      >
        <div className="form-section">
          <div className="issue-caution">
            <ShieldCheck size={16} />
            <p>
              <strong>Check first:</strong> match the payment proof before
              saving. The amount cannot exceed the invoice balance.
            </p>
          </div>
          <div className="form-grid mt-4">
            <div className="form-grid-full">
              <label className="field-label" htmlFor="receipt-invoice">
                Open invoice
              </label>
              <AppSelect
                id="receipt-invoice"
                className="field-select"
                value={invoiceId}
                disabled={Boolean(initialInvoiceId)}
                onChange={(event) => chooseInvoice(event.target.value)}
              >
                <option value="">Choose an invoice</option>
                {openInvoices.map((item) => (
                  <option value={item.id} key={item.id}>
                    {item.id} · {item.customer} ·{" "}
                    {money(item.balance, item.currency)}
                  </option>
                ))}
              </AppSelect>
            </div>
            <div>
              <label className="field-label" htmlFor="receipt-amount">
                Amount {invoice ? `· ${invoice.currency}` : ""}
              </label>
              <input
                id="receipt-amount"
                className="field-input"
                type="number"
                min="0.01"
                max={invoice?.balance}
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
              />
            </div>
            <div>
              <label className="field-label" htmlFor="receipt-method">
                Payment method
              </label>
              <AppSelect
                id="receipt-method"
                className="field-select"
                value={method}
                onChange={(event) =>
                  setMethod(event.target.value as PaymentMethod)
                }
              >
                {allowedMethods(invoice?.issuerBranch).map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </AppSelect>
            </div>
            <div className="form-grid-full">
              <label className="field-label" htmlFor="receipt-reference">
                Payment reference
              </label>
              <input
                id="receipt-reference"
                className="field-input"
                value={reference}
                onChange={(event) => setReference(event.target.value)}
                placeholder="Leave blank for a secure system reference"
              />
            </div>
          </div>
          {invoice && (
            <div className="finance-check-summary mt-3">
              <span>
                Client<strong>{invoice.customer}</strong>
              </span>
              <span>
                Current balance
                <strong>{money(invoice.balance, invoice.currency)}</strong>
              </span>
              <span>
                Remaining after receipt
                <strong>
                  {money(
                    Math.max(0, invoice.balance - Number(amount || 0)),
                    invoice.currency,
                  )}
                </strong>
              </span>
            </div>
          )}
        </div>
      </Drawer>
      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        onConfirm={save}
        title="Record this payment?"
        description="This adds the payment to the selected invoice and creates its next numbered receipt."
        impact={`${invoiceId} · ${amount || 0} ${invoice?.currency ?? ""} · ${method} · ${reference || "secure system reference"}`}
        phrase="RECEIVE"
        confirmLabel="Record payment"
      />
    </>
  );
}

function CorrectionDrawer({
  receipt,
  onClose,
}: {
  receipt: Receipt | null;
  onClose: () => void;
}) {
  const { correctReceipt, invoices } = useOperations();
  const { user } = useAuth();
  const { notify } = useApp();
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<PaymentMethod>("Bank transfer");
  const [reference, setReference] = useState("");
  const [description, setDescription] = useState("");
  const [reason, setReason] = useState("");
  const [confirm, setConfirm] = useState(false);
  const open = Boolean(receipt);
  const linkedInvoice = invoices.find((item) => item.id === receipt?.invoiceId);
  const maximumAmount =
    linkedInvoice && receipt
      ? linkedInvoice.balance + receipt.amount
      : (receipt?.amount ?? 0);
  useEffect(() => {
    if (receipt) {
      setAmount(String(receipt.amount));
      setMethod(receipt.paymentMethod);
      setReference(
        receipt.paymentReference === "System generated"
          ? ""
          : receipt.paymentReference,
      );
      setDescription(receipt.description ?? "");
      setReason("");
    }
  }, [receipt]);
  const close = () => {
    setConfirm(false);
    onClose();
  };
  const missing = [
    !Number.isFinite(Number(amount)) || Number(amount) <= 0
      ? "A valid amount"
      : Number(amount) > maximumAmount
        ? "An amount no greater than the invoice balance after reversing this receipt"
        : "",
    reason.trim().length < 8 ? "A clear reason of at least 8 characters" : "",
  ].filter(Boolean);
  const valid = Boolean(receipt && missing.length === 0);
  const save = async () => {
    if (!receipt) return;
    const result = await correctReceipt(receipt.receiptNumber, {
      amount: Number(amount),
      paymentMethod: method,
      reference,
      description,
      reason,
      actor: user?.fullName ?? "Finance staff",
    });
    setConfirm(false);
    notify({
      title: result.ok ? "Replacement receipt created" : "Correction not saved",
      detail: result.message,
      tone: result.ok ? "success" : "danger",
    });
    if (result.ok) close();
  };
  return (
    <>
      <Drawer
        open={open}
        onClose={close}
        title={`Edit ${receipt?.receiptNumber ?? "receipt"}`}
        description="Update the amount, method, reference or description with a protected change record"
        width="lg"
        footer={
          <>
            <Button onClick={close}>Cancel</Button>
            <Button
              variant="primary"
              disabled={!valid}
              onClick={() => setConfirm(true)}
            >
              <Pencil size={15} />
              Review changes
            </Button>
          </>
        }
      >
        <div className="form-section">
          <div className="issue-caution">
            <ShieldCheck size={16} />
            <p>
              <strong>Protected receipt edit:</strong> the original stays in
              history and a corrected numbered receipt is created so the payment
              trail remains complete.
            </p>
          </div>
          <div className="form-grid mt-4">
            <div>
              <label className="field-label" htmlFor="correct-amount">
                Amount · {receipt?.currency}
              </label>
              <input
                id="correct-amount"
                className="field-input"
                type="number"
                min=".01"
                max={maximumAmount}
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
              />
              <small className="field-help">
                Maximum available:{" "}
                {money(maximumAmount, receipt?.currency ?? "GBP")}
              </small>
            </div>
            <div>
              <label className="field-label" htmlFor="correct-method">
                Payment method
              </label>
              <AppSelect
                id="correct-method"
                className="field-select"
                value={method}
                onChange={(event) =>
                  setMethod(event.target.value as PaymentMethod)
                }
              >
                {methods.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </AppSelect>
            </div>
            <div className="form-grid-full">
              <label className="field-label" htmlFor="correct-reference">
                Payment reference
              </label>
              <input
                id="correct-reference"
                className="field-input"
                value={reference}
                onChange={(event) => setReference(event.target.value)}
                placeholder="Leave blank for a new system reference"
              />
            </div>
            <div className="form-grid-full">
              <label className="field-label" htmlFor="correct-description">
                Receipt description
              </label>
              <textarea
                id="correct-description"
                className="field-textarea"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Use the shipment or payment description shown to the customer"
              />
            </div>
            <div className="form-grid-full">
              <label className="field-label" htmlFor="correct-reason">
                Reason for this edit
              </label>
              <textarea
                id="correct-reason"
                className="field-textarea"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                placeholder="At least 8 characters explaining what changed"
              />
            </div>
          </div>
          {missing.length > 0 && (
            <div className="shipment-validation-panel mt-4" role="status">
              <CircleAlert size={18} />
              <div>
                <strong>Complete these before saving</strong>
                <ul>
                  {missing.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>
      </Drawer>
      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        onConfirm={save}
        title="Save these receipt changes?"
        description="The existing payment and receipt will be safely replaced. The old version remains in the audit history."
        impact={`${receipt?.receiptNumber} · ${receipt?.currency} ${amount || receipt?.amount || 0} · ${reason}`}
        phrase="UPDATE"
        confirmLabel="Save receipt"
      />
    </>
  );
}

function VoidReceiptDrawer({
  receipt,
  onClose,
}: {
  receipt: Receipt | null;
  onClose: () => void;
}) {
  const { voidReceipt } = useOperations();
  const { user } = useAuth();
  const { notify } = useApp();
  const [reason, setReason] = useState("");
  const [confirm, setConfirm] = useState(false);
  useEffect(() => {
    setReason("");
    setConfirm(false);
  }, [receipt?.receiptNumber]);
  const valid = reason.trim().length >= 8;
  const save = async () => {
    if (!receipt) return;
    const result = await voidReceipt(
      receipt.receiptNumber,
      reason.trim(),
      user?.fullName ?? "Finance staff",
    );
    setConfirm(false);
    notify({
      title: result.ok ? "Receipt voided" : "Receipt was not voided",
      detail: result.message,
      tone: result.ok ? "success" : "danger",
    });
    if (result.ok) onClose();
  };
  return (
    <>
      <Drawer
        open={Boolean(receipt)}
        onClose={onClose}
        title={`Void ${receipt?.receiptNumber ?? "receipt"}`}
        description="Use this instead of deleting a financial record"
        width="lg"
        footer={
          <>
            <Button onClick={onClose}>Go back</Button>
            <Button
              variant="danger"
              disabled={!valid}
              onClick={() => setConfirm(true)}
            >
              <Trash2 size={15} />
              Review void
            </Button>
          </>
        }
      >
        <div className="form-section">
          <div className="issue-caution">
            <ShieldCheck size={16} />
            <p>
              <strong>Protected history:</strong> the receipt remains visible
              and the payment is reversed so the invoice balance is correct.
            </p>
          </div>
          <label className="field-label mt-4" htmlFor="void-receipt-reason">
            Reason for voiding <span className="field-required">*</span>
          </label>
          <textarea
            id="void-receipt-reason"
            className="field-textarea"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder="At least 8 characters explaining why this receipt must be voided"
          />
          {!valid && reason.length > 0 && (
            <small className="field-help field-error">
              Add a clear reason of at least 8 characters.
            </small>
          )}
        </div>
      </Drawer>
      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        onConfirm={save}
        title="Void this receipt?"
        description="The receipt will not be deleted. A reversing entry will restore the invoice balance."
        impact={`${receipt?.receiptNumber ?? ""} · ${reason}`}
        phrase="VOID"
        confirmLabel="Void receipt"
      />
    </>
  );
}

export default function SalesReceiptsPage() {
  const { receipts, invoices, customers, customerShipments } = useOperations();
  const { hasPermission } = useAuth();
  const { notify } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const [query, setQuery] = useState("");
  const [method, setMethod] = useState("All");
  const [status, setStatus] = useState("All");
  const [freightMode, setFreightMode] = useState<FreightModeFilter>("All");
  const [selected, setSelected] = useState<Receipt | null>(null);
  const [correcting, setCorrecting] = useState<Receipt | null>(null);
  const [voiding, setVoiding] = useState<Receipt | null>(null);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [downloadingReceipt, setDownloadingReceipt] = useState<string | null>(null);
  const requestedReceiptNumber = searchParams.get("receipt");
  const requestedInvoiceId = searchParams.get("invoice");
  const shouldEditReceipt = searchParams.get("edit") === "1";
  const shouldAddPayment = searchParams.get("action") === "payment";
  const invoiceFreightModes = useMemo(
    () => buildInvoiceFreightModeIndex(customerShipments),
    [customerShipments],
  );
  const downloadPdf = async (receipt: Receipt) => {
    if (downloadingReceipt) return;
    setDownloadingReceipt(receipt.receiptNumber);
    try {
      await downloadReceiptPdf(receipt);
      notify({
        title: `${receipt.receiptNumber} downloaded`,
        detail: "The receipt PDF matches the document preview.",
        tone: "success",
        presentation: "toast",
      });
    } catch (error) {
      notify({
        title: "Receipt PDF could not be downloaded",
        detail: userFacingError(error),
        tone: "danger",
      });
    } finally {
      setDownloadingReceipt(null);
    }
  };
  const closeLinkedView = () => {
    setSelected(null);
    setCorrecting(null);
    setPaymentOpen(false);
    setSearchParams({});
  };
  useEffect(() => {
    if (!requestedReceiptNumber) return;
    const receipt = receipts.find(
      (item) => item.receiptNumber === requestedReceiptNumber,
    );
    if (!receipt) return;
    if (
      shouldEditReceipt &&
      hasPermission("sales:manage") &&
      receipt.status === "Issued"
    ) {
      setCorrecting(receipt);
      setSelected(null);
      return;
    }
    setSelected(receipt);
  }, [hasPermission, receipts, requestedReceiptNumber, shouldEditReceipt]);
  useEffect(() => {
    if (
      !shouldAddPayment ||
      !requestedInvoiceId ||
      !hasPermission("sales:manage")
    )
      return;
    const invoice = invoices.find((item) => item.id === requestedInvoiceId);
    if (invoice?.invoiceType === "Sales invoice" && invoice.balance > 0)
      setPaymentOpen(true);
  }, [hasPermission, invoices, requestedInvoiceId, shouldAddPayment]);
  const visible = useMemo(
    () =>
      newestSalesFirst(receipts.filter(
        (item) =>
          `${item.receiptNumber} ${item.invoiceId} ${item.customerName} ${item.customerPhone ?? ""} ${item.paymentReference}`
            .toLowerCase()
            .includes(query.toLowerCase()) &&
          (method === "All" || item.paymentMethod === method) &&
          (status === "All" || item.status === status) &&
          matchesFreightMode(invoiceFreightModes.get(item.invoiceId), freightMode),
      ), (item) => item.createdAt),
    [freightMode, invoiceFreightModes, method, query, receipts, status],
  );
  const rows = visible.map((item) => ({
    Receipt: item.receiptNumber,
    Invoice: item.invoiceId,
    Client: item.customerName,
    Transport: invoiceFreightModes.get(item.invoiceId) ?? "",
    Phone: item.customerPhone ?? "",
    Amount: item.amount,
    Currency: item.currency,
    Method: item.paymentMethod,
    Reference: item.paymentReference,
    Branch: item.branch,
    Status: item.status,
    Issued: item.issuedAt,
    IssuedBy: item.issuedBy,
  }));
  const pages = usePagination(
    visible,
    10,
    `${query}-${method}-${status}-${freightMode}`,
  );
  return (
    <>
      <PageHeader
        eyebrow="Sales · Receipts"
        title="Every client payment has a numbered receipt"
        description="Record payments and print clean receipts from paid invoices."
        actions={
          <>
            <ExportMenu filename="sales-receipts" rows={rows} />
            {hasPermission("sales:manage") && (
              <Button variant="primary" onClick={() => setPaymentOpen(true)}>
                <ArrowDownToLine size={15} />
                Receive payment
              </Button>
            )}
          </>
        }
      />
      <WorkspaceSpotlight
        icon={<ReceiptText size={27} />}
        eyebrow="Receipt desk"
        title="Payment in, receipt out."
        description="Keep each payment linked to its invoice, branch, method and reference."
        badges={["Printable receipt", "Invoice linked"]}
        guidance={[
          "Check proof first.",
          "Cash references are system-generated.",
          "Voided receipts stay in history.",
        ]}
        tone="amber"
      />
      <div className="mini-stat-grid sales-stat-grid">
        {[
          {
            label: "Issued receipts",
            value: String(
              receipts.filter((item) => item.status === "Issued").length,
            ),
            meta: "Available to print",
            icon: ReceiptText,
            tone: "green",
          },
          {
            label: "Open invoices",
            value: String(
              invoices.filter(
                (item) =>
                  item.invoiceType === "Sales invoice" && item.balance > 0,
              ).length,
            ),
            meta: "Can receive payment",
            icon: ArrowDownToLine,
            tone: "blue",
          },
          {
            label: "Voided receipts",
            value: String(
              receipts.filter((item) => item.status === "Voided").length,
            ),
            meta: "Still visible in history",
            icon: ShieldCheck,
            tone: "red",
          },
          {
            label: "Payment methods",
            value: String(
              new Set(receipts.map((item) => item.paymentMethod)).size,
            ),
            meta: "Bank, card or cash used",
            icon: CheckCircle2,
            tone: "slate",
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
        searchPlaceholder="Search receipt, invoice, client or payment reference…"
        selects={[
          {
            label: "Transport",
            value: freightMode,
            onChange: (value) => setFreightMode(value as FreightModeFilter),
            options: freightModeFilterOptions,
          },
          {
            label: "Method",
            value: method,
            onChange: setMethod,
            options: ["All", ...methods],
          },
          {
            label: "Status",
            value: status,
            onChange: setStatus,
            options: ["All", "Issued", "Voided"],
          },
        ]}
        onClear={() => {
          setQuery("");
          setMethod("All");
          setStatus("All");
          setFreightMode("All");
        }}
      />
      {visible.length ? (
        <Card className="data-card sales-table-card">
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Receipt</th>
                  <th>Customer</th>
                  <th>Invoice</th>
                  <th>Amount</th>
                  <th>Payment</th>
                  <th>Branch</th>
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
                      key={item.receiptNumber}
                      onClick={() => setSelected(item)}
                    >
                      <td>
                        <span className="table-id sales-full-value">
                          {item.receiptNumber}
                        </span>
                        <small className="block text-slate-400">
                          {item.issuedAt}
                        </small>
                      </td>
                      <td>
                        <strong className="block text-slate-700 sales-full-value">
                          {item.customerName}
                        </strong>
                        {(item.customerPhone || customer?.phone) && (
                          <small className="block text-slate-400 sales-full-value">
                            {item.customerPhone || customer?.phone}
                          </small>
                        )}
                        {customer?.email && (
                          <small className="block text-slate-400 sales-full-value">
                            {customer.email}
                          </small>
                        )}
                      </td>
                      <td>
                        <span className="table-id sales-full-value">
                          {item.invoiceId}
                        </span>
                      </td>
                      <td className="table-amount">
                        {money(item.amount, item.currency)}
                      </td>
                      <td className="sales-full-value">
                        {item.paymentMethod}
                        <small className="block text-slate-400 sales-full-value">
                          {item.paymentReference}
                        </small>
                      </td>
                      <td>{item.branch}</td>
                      <td>
                        <StatusPill
                          tone={item.status === "Issued" ? "green" : "red"}
                        >
                          {item.status}
                        </StatusPill>
                      </td>
                      <td>
                        <RecordActionsMenu
                          label="Select action"
                          actions={[
                            {
                              label: "View receipt",
                              icon: Eye,
                              onSelect: () => setSelected(item),
                            },
                            {
                              label: "Edit receipt",
                              icon: Pencil,
                              disabled:
                                !hasPermission("sales:manage") ||
                                item.status !== "Issued",
                              onSelect: () => setCorrecting(item),
                            },
                            {
                              label: "Download PDF",
                              icon: Download,
                              disabled: downloadingReceipt !== null,
                              onSelect: () => downloadPdf(item),
                            },
                            {
                              label: "Void receipt",
                              icon: Trash2,
                              tone: "danger",
                              disabled:
                                !hasPermission("sales:manage") ||
                                item.status !== "Issued",
                              onSelect: () => setVoiding(item),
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
            noun="receipts"
          />
        </Card>
      ) : (
        <Card className="sales-table-card">
          <EmptyState
            icon={<ReceiptText size={20} />}
            title="No receipts match"
            description="Change the filters or receive an invoice payment."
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
          noun="receipts"
        />
      )}
      <Drawer
        open={Boolean(selected)}
        onClose={
          requestedReceiptNumber ? closeLinkedView : () => setSelected(null)
        }
        title={selected?.receiptNumber ?? "Receipt"}
        description="Client receipt · protected payment record"
        width="lg"
        footer={
          <>
            <Button
              onClick={
                requestedReceiptNumber
                  ? closeLinkedView
                  : () => setSelected(null)
              }
            >
              Close
            </Button>
            {selected?.status === "Issued" && hasPermission("sales:manage") && (
              <Button
                onClick={() => {
                  setCorrecting(selected);
                  setSelected(null);
                }}
              >
                <Pencil size={15} />
                Edit receipt
              </Button>
            )}
            <PdfDownloadButton
              loading={downloadingReceipt === selected?.receiptNumber}
              disabled={downloadingReceipt !== null}
              onClick={() => selected && downloadPdf(selected)}
            />
          </>
        }
      >
        {selected && <ReceiptPrint receipt={selected} />}
      </Drawer>
      <CorrectionDrawer
        receipt={correcting}
        onClose={
          requestedReceiptNumber ? closeLinkedView : () => setCorrecting(null)
        }
      />
      <VoidReceiptDrawer receipt={voiding} onClose={() => setVoiding(null)} />
      <PaymentDrawer
        open={paymentOpen}
        initialInvoiceId={requestedInvoiceId ?? undefined}
        onClose={
          shouldAddPayment ? closeLinkedView : () => setPaymentOpen(false)
        }
      />
    </>
  );
}
