import { AppSelect } from '../components/AppSelect'
import {
  BadgePoundSterling,
  BanknoteArrowDown,
  BanknoteArrowUp,
  CheckCircle2,
  CircleDollarSign,
  Edit3,
  FilePlus2,
  Filter,
  MoreHorizontal,
  ReceiptPoundSterling,
  RefreshCw,
  ShieldAlert,
  Ship,
  WalletCards,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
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
  SectionHeader,
  StatusPill,
} from "../components/ui";
import { useApp } from "../context/AppContext";
import { useAuth } from "../context/AuthContext";
import { useBusinessOperations } from "../context/BusinessOperationsContext";
import { useExchangeRates } from "../context/ExchangeRateContext";
import { useOperations } from "../context/OperationsContext";
import { usePagination } from "../hooks/usePagination";
import { money } from "../lib/format";
import type { Invoice, InvoicePaymentStatus, InvoiceType } from "../types";

const paymentOptions: InvoicePaymentStatus[] = [
  "Unpaid",
  "Part paid",
  "Paid",
  "Overdue",
  "Credit available",
  "Credit part used",
  "Credit used",
];

function transactionDate(value: string) {
  const date = new Date(value.split("·")[0].trim());
  return Number.isNaN(date.getTime()) ? null : date;
}

function paymentTone(status: InvoicePaymentStatus) {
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

function paymentBalanceIsValid(
  status: InvoicePaymentStatus,
  amount: number,
  balance: number,
) {
  if (
    !Number.isFinite(amount) ||
    amount <= 0 ||
    !Number.isFinite(balance) ||
    balance < 0 ||
    balance > amount
  )
    return false;
  if (status === "Paid" || status === "Credit used") return balance === 0;
  if (status === "Part paid" || status === "Credit part used")
    return balance > 0 && balance < amount;
  return balance > 0;
}

function InvoiceDrawer({
  invoice,
  onClose,
}: {
  invoice: Invoice | null;
  onClose: () => void;
}) {
  const { updateInvoice, manifests } = useOperations();
  const { user } = useAuth();
  const { notify } = useApp();
  const [editing, setEditing] = useState(false);
  const [invoiceType, setInvoiceType] = useState<InvoiceType>("Sales invoice");
  const [paymentStatus, setPaymentStatus] =
    useState<InvoicePaymentStatus>("Unpaid");
  const [amount, setAmount] = useState("");
  const [balance, setBalance] = useState("");
  const [due, setDue] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  useEffect(() => {
    if (invoice) {
      setInvoiceType(invoice.invoiceType);
      setPaymentStatus(invoice.paymentStatus);
      setAmount(String(invoice.amount));
      setBalance(String(invoice.balance));
      setDue(invoice.due);
      setEditing(false);
    }
  }, [invoice]);
  useEffect(() => {
    if (
      invoiceType === "Credit note" &&
      !["Credit available", "Credit part used", "Credit used"].includes(
        paymentStatus,
      )
    )
      setPaymentStatus("Credit available");
    if (
      invoiceType === "Sales invoice" &&
      ["Credit available", "Credit part used", "Credit used"].includes(
        paymentStatus,
      )
    )
      setPaymentStatus("Unpaid");
  }, [invoiceType, paymentStatus]);
  if (!invoice) return null;
  const manifest = manifests.find((item) =>
    item.lineItems.some((line) => line.invoiceNumber === invoice.id),
  );
  const paymentBalanceValid =
    paymentBalanceIsValid(paymentStatus, Number(amount), Number(balance)) &&
    (!invoice.lineItems?.length || Number(amount) === invoice.amount);
  const save = async () => {
    const nextStatus: Invoice["status"] =
      paymentStatus === "Paid"
        ? "Paid"
        : paymentStatus === "Part paid"
          ? "Partially paid"
          : paymentStatus === "Overdue"
            ? "Overdue"
            : invoice.status === "Draft"
              ? "Draft"
              : "Issued";
    const ok = await updateInvoice(
      invoice.id,
      {
        invoiceType,
        paymentStatus,
        amount: Number(amount),
        balance: Number(balance),
        due,
        status: nextStatus,
        paymentMethod: invoice.paymentMethod,
        paymentReference: invoice.paymentReference,
      },
      user?.fullName ?? "Finance staff",
    );
    setConfirmOpen(false);
    notify(
      ok
        ? {
            title: "Invoice updated",
            detail: `${invoice.id} kept its original number and a change-history entry was added.`,
          }
        : {
            title: "Invoice was not changed",
            detail:
              "Item totals and payments already received cannot be changed here. Use Transactions to record a payment or correction.",
            tone: "danger",
          },
    );
    if (ok) setEditing(false);
  };
  return (
    <>
      <Drawer
        open
        onClose={onClose}
        title={invoice.id}
        description={`${invoice.customer} · ${invoice.invoiceType}`}
        width="lg"
        footer={
          editing ? (
            <>
              <Button onClick={() => setEditing(false)}>Cancel edit</Button>
              <Button
                variant="primary"
                disabled={!paymentBalanceValid}
                onClick={() => setConfirmOpen(true)}
              >
                <CheckCircle2 size={15} />
                Review changes
              </Button>
            </>
          ) : (
            <>
              <Button onClick={onClose}>Close</Button>
              <Button variant="primary" onClick={() => setEditing(true)}>
                <Edit3 size={15} />
                Edit invoice
              </Button>
            </>
          )
        }
      >
        {!editing ? (
          <>
            <div className="profile-summary">
              <div className="mx-auto grid size-12 place-items-center rounded-xl bg-emerald-50 text-emerald-700">
                <ReceiptPoundSterling size={21} />
              </div>
              <h3>{money(invoice.amount, invoice.currency)}</h3>
              <p>
                {invoice.customer} · {invoice.issuerBranch} issuer
              </p>
              <div className="mt-3 flex justify-center gap-2">
                <StatusPill tone="blue">{invoice.invoiceType}</StatusPill>
                <StatusPill tone={paymentTone(invoice.paymentStatus)}>
                  {invoice.paymentStatus}
                </StatusPill>
              </div>
            </div>
            <div className="profile-grid">
              <div className="profile-stat">
                <span>
                  {invoice.invoiceType === "Credit note"
                    ? "Credit used"
                    : "Amount paid"}
                </span>
                <strong>
                  {money(invoice.amount - invoice.balance, invoice.currency)}
                </strong>
              </div>
              <div className="profile-stat">
                <span>
                  {invoice.invoiceType === "Credit note"
                    ? "Credit available"
                    : "Balance due"}
                </span>
                <strong>{money(invoice.balance, invoice.currency)}</strong>
              </div>
            </div>
            <div className="detail-list">
              <div className="detail-row">
                <span>Client name</span>
                <strong>{invoice.customer}</strong>
              </div>
              <div className="detail-row">
                <span>Invoice number</span>
                <strong>{invoice.id}</strong>
              </div>
              {invoice.invoiceType === "Sales invoice" && (
                <div className="detail-row">
                  <span>Payment method</span>
                  <strong>
                    {invoice.paymentMethod}
                    {invoice.paymentReference
                      ? ` · ${invoice.paymentReference}`
                      : ""}
                  </strong>
                </div>
              )}
              {(invoice.creditApplied ?? 0) > 0 && (
                <div className="detail-row">
                  <span>Customer credit used</span>
                  <strong>
                    {money(invoice.creditApplied ?? 0, invoice.currency)} ·{" "}
                    {invoice.creditNoteIds?.join(", ")}
                  </strong>
                </div>
              )}
              <div className="detail-row">
                <span>Issued by / currency</span>
                <strong>
                  {invoice.issuerBranch} · {invoice.currency}
                </strong>
              </div>
              <div className="detail-row">
                <span>Issued date / due date</span>
                <strong>
                  {invoice.issued} / {invoice.due}
                </strong>
              </div>
              <div className="detail-row">
                <span>Last updated</span>
                <strong>{invoice.updatedAt}</strong>
              </div>
            </div>
            {invoice.invoiceType === "Sales invoice" ? (
              <div className="form-section">
                <SectionHeader
                  title="Shipment manifest"
                  description="See which manifest carries this shipment"
                />
                <Link
                  className="invoice-allocation-link"
                  to={
                    manifest
                      ? `/operations/manifests/${manifest.id}`
                      : "/operations/manifests"
                  }
                >
                  <div
                    className={`exception-icon ${manifest ? "tone-green" : "tone-amber"}`}
                  >
                    <Ship size={15} />
                  </div>
                  <div>
                    <strong>
                      {manifest
                        ? `${manifest.mode} · ${manifest.manifestNumber}`
                        : "Not attached yet"}
                    </strong>
                    <span>
                      {manifest
                        ? "Open the manifest to check or update the shipment details"
                        : "Add this shipment to an Air or Sea manifest"}
                    </span>
                  </div>
                </Link>
              </div>
            ) : (
              <div className="issue-caution">
                <ReceiptPoundSterling size={15} />
                <p>
                  <strong>Customer credit:</strong> this amount can reduce the
                  customer&apos;s next shipment cost in the same branch and
                  currency. It is not a cash refund.
                </p>
              </div>
            )}
            {invoice.legacySource && (
              <div className="issue-caution">
                <FilePlus2 size={15} />
                <p>
                  <strong>Imported from old records:</strong>{" "}
                  {invoice.legacySource}. Any edit is saved in the activity log;
                  the original workbook is not changed.
                </p>
              </div>
            )}
          </>
        ) : (
          <div className="form-section">
            <div className="issue-caution">
              <ShieldAlert size={16} />
              <p>
                <strong>Check before saving.</strong> The invoice number,
                customer, branch, currency and payments already received cannot
                be changed here. Use Transactions to record a payment or correction.
              </p>
            </div>
            <div className="form-grid mt-4">
              <div>
                <label className="field-label" htmlFor="edit-invoice-name">
                  Client name
                </label>
                <input
                  id="edit-invoice-name"
                  className="field-input"
                  value={invoice.customer}
                  readOnly
                />
              </div>
              <div>
                <label className="field-label" htmlFor="edit-invoice-number">
                  Invoice number
                </label>
                <input
                  id="edit-invoice-number"
                  className="field-input"
                  value={invoice.id}
                  readOnly
                />
              </div>
              <div>
                <label className="field-label" htmlFor="edit-invoice-type">
                  Invoice type
                </label>
                <AppSelect
                  id="edit-invoice-type"
                  className="field-select"
                  value={invoiceType}
                  disabled={Boolean(manifest)}
                  onChange={(event) =>
                    setInvoiceType(event.target.value as InvoiceType)
                  }
                >
                  <option>Sales invoice</option>
                  <option>Credit note</option>
                </AppSelect>
                {manifest && (
                  <small className="mt-1 block text-[8.5px] text-amber-700">
                    This invoice is protected because it is attached to a
                    shipment manifest.
                  </small>
                )}
              </div>
              <div>
                <label className="field-label" htmlFor="edit-payment-status">
                  Payment status (updated by transactions)
                </label>
                <AppSelect
                  id="edit-payment-status"
                  className="field-select"
                  value={paymentStatus}
                  disabled
                >
                  {paymentOptions.map((item) => (
                    <option key={item}>{item}</option>
                  ))}
                </AppSelect>
              </div>
              <div>
                <label className="field-label" htmlFor="edit-invoice-amount">
                  Invoice amount · {invoice.currency}
                </label>
                <input
                  id="edit-invoice-amount"
                  className="field-input"
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={amount}
                  disabled={invoice.balance !== invoice.amount}
                  onChange={(event) => {
                    setAmount(event.target.value);
                    if (["Unpaid", "Credit available"].includes(paymentStatus))
                      setBalance(event.target.value);
                  }}
                />
              </div>
              <div>
                <label className="field-label" htmlFor="edit-invoice-balance">
                  {invoiceType === "Credit note"
                    ? "Credit left"
                    : "Amount still due"}{" "}
                  (updated by transactions)
                </label>
                <input
                  id="edit-invoice-balance"
                  className="field-input"
                  type="number"
                  value={balance}
                  readOnly
                />
              </div>
              <div>
                <label className="field-label" htmlFor="edit-invoice-due">
                  Due date
                </label>
                <input
                  id="edit-invoice-due"
                  className="field-input"
                  value={due}
                  onChange={(event) => setDue(event.target.value)}
                  placeholder="e.g. 27 Jul 2026"
                />
              </div>
              <div>
                <label className="field-label" htmlFor="edit-invoice-currency">
                  Branch currency
                </label>
                <input
                  id="edit-invoice-currency"
                  className="field-input"
                  value={`${invoice.currency} · ${invoice.issuerBranch}`}
                  readOnly
                />
              </div>
            </div>
          </div>
        )}
      </Drawer>
      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={save}
        title="Update this invoice?"
        description={`${invoice.id} will keep its customer, number, branch and currency.`}
        impact={`Type: ${invoiceType}. Invoice amount: ${amount} ${invoice.currency}. Payment status: ${paymentStatus}. Amount still due: ${balance} ${invoice.currency}.`}
        phrase="UPDATE"
        confirmLabel="Save invoice changes"
      />
    </>
  );
}

export default function FinancePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { branch, currency } = useApp();
  const { customers, invoices, manifests, transactions } = useOperations();
  const { purchaseOrders } = useBusinessOperations();
  const { snapshot, refreshing, refresh, convert } = useExchangeRates();
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("All");
  const [paymentFilter, setPaymentFilter] = useState("All");
  const [currencyFilter, setCurrencyFilter] = useState("All");
  const [shipmentFilter, setShipmentFilter] = useState("All");
  const branchInvoices = invoices.filter(
    (item) =>
      branch === "all" ||
      item.issuerBranch
        .toLowerCase()
        .startsWith(branch === "guangzhou" ? "guangzhou" : branch),
  );
  const visibleInvoices = branchInvoices.filter(
    (item) =>
      `${item.id} ${item.customer} ${item.customerId} ${item.invoiceType}`
        .toLowerCase()
        .includes(query.toLowerCase()) &&
      (typeFilter === "All" || item.invoiceType === typeFilter) &&
      (paymentFilter === "All" || item.paymentStatus === paymentFilter) &&
      (currencyFilter === "All" || item.currency === currencyFilter) &&
      (shipmentFilter === "All" ||
        (shipmentFilter === "Attached") ===
          manifests.some((manifest) =>
            manifest.lineItems.some((line) => line.invoiceNumber === item.id),
          )),
  );
  const pages = usePagination(
    visibleInvoices,
    10,
    `${query}-${typeFilter}-${paymentFilter}-${currencyFilter}-${shipmentFilter}-${branch}`,
  );
  const selected =
    invoices.find((item) => item.id === searchParams.get("invoice")) ?? null;
  const exportRows = visibleInvoices.map((item) => ({
    Invoice: item.id,
    Client: item.customer,
    Type: item.invoiceType,
    Issuer: item.issuerBranch,
    Currency: item.currency,
    Amount: item.amount,
    Balance: item.balance,
    CreditApplied: item.creditApplied ?? 0,
    CreditNotes: item.creditNoteIds?.join("; ") ?? "",
    Payment: item.paymentStatus,
    Shipment:
      manifests.find((manifest) =>
        manifest.lineItems.some((line) => line.invoiceNumber === item.id),
      )?.manifestNumber || "Pending",
    Updated: item.updatedAt,
  }));
  const branchTransactions = transactions.filter(
    (item) =>
      (branch === "all" ||
        item.branch
          .toLowerCase()
          .startsWith(branch === "guangzhou" ? "guangzhou" : branch)) &&
      item.status !== "Pending",
  );
  const invoicedRevenue = branchInvoices.reduce(
    (sum, item) =>
      sum +
      convert(
        item.amount * (item.invoiceType === "Credit note" ? -1 : 1),
        item.currency,
        currency,
      ),
    0,
  );
  const localBalance = branchInvoices
    .filter((item) => item.invoiceType === "Sales invoice")
    .reduce(
      (sum, item) => sum + convert(item.balance, item.currency, currency),
      0,
    );
  const paymentsReceived = branchTransactions
    .filter((item) => item.direction === "Credit")
    .reduce(
      (sum, item) => sum + convert(item.amount, item.currency, currency),
      0,
    );
  const companyCosts = branchTransactions
    .filter((item) => item.direction === "Debit")
    .reduce(
      (sum, item) => sum + convert(item.amount, item.currency, currency),
      0,
    );
  const customerCreditAvailable = branchInvoices
    .filter((item) => item.invoiceType === "Credit note")
    .reduce(
      (sum, item) => sum + convert(item.balance, item.currency, currency),
      0,
    );
  const netCash = paymentsReceived - companyCosts;
  const operatingMargin =
    paymentsReceived > 0
      ? ((paymentsReceived - companyCosts) / paymentsReceived) * 100
      : 0;
  const cashFlow = useMemo(() => {
    const today = new Date();
    return Array.from({ length: 6 }, (_, index) => {
      const date = new Date(
        today.getFullYear(),
        today.getMonth() - 5 + index,
        1,
      );
      const items = branchTransactions.filter((item) => {
        const occurred = transactionDate(item.occurredAt);
        return (
          occurred?.getFullYear() === date.getFullYear() &&
          occurred.getMonth() === date.getMonth()
        );
      });
      return {
        month: date.toLocaleString("en", { month: "short" }),
        income: items
          .filter((item) => item.direction === "Credit")
          .reduce(
            (sum, item) => sum + convert(item.amount, item.currency, currency),
            0,
          ),
        expense: items
          .filter((item) => item.direction === "Debit")
          .reduce(
            (sum, item) => sum + convert(item.amount, item.currency, currency),
            0,
          ),
      };
    });
  }, [branchTransactions, convert, currency]);
  const maxCashFlow = Math.max(
    1,
    ...cashFlow.flatMap((item) => [item.income, item.expense]),
  );
  const pendingOrders = purchaseOrders.filter(
    (item) =>
      (branch === "all" ||
        item.branch
          .toLowerCase()
          .startsWith(branch === "guangzhou" ? "guangzhou" : branch)) &&
      item.status === "Pending approval",
  );
  const overdueInvoices = branchInvoices.filter(
    (item) => item.paymentStatus === "Overdue",
  );
  const attentionItems = [
    ...overdueInvoices.map((item) => ({
      id: item.id,
      title: `${item.id} is overdue`,
      detail: item.customer,
      amount: convert(item.balance, item.currency, currency),
    })),
    ...pendingOrders.map((item) => ({
      id: item.id,
      title: `${item.id} needs approval`,
      detail: item.supplierName,
      amount: convert(item.total, item.currency, currency),
    })),
  ].slice(0, 5);
  const clearFilters = () => {
    setQuery("");
    setTypeFilter("All");
    setPaymentFilter("All");
    setCurrencyFilter("All");
    setShipmentFilter("All");
  };
  return (
    <>
      <PageHeader
        eyebrow="Finance · Overview"
        title="Invoices, payments and company costs"
        description="See what customers were billed, what the company received, what it spent and what is still unpaid."
        actions={
          <>
            <ExportMenu
              filename="finance-overview-invoices"
              rows={exportRows}
            />
            <Link
              className="button button-primary button-md"
              to="/finance/transactions"
            >
              <WalletCards size={15} />
              Open transactions
            </Link>
          </>
        }
      />
      <div className="rate-strip">
        <div>
          <CircleDollarSign size={17} />
          <span>
            <strong>View totals in one currency</strong>
            Each branch keeps its own currency. The app converts totals for this
            view without changing the original records.
          </span>
        </div>
        <div className="rate-values">
          {snapshot ? <>
            <span>£1 = ₦{snapshot.rates.NGN.toLocaleString()}</span>
            <span>£1 = ¥{snapshot.rates.CNY.toFixed(2)}</span>
            <StatusPill tone="green">Live rate</StatusPill>
          </> : <StatusPill tone="red">Rates unavailable</StatusPill>}
          <Button size="sm" loading={refreshing} onClick={() => void refresh()}>
            <RefreshCw size={13} />
            Refresh
          </Button>
        </div>
      </div>
      <div className="mini-stat-grid">
        {[
          {
            label: `Total invoiced · ${currency}`,
            value: money(invoicedRevenue, currency, true),
            meta: "Sales invoices minus customer credit notes",
            icon: BanknoteArrowUp,
          },
          {
            label: `Money received · ${currency}`,
            value: money(paymentsReceived, currency, true),
            meta: "Cash, card and bank payments",
            icon: BadgePoundSterling,
          },
          {
            label: `Customers still owe · ${currency}`,
            value: money(localBalance, currency, true),
            meta: `${branchInvoices.filter((item) => item.invoiceType === "Sales invoice" && item.balance > 0).length} invoices still have money due`,
            icon: ReceiptPoundSterling,
          },
          {
            label: `Customer credit left · ${currency}`,
            value: money(customerCreditAvailable, currency, true),
            meta: "Can be used on future shipments",
            icon: WalletCards,
          },
          {
            label: `Company costs · ${currency}`,
            value: money(companyCosts, currency, true),
            meta: "Recorded debits (money spent)",
            icon: BanknoteArrowDown,
          },
        ].map((stat) => {
          const Icon = stat.icon;
          return (
            <Card className="mini-stat" key={stat.label}>
              <div className="mini-stat-head">
                <span>{stat.label}</span>
                <Icon size={15} />
              </div>
              <strong>{stat.value}</strong>
              <small>{stat.meta}</small>
            </Card>
          );
        })}
      </div>
      <div className="workspace-grid mb-3.5">
        <Card>
          <SectionHeader
            title="Money received and spent"
            description={`Credit means money received; debit means money spent · ${currency}`}
          />
          <div className="finance-chart">
            <div className="chart-summary">
              <div className="chart-stat">
                <span>Money left after costs</span>
                <strong>{money(netCash, currency, true)}</strong>
                <small>
                  {paymentsReceived
                    ? `${operatingMargin.toFixed(1)}% after recorded costs`
                    : "No money received yet"}
                </small>
              </div>
              <div className="chart-stat">
                <span>Amount left percentage</span>
                <strong>{operatingMargin.toFixed(1)}%</strong>
                <small>Share of received money left after costs</small>
              </div>
            </div>
            <div className="bar-chart" aria-label="Money received and spent over six months">
              {cashFlow.map((item) => (
                <div
                  className="bar-group"
                  key={item.month}
                  title={`${item.month}: ${money(item.income, currency)} credit, ${money(item.expense, currency)} debit`}
                >
                  <div
                    className="bar income"
                    style={{
                      height: `${Math.max(item.income ? 5 : 0, (item.income / maxCashFlow) * 100)}%`,
                    }}
                  />
                  <div
                    className="bar expense"
                    style={{
                      height: `${Math.max(item.expense ? 5 : 0, (item.expense / maxCashFlow) * 100)}%`,
                    }}
                  />
                </div>
              ))}
            </div>
            <div className="bar-labels">
              {cashFlow.map((item) => (
                <span key={item.month}>{item.month}</span>
              ))}
            </div>
            <div className="finance-chart-legend">
              <span>
                <i className="income" />
                Credit (received)
              </span>
              <span>
                <i className="expense" />
                Debit (spent)
              </span>
            </div>
          </div>
        </Card>
        <aside>
          <Card>
            <SectionHeader
              title="Needs attention"
              description={`${attentionItems.length} current item${attentionItems.length === 1 ? "" : "s"}`}
            />
            <div className="side-list">
              {attentionItems.length ? (
                attentionItems.map((item) => (
                  <div className="side-item" key={item.id}>
                    <div className="exception-icon tone-amber">
                      <WalletCards size={15} />
                    </div>
                    <div className="side-item-copy">
                      <strong>{item.title}</strong>
                      <span>{item.detail}</span>
                    </div>
                    <span className="side-item-value">
                      {money(item.amount, currency, true)}
                    </span>
                  </div>
                ))
              ) : (
                <div className="finance-empty-note">
                  No overdue invoices or purchase approvals need attention.
                </div>
              )}
            </div>
          </Card>
        </aside>
      </div>
      <FilterBar
        searchValue={query}
        onSearchChange={setQuery}
        searchPlaceholder="Search invoice, client or type…"
        selects={[
          { label: 'Invoice type', value: typeFilter, onChange: setTypeFilter, options: ['All', 'Sales invoice', 'Credit note'] },
          { label: 'Payment status', value: paymentFilter, onChange: setPaymentFilter, options: ['All', ...paymentOptions] },
          { label: 'Currency', value: currencyFilter, onChange: setCurrencyFilter, options: ['All', 'GBP', 'NGN', 'CNY'] },
          { label: 'Manifest link', value: shipmentFilter, onChange: setShipmentFilter, options: ['All', 'Attached', 'Pending'] },
        ]}
        onClear={clearFilters}
      />
      {visibleInvoices.length ? <Card className="data-card">
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Invoice</th>
                <th>Client</th>
                <th>Type</th>
                <th>Issued by</th>
                <th>Invoice amount</th>
                <th>Payment status</th>
                <th>Manifest</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {pages.pageItems.map((invoice) => {
                const manifest = manifests.find((item) =>
                  item.lineItems.some(
                    (line) => line.invoiceNumber === invoice.id,
                  ),
                );
                return (
                  <tr
                    key={invoice.id}
                    onClick={() => setSearchParams({ invoice: invoice.id })}
                  >
                    <td>
                      <span className="table-id">{invoice.id}</span>
                      <small className="block text-slate-400">
                        {invoice.issued}
                      </small>
                    </td>
                    <td>
                      <strong className="text-slate-700">
                        {invoice.customer}
                      </strong>
                      <small className="block text-slate-400">
                        {customers.find((customer) => customer.id === invoice.customerId)?.clientNumber || 'Customer profile'}
                      </small>
                    </td>
                    <td>
                      <StatusPill
                        tone={
                          invoice.invoiceType === "Credit note"
                            ? "violet"
                            : "blue"
                        }
                      >
                        {invoice.invoiceType}
                      </StatusPill>
                    </td>
                    <td>
                      {invoice.issuerBranch}
                      <small className="block text-slate-400">
                        {invoice.currency}
                      </small>
                    </td>
                    <td className="table-amount">
                      {money(invoice.amount, invoice.currency)}
                      <small className="block font-normal text-slate-400">
                        {invoice.invoiceType === "Credit note"
                          ? "Credit left"
                          : "Still due"}{" "}
                        {money(invoice.balance, invoice.currency)}
                      </small>
                    </td>
                    <td>
                      <StatusPill tone={paymentTone(invoice.paymentStatus)}>
                        {invoice.paymentStatus}
                      </StatusPill>
                    </td>
                    <td>
                      {manifest ? (
                        <>
                          <strong className="block text-slate-600">
                            {manifest.mode} · {manifest.manifestNumber}
                          </strong>
                          <small className="text-slate-400">
                            {(manifest.mode === "Air" ? manifest.airwayBillNumber : manifest.containerNumber) ||
                              "Transport number not added"}
                          </small>
                        </>
                      ) : invoice.invoiceType === "Credit note" ? (
                        <span className="text-slate-400">
                          Credit note only
                        </span>
                      ) : (
                        <StatusPill tone="red">No manifest</StatusPill>
                      )}
                    </td>
                    <td>
                      <button
                        className="row-action"
                        aria-label={`Open ${invoice.id}`}
                      >
                        <MoreHorizontal size={15} />
                      </button>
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
          total={visibleInvoices.length}
          onPageChange={pages.setPage}
          onPageSizeChange={pages.setPageSize}
          noun="invoices"
        />
      </Card> : <Card className="data-card"><EmptyState icon={<FilePlus2 size={21}/>} eyebrow={invoices.length ? 'No filter results':'Invoice list ready'} title={invoices.length ? 'No invoices match':'No invoices yet'} description={invoices.length ? 'Clear the filters or search with fewer words.':'Invoices created from shipments and converted quotations will appear here automatically.'} action={invoices.length ? <Button onClick={clearFilters}><Filter size={13}/>Clear filters</Button> : undefined}/><Pagination page={pages.page} pageSize={pages.pageSize} total={0} onPageChange={pages.setPage} onPageSizeChange={pages.setPageSize} noun="invoices"/></Card>}
      <InvoiceDrawer invoice={selected} onClose={() => setSearchParams({})} />
    </>
  );
}
