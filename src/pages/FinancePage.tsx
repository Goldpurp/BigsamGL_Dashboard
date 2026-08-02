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
  Search,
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
              "Checked item totals and settled money stay locked. Change payments through the ledger.",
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
                    : "Amount settled"}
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
                <span>Issuer and currency</span>
                <strong>
                  {invoice.issuerBranch} · {invoice.currency}
                </strong>
              </div>
              <div className="detail-row">
                <span>Issued / due</span>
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
                  description="The customer shipment can be attached after invoicing"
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
                        ? "Open the shipment to edit its carrier reference or package"
                        : "Attach this booked shipment to an Air or Sea manifest later"}
                    </span>
                  </div>
                </Link>
              </div>
            ) : (
              <div className="issue-caution">
                <ReceiptPoundSterling size={15} />
                <p>
                  <strong>Customer credit:</strong> the amount left is offered
                  on this customer&apos;s next shipment in the same hub and
                  currency. It is not paid out in cash.
                </p>
              </div>
            )}
            {invoice.legacySource && (
              <div className="issue-caution">
                <FilePlus2 size={15} />
                <p>
                  <strong>Continued from old records:</strong>{" "}
                  {invoice.legacySource}. Editing creates a new change entry; it
                  does not rewrite the source workbook.
                </p>
              </div>
            )}
          </>
        ) : (
          <div className="form-section">
            <div className="issue-caution">
              <ShieldAlert size={16} />
              <p>
                <strong>Double-check before saving.</strong> The invoice number,
                client, issuer, currency and settled money stay locked. Record
                payments or reversals in the Money ledger.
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
                <select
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
                </select>
                {manifest && (
                  <small className="mt-1 block text-[8.5px] text-amber-700">
                    This invoice is protected because it is attached to a
                    shipment manifest.
                  </small>
                )}
              </div>
              <div>
                <label className="field-label" htmlFor="edit-payment-status">
                  Payment or credit state · ledger controlled
                </label>
                <select
                  id="edit-payment-status"
                  className="field-select"
                  value={paymentStatus}
                  disabled
                >
                  {paymentOptions.map((item) => (
                    <option key={item}>{item}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="field-label" htmlFor="edit-invoice-amount">
                  Amount · {invoice.currency}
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
                    ? "Credit available"
                    : "Balance"}{" "}
                  · ledger controlled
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
                  Currency from issuer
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
        description={`${invoice.id} will keep its client, number, issuer and currency.`}
        impact={`Type: ${invoiceType}. Amount: ${amount} ${invoice.currency}. Payment: ${paymentStatus}. Balance: ${balance} ${invoice.currency}.`}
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
        title="A clear view of invoices, all money received and company costs"
        description="Figures update from the same shipment invoices and credit or debit records used across the app."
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
            <strong>One reporting view, original currencies kept</strong>
            Manchester uses GBP, Lagos uses NGN and Guangzhou uses USD. Reports
            keep the source currency.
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
            label: `Invoiced revenue · ${currency}`,
            value: money(invoicedRevenue, currency, true),
            meta: "Sales invoices less credit notes",
            icon: BanknoteArrowUp,
          },
          {
            label: `All money received · ${currency}`,
            value: money(paymentsReceived, currency, true),
            meta: "Cash, card and bank payments only",
            icon: BadgePoundSterling,
          },
          {
            label: `Open client balance · ${currency}`,
            value: money(localBalance, currency, true),
            meta: `${branchInvoices.filter((item) => item.invoiceType === "Sales invoice" && item.balance > 0).length} invoices still have money due`,
            icon: ReceiptPoundSterling,
          },
          {
            label: `Customer credit available · ${currency}`,
            value: money(customerCreditAvailable, currency, true),
            meta: "Kept for customers’ future shipments",
            icon: WalletCards,
          },
          {
            label: `Company costs · ${currency}`,
            value: money(companyCosts, currency, true),
            meta: "Cleared company debits",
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
            title="Cash movement"
            description={`Live credit and debit totals · ${currency}`}
          />
          <div className="finance-chart">
            <div className="chart-summary">
              <div className="chart-stat">
                <span>Net cash movement</span>
                <strong>{money(netCash, currency, true)}</strong>
                <small>
                  {paymentsReceived
                    ? `${operatingMargin.toFixed(1)}% after recorded costs`
                    : "No recorded credits yet"}
                </small>
              </div>
              <div className="chart-stat">
                <span>Recorded margin</span>
                <strong>{operatingMargin.toFixed(1)}%</strong>
                <small>Based on recorded credits and debits</small>
              </div>
            </div>
            <div className="bar-chart" aria-label="Six month cash movement">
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
                Credit
              </span>
              <span>
                <i className="expense" />
                Debit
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
                  No overdue invoices or purchase approvals in this hub view.
                </div>
              )}
            </div>
          </Card>
        </aside>
      </div>
      <div className="invoice-filters">
        <div className="search-field">
          <Search size={15} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Invoice, client or type…"
          />
        </div>
        <select
          className="field-select"
          value={typeFilter}
          onChange={(event) => setTypeFilter(event.target.value)}
        >
          <option>All</option>
          <option>Sales invoice</option>
          <option>Credit note</option>
        </select>
        <select
          className="field-select"
          value={paymentFilter}
          onChange={(event) => setPaymentFilter(event.target.value)}
        >
          <option>All</option>
          {paymentOptions.map((item) => (
            <option key={item}>{item}</option>
          ))}
        </select>
        <select
          className="field-select"
          value={currencyFilter}
          onChange={(event) => setCurrencyFilter(event.target.value)}
        >
          <option>All</option>
          <option>GBP</option>
          <option>NGN</option>
          <option>CNY</option>
        </select>
        <select
          className="field-select"
          value={shipmentFilter}
          onChange={(event) => setShipmentFilter(event.target.value)}
        >
          <option>All</option>
          <option>Attached</option>
          <option>Pending</option>
        </select>
        <Button size="sm" onClick={clearFilters}>
          <Filter size={13} />
          Clear
        </Button>
      </div>
      {visibleInvoices.length ? <Card className="data-card">
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Invoice</th>
                <th>Client</th>
                <th>Type</th>
                <th>Issuer</th>
                <th>Amount</th>
                <th>Payment</th>
                <th>Shipment manifest</th>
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
                          ? "Available"
                          : "Balance"}{" "}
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
                              "Transport reference not supplied"}
                          </small>
                        </>
                      ) : invoice.invoiceType === "Credit note" ? (
                        <span className="text-slate-400">
                          Not a shipment invoice
                        </span>
                      ) : (
                        <StatusPill tone="red">Manifest missing</StatusPill>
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
      </Card> : <Card><EmptyState icon={<FilePlus2 size={21}/>} eyebrow={invoices.length ? 'No filter results':'Invoice workspace ready'} title={invoices.length ? 'No finance invoices match':'No invoices yet'} description={invoices.length ? 'Clear the filters or search with fewer words.':'Invoices created from shipments and converted quotations will appear here automatically.'} action={invoices.length ? <Button onClick={clearFilters}><Filter size={13}/>Clear filters</Button> : undefined}/></Card>}
      <InvoiceDrawer invoice={selected} onClose={() => setSearchParams({})} />
    </>
  );
}
