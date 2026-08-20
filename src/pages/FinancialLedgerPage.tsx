import { AppSelect } from "../components/AppSelect";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Filter,
  Plane,
  Printer,
  ReceiptText,
  ShieldCheck,
  Ship,
  WalletCards,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { ReceiptPrint } from "../components/ReceiptPrint";
import { AttachmentUploader } from "../components/AttachmentUploader";
import { PurchaseVatTreatmentField } from "../components/PurchaseVatTreatmentField";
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
  ReadOnlyValue,
  StatusPill,
} from "../components/ui";
import { useApp } from "../context/AppContext";
import { useAuth } from "../context/AuthContext";
import { useExchangeRates } from "../context/ExchangeRateContext";
import { useOperations } from "../context/OperationsContext";
import { usePagination } from "../hooks/usePagination";
import { branchCurrencies, branchName } from "../lib/branch-scope";
import {
  transportCategoryLabel,
  transportCategoryOptions,
} from "../lib/freight-mode";
import { filesMeetUploadRules } from "../lib/file-selection";
import { money } from "../lib/format";
import { newestSalesFirst } from "../lib/sales-history";
import {
  calculateInclusivePurchaseVat,
  getPurchaseVatOption,
  resolvedPurchaseVatRate,
  type PurchaseVatTreatment,
} from "../lib/purchase-vat";
import { downloadReceiptPdf } from "../lib/receipt-pdf";
import type { Currency, PaymentMethod, TransactionCategory } from "../types";

const methods: PaymentMethod[] = ["Bank transfer", "Card", "Cash"];
const PURCHASE_PROOF_RULES = {
  maxFileBytes: 25_000_000,
  acceptedMimeTypes: ["image/*", "video/*"],
} as const;
const branches = ["Manchester", "Lagos", "Guangzhou"];
function localDateTimeValue(date = new Date()) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}
const creditCategories: Extract<
  TransactionCategory,
  "Other income" | "Capital introduced" | "Loan received" | "Adjustment"
>[] = ["Other income", "Capital introduced", "Loan received", "Adjustment"];

function PaymentDrawer({
  open,
  onClose,
}: {
  open: boolean;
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
  const choices = invoices.filter(
    (item) => item.invoiceType === "Sales invoice" && item.balance > 0,
  );
  const valid = Boolean(
    invoice &&
      Number(amount) > 0 &&
      Number(amount) <= invoice.balance &&
      (method === "Cash" || reference.trim().length >= 4),
  );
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
      actor: user?.fullName ?? "Finance staff",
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
        title="Record a customer payment"
        description="Choose the invoice and enter the amount received. A numbered receipt is created automatically."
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
              <strong>Check the payment first.</strong> Match it with the bank,
              card or cash record before saving.
            </p>
          </div>
          <div className="form-grid mt-4">
            <div>
              <label className="field-label" htmlFor="pay-invoice">
                Customer invoice
              </label>
              <AppSelect
                id="pay-invoice"
                className="field-select"
                value={invoiceId}
                onChange={(event) => {
                  const id = event.target.value;
                  setInvoiceId(id);
                  const selected = invoices.find((item) => item.id === id);
                  setAmount(selected ? String(selected.balance) : "");
                  setMethod(selected?.paymentMethod ?? "Bank transfer");
                }}
              >
                <option value="">Choose an open invoice</option>
                {choices.map((item) => (
                  <option value={item.id} key={item.id}>
                    {item.id} · {item.customer} ·{" "}
                    {money(item.balance, item.currency)}
                  </option>
                ))}
              </AppSelect>
            </div>
            <div>
              <label className="field-label" htmlFor="pay-amount">
                Amount received {invoice ? `· ${invoice.currency}` : ""}
              </label>
              <input
                id="pay-amount"
                className="field-input"
                type="number"
                min="0.01"
                max={invoice?.balance}
                step="0.01"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                placeholder="0.00"
              />
            </div>
            <div>
              <label className="field-label" htmlFor="pay-method">
                Payment method
              </label>
              <AppSelect
                id="pay-method"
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
            <div>
              <label className="field-label" htmlFor="pay-reference">
                Bank or card reference {method === "Cash" ? "" : "*"}
              </label>
              <input
                id="pay-reference"
                className="field-input"
                value={reference}
                onChange={(event) => setReference(event.target.value)}
                placeholder={
                  method === "Cash"
                    ? "Cash reference is generated"
                    : "Enter the reference shown on the payment"
                }
              />
            </div>
          </div>
          {invoice && (
            <div className="finance-check-summary">
              <span>
                Client<strong>{invoice.customer}</strong>
              </span>
              <span>
                Amount still due
                <strong>{money(invoice.balance, invoice.currency)}</strong>
              </span>
              <span>
                Amount left after this payment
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
        description="This saves a credit (money received) and creates a printable receipt."
        impact={`${invoiceId} · ${amount || 0} ${invoice?.currency ?? ""} · ${method} · ${reference || "system cash reference"}`}
        phrase="RECEIVE"
        confirmLabel="Record payment"
      />
    </>
  );
}

function CreditDrawer({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { recordInflow } = useOperations();
  const { user } = useAuth();
  const { notify, branch: appBranch, canSwitchBranch } = useApp();
  const initialBranch = appBranch === "all" ? "manchester" : appBranch;
  const [counterparty, setCounterparty] = useState("");
  const [amount, setAmount] = useState("");
  const [branch, setBranch] = useState<string>(branchName(initialBranch));
  const [currency, setCurrency] = useState<Currency>(
    branchCurrencies[initialBranch],
  );
  const [method, setMethod] = useState<PaymentMethod>("Bank transfer");
  const [reference, setReference] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] =
    useState<(typeof creditCategories)[number]>("Other income");
  const [freightMode, setFreightMode] = useState<"Air" | "Sea" | "Other">(
    "Other",
  );
  const [confirm, setConfirm] = useState(false);
  useEffect(() => {
    if (open && appBranch !== "all") {
      setBranch(branchName(appBranch));
      setCurrency(branchCurrencies[appBranch]);
    }
  }, [appBranch, open]);
  const valid =
    counterparty.trim().length > 1 &&
    description.trim().length > 3 &&
    Number(amount) > 0 &&
    (method === "Cash" || reference.trim().length >= 4);
  const resetBranch = () => {
    const value = appBranch === "all" ? "manchester" : appBranch;
    setBranch(branchName(value));
    setCurrency(branchCurrencies[value]);
  };
  const close = () => {
    setCounterparty("");
    setAmount("");
    resetBranch();
    setMethod("Bank transfer");
    setReference("");
    setDescription("");
    setCategory("Other income");
    setFreightMode("Other");
    setConfirm(false);
    onClose();
  };
  const chooseBranch = (value: string) => {
    setBranch(value);
    setCurrency(
      value === "Lagos" ? "NGN" : value === "Guangzhou" ? "USD" : "GBP",
    );
  };
  const save = async () => {
    const result = await recordInflow({
      counterparty,
      amount: Number(amount),
      currency,
      branch,
      paymentMethod: method,
      reference,
      description,
      category,
      freightMode,
      actor: user?.fullName ?? "Finance staff",
    });
    setConfirm(false);
    notify({
      title: result.ok
        ? "Credit (money received) saved"
        : "Money received was not saved",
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
        title="Record other money received"
        description="Use this when the company receives money that is not an invoice payment."
        width="lg"
        footer={
          <>
            <Button onClick={close}>Cancel</Button>
            <Button
              variant="primary"
              disabled={!valid}
              onClick={() => setConfirm(true)}
            >
              <ArrowDownToLine size={15} />
              Review money received
            </Button>
          </>
        }
      >
        <div className="form-section">
          <div className="issue-caution">
            <ShieldCheck size={16} />
            <p>
              <strong>Do not use this for customer invoice payments.</strong>
              Choose “Record invoice payment” so the amount due and receipt
              update together.
            </p>
          </div>
          <div className="form-grid mt-4">
            <div>
              <label className="field-label">Money received from</label>
              <input
                className="field-input"
                value={counterparty}
                onChange={(event) => setCounterparty(event.target.value)}
                placeholder="Person, bank or organisation"
              />
            </div>
            <div>
              <label className="field-label">Reason for payment</label>
              <AppSelect
                className="field-select"
                value={category}
                onChange={(event) =>
                  setCategory(event.target.value as typeof category)
                }
              >
                {creditCategories.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </AppSelect>
            </div>
            <div>
              <label className="field-label">Transport category</label>
              <AppSelect
                className="field-select"
                value={freightMode}
                onChange={(event) =>
                  setFreightMode(event.target.value as typeof freightMode)
                }
              >
                {transportCategoryOptions.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </AppSelect>
            </div>
            <div>
              <label className="field-label">Branch</label>
              <AppSelect
                className="field-select"
                value={branch}
                disabled={!canSwitchBranch || appBranch !== "all"}
                onChange={(event) => chooseBranch(event.target.value)}
              >
                {branches.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </AppSelect>
            </div>
            <div>
              <span className="field-label">Branch currency</span>
              <ReadOnlyValue value={currency} />
            </div>
            <div>
              <label className="field-label">Amount</label>
              <input
                className="field-input"
                type="number"
                min="0.01"
                step="0.01"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                placeholder="0.00"
              />
            </div>
            <div>
              <label className="field-label">Payment method</label>
              <AppSelect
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
            <div>
              <label className="field-label">
                Bank or card reference {method === "Cash" ? "" : "*"}
              </label>
              <input
                className="field-input"
                value={reference}
                onChange={(event) => setReference(event.target.value)}
                placeholder="Reference shown on the payment"
              />
            </div>
            <div className="form-grid-full">
              <label className="field-label">What was the money for?</label>
              <textarea
                className="field-textarea"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Explain why the organisation received this money."
              />
            </div>
          </div>
        </div>
      </Drawer>
      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        onConfirm={save}
        title="Save this money received?"
        description={`This credit (money received) will be saved only under the ${branch} branch.`}
        impact={`${category} · ${counterparty} · ${amount || 0} ${currency} · ${method} · ${reference || "system cash reference"}`}
        phrase="CREDIT"
        confirmLabel="Record credit"
      />
    </>
  );
}

function PurchaseDrawer({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { recordPurchase } = useOperations();
  const { user } = useAuth();
  const {
    notify,
    branch: appBranch,
    canSwitchBranch,
    showSuccessAcknowledgement,
  } = useApp();
  const initialBranch = appBranch === "all" ? "manchester" : appBranch;
  const [counterparty, setCounterparty] = useState("");
  const [vendorPhone, setVendorPhone] = useState("");
  const [amount, setAmount] = useState("");
  const [vatPercent, setVatPercent] = useState("0");
  const [vatTreatment, setVatTreatment] = useState<
    PurchaseVatTreatment | ""
  >(branchName(initialBranch) === "Manchester" ? "" : "NoVat");
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [currency, setCurrency] = useState<Currency>(
    branchCurrencies[initialBranch],
  );
  const [branch, setBranch] = useState<string>(branchName(initialBranch));
  const [method, setMethod] = useState<PaymentMethod>("Bank transfer");
  const [reference, setReference] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] =
    useState<Extract<TransactionCategory, "Purchase" | "Expense">>("Purchase");
  const [freightMode, setFreightMode] = useState<"Air" | "Sea" | "Other">(
    "Other",
  );
  const [purchaseDate, setPurchaseDate] = useState(localDateTimeValue);
  const [confirm, setConfirm] = useState(false);
  const [duplicateConfirm, setDuplicateConfirm] = useState(false);
  const [duplicateReference, setDuplicateReference] = useState<string>();
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  useEffect(() => {
    if (open && appBranch !== "all") {
      setBranch(branchName(appBranch));
      setCurrency(branchCurrencies[appBranch]);
      setVatTreatment(
        branchName(appBranch) === "Manchester" ? "" : "NoVat",
      );
      setVatPercent("0");
    }
  }, [appBranch, open]);
  const parsedVatPercent = Number(vatPercent);
  const vatEligible = branch === "Manchester" && currency === "GBP";
  const customVatRateValid =
    vatTreatment !== "CustomVat" ||
    (Number.isFinite(parsedVatPercent) &&
      parsedVatPercent >= 0 &&
      parsedVatPercent <= 100);
  const vatRate = vatEligible
    ? resolvedPurchaseVatRate(vatTreatment, vatPercent)
    : 0;
  const { grossAmount, netAmount, vatAmount } = calculateInclusivePurchaseVat(
    Number(amount),
    vatRate,
  );
  const totalOutgoing = grossAmount;
  const receiptValid =
    !receiptFile || filesMeetUploadRules([receiptFile], PURCHASE_PROOF_RULES);
  const valid =
    counterparty.trim().length > 1 &&
    description.trim().length > 3 &&
    grossAmount > 0 &&
    (!vatEligible || (vatTreatment !== "" && customVatRateValid)) &&
    !Number.isNaN(new Date(purchaseDate).getTime()) &&
    receiptValid &&
    (method === "Cash" || reference.trim().length >= 4);
  const purchaseKind = category === "Expense" ? "Running cost" : "Goods";
  const close = () => {
    if (savingRef.current) return;
    const value = appBranch === "all" ? "manchester" : appBranch;
    setCounterparty("");
    setVendorPhone("");
    setAmount("");
    setVatPercent("0");
    setVatTreatment(branchName(value) === "Manchester" ? "" : "NoVat");
    setReceiptFile(null);
    setCurrency(branchCurrencies[value]);
    setBranch(branchName(value));
    setMethod("Bank transfer");
    setReference("");
    setDescription("");
    setCategory("Purchase");
    setFreightMode("Other");
    setPurchaseDate(localDateTimeValue());
    setConfirm(false);
    setDuplicateConfirm(false);
    setDuplicateReference(undefined);
    onClose();
  };
  const requestReview = () => {
    if (!valid || saving) return;
    setConfirm(true);
  };
  const save = async (allowSequentialDuplicate = false) => {
    if (!valid || savingRef.current) return;
    const transactionSummary = `${category} · ${counterparty.trim()} · ${money(totalOutgoing, currency)} · ${branch} · ${method}`;
    savingRef.current = true;
    setSaving(true);
    const result = await recordPurchase({
      counterparty,
      vendorPhone: vendorPhone.trim() || undefined,
      amount: grossAmount,
      vatRate,
      vatTreatment: vatEligible ? vatTreatment || "NoVat" : "NoVat",
      receiptFile: receiptFile ?? undefined,
      currency,
      branch,
      paymentMethod: method,
      reference,
      description: `${purchaseKind}: ${description}`,
      category,
      purchaseKind,
      freightMode,
      purchaseDate,
      actor: user?.fullName ?? "Finance staff",
      allowPotentialDuplicate:allowSequentialDuplicate,
      duplicateReason:allowSequentialDuplicate
        ? `Confirmed as a separate consecutive purchase by ${user?.fullName ?? "Finance staff"}.`
        : undefined,
    });
    savingRef.current = false;
    setSaving(false);
    setConfirm(false);
    setDuplicateConfirm(false);
    if (!result.ok) {
      if (result.code === "POSSIBLE_DUPLICATE_PURCHASE") {
        setDuplicateReference(result.duplicateReference);
        setDuplicateConfirm(true);
        return;
      }
      notify({ title:"Record not saved", detail:result.message, tone:"danger" });
      return;
    }
    const savedReference = result.resourceId ?? "Company payment recorded";
    showSuccessAcknowledgement({
      title:"Company payment saved",
      reference:savedReference,
      description:result.message,
      summary:transactionSummary,
    });
    close();
  };
  return (
    <>
      <Drawer
        open={open}
        onClose={close}
        title="Record a purchase or cost"
        description="Record money the company spent and keep a clear history."
        width="lg"
        footer={
          <>
            <Button onClick={close} disabled={saving}>Cancel</Button>
            <Button
              variant="primary"
              disabled={!valid || saving}
              onClick={requestReview}
            >
              <ArrowUpFromLine size={15} />
              Review money spent
            </Button>
          </>
        }
      >
        <div className="form-section">
          <div className="form-grid">
            <div>
              <label className="field-label">Paid to</label>
              <input
                className="field-input"
                value={counterparty}
                onChange={(event) => setCounterparty(event.target.value)}
                placeholder="Who received the money?"
              />
            </div>
            <div>
              <label className="field-label">Phone number (optional)</label>
              <input
                className="field-input"
                type="tel"
                value={vendorPhone}
                onChange={(event) => setVendorPhone(event.target.value)}
                placeholder="Phone number, if supplied"
              />
            </div>
            <div>
              <label className="field-label">Payment type</label>
              <AppSelect
                className="field-select"
                value={category}
                onChange={(event) =>
                  setCategory(event.target.value as typeof category)
                }
              >
                <option>Purchase</option>
                <option>Expense</option>
              </AppSelect>
            </div>
            <div>
              <label className="field-label">Transport category</label>
              <AppSelect
                className="field-select"
                value={freightMode}
                onChange={(event) =>
                  setFreightMode(event.target.value as typeof freightMode)
                }
              >
                {transportCategoryOptions.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </AppSelect>
            </div>
            <div>
              <label className="field-label">Branch</label>
              <AppSelect
                className="field-select"
                value={branch}
                disabled={!canSwitchBranch || appBranch !== "all"}
                onChange={(event) => {
                  const value = event.target.value;
                  setBranch(value);
                  setCurrency(
                    value === "Lagos"
                      ? "NGN"
                      : value === "Guangzhou"
                        ? "USD"
                        : "GBP",
                  );
                  setVatTreatment(value === "Manchester" ? "" : "NoVat");
                  setVatPercent("0");
                }}
              >
                {branches.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </AppSelect>
            </div>
            <div>
              <span className="field-label">Branch currency</span>
              <ReadOnlyValue value={currency} />
            </div>
            <div>
              <label className="field-label">Amount paid (including VAT)</label>
              <input
                className="field-input"
                type="number"
                min="0.01"
                step="0.01"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                placeholder="0.00"
              />
            </div>
            <PurchaseVatTreatmentField
              idPrefix="finance-purchase"
              treatment={vatTreatment}
              onTreatmentChange={(nextTreatment) => {
                setVatTreatment(nextTreatment);
                const option = getPurchaseVatOption(nextTreatment);
                if (option?.fixedRate !== undefined) setVatPercent(String(option.fixedRate));
                else if (!option) setVatPercent("0");
              }}
              rate={vatPercent}
              onRateChange={setVatPercent}
              eligible={vatEligible}
            />
            <div>
              <label className="field-label">Payment date and time</label>
              <input
                className="field-input"
                type="datetime-local"
                value={purchaseDate}
                onChange={(event) => setPurchaseDate(event.target.value)}
              />
            </div>
            <div>
              <label className="field-label">Payment method</label>
              <AppSelect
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
            <div>
              <label className="field-label">
                Bank or card reference {method === "Cash" ? "" : "*"}
              </label>
              <input
                className="field-input"
                value={reference}
                onChange={(event) => setReference(event.target.value)}
                placeholder="Reference shown on the payment"
              />
            </div>
            <div className="form-grid-full">
              <AttachmentUploader
                id="finance-purchase-proof"
                label="Receipt or proof of payment"
                description="The evidence is stored securely after the purchase is saved."
                prompt="Drop a receipt image or video here"
                browseLabel="Choose evidence"
                accept="image/*,video/*"
                acceptedLabel="Image or video"
                files={receiptFile ? [receiptFile] : []}
                onFilesChange={(nextFiles) =>
                  setReceiptFile(nextFiles[0] ?? null)
                }
                {...PURCHASE_PROOF_RULES}
              />
            </div>
            <div className="form-grid-full">
              <label className="field-label">What was paid for?</label>
              <textarea
                className="field-textarea"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="What was paid for?"
              />
            </div>
          </div>
          <div className="purchase-total-summary" aria-label="Purchase total">
            <div>
              <span>Cost before VAT</span>
              <strong>{money(netAmount, currency)}</strong>
            </div>
            <div>
              <span>VAT ({Number.isFinite(parsedVatPercent) ? parsedVatPercent : 0}%)</span>
              <strong>{money(vatAmount, currency)}</strong>
            </div>
            <div>
              <span>Total paid</span>
              <strong>{money(totalOutgoing, currency)}</strong>
            </div>
          </div>
        </div>
      </Drawer>
      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        onConfirm={() => void save()}
        title="Save this company payment?"
        description={`This debit (money spent) will be saved under the ${branch} branch and in the activity log.`}
        impact={`${counterparty}${vendorPhone ? ` · ${vendorPhone}` : ""} · ${freightMode} · ${money(totalOutgoing, currency)} paid (${money(netAmount, currency)} before VAT + ${money(vatAmount, currency)} input VAT) · ${new Date(purchaseDate).toLocaleString()} · ${method} · ${description}`}
        phrase="CONFIRM"
        confirmLabel={saving ? "Saving…" : "Save debit"}
      />
      <ConfirmDialog
        open={duplicateConfirm}
        onClose={() => setDuplicateConfirm(false)}
        onConfirm={() => void save(true)}
        title="Record the same company payment again?"
        description="This matches the purchase or cost recorded immediately before it. Confirm only when this is a separate, intentional payment."
        impact={`${duplicateReference ?? "Matching recent payment"} · ${category} · ${counterparty || "No payee"} · ${money(totalOutgoing, currency)} · ${branch} · ${method}`}
        phrase="RECORD"
        confirmLabel={saving ? "Saving…" : "Record separate payment"}
      />
    </>
  );
}

export default function FinancialLedgerPage() {
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const { branch: appBranch, currency: displayCurrency, notify } = useApp();
  const { transactions, receipts, voidReceipt } = useOperations();
  const { user, hasPermission } = useAuth();
  const { convert } = useExchangeRates();
  const { cargoAllocations } = useOperations();
  const routeSection = location.pathname.split("/")[2] || "transactions";
  const view = (
    ["payments", "expenses", "receipts"].includes(routeSection)
      ? routeSection
      : "transactions"
  ) as "transactions" | "payments" | "expenses" | "receipts";
  const isReceipts = view === "receipts";
  const [query, setQuery] = useState("");
  const [direction, setDirection] = useState("All");
  const [method, setMethod] = useState("All");
  const [status, setStatus] = useState("All");
  const [currency, setCurrency] = useState("All");
  const [freightMode, setFreightMode] = useState<
    "All" | "Air" | "Sea" | "Other"
  >("All");
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [creditOpen, setCreditOpen] = useState(false);
  const [purchaseOpen, setPurchaseOpen] = useState(false);
  const [voidOpen, setVoidOpen] = useState(false);
  const [voidReason, setVoidReason] = useState("");
  const selectedReceipt =
    receipts.find(
      (item) => item.receiptNumber === searchParams.get("receipt"),
    ) ?? null;
  const branchMatch = (value: string) =>
    appBranch === "all" ||
    value
      .toLowerCase()
      .startsWith(appBranch === "guangzhou" ? "guangzhou" : appBranch);
  const freightModeFor = (item: {
    invoiceId?: string;
    freightMode?: "Air" | "Sea" | "Other";
  }) =>
    item.freightMode ??
    cargoAllocations.find(
      (allocation) =>
        allocation.invoiceId === item.invoiceId &&
        allocation.status !== "Cancelled",
    )?.mode ??
    "Other";
  const sectionTransactions = useMemo(
    () =>
      transactions.filter((item) =>
        view === "payments"
          ? item.direction === "Credit"
          : view === "expenses"
            ? item.direction === "Debit"
            : true,
      ),
    [transactions, view],
  );
  const visibleTransactions = useMemo(
    () =>
      newestSalesFirst(
        sectionTransactions.filter(
          (item) =>
            branchMatch(item.branch) &&
            `${item.id} ${item.counterparty} ${item.reference} ${item.invoiceId ?? ""} ${item.description}`
              .toLowerCase()
              .includes(query.toLowerCase()) &&
            (direction === "All" || item.direction === direction) &&
            (method === "All" || item.paymentMethod === method) &&
            (status === "All" || item.status === status) &&
            (currency === "All" || item.currency === currency) &&
            (freightMode === "All" || freightModeFor(item) === freightMode),
        ),
        (item) => item.createdAt,
      ),
    [
      appBranch,
      cargoAllocations,
      currency,
      direction,
      freightMode,
      method,
      query,
      sectionTransactions,
      status,
    ],
  );
  const visibleReceipts = useMemo(
    () =>
      newestSalesFirst(
        receipts.filter(
          (item) =>
            branchMatch(item.branch) &&
            `${item.receiptNumber} ${item.invoiceId} ${item.customerName} ${item.paymentReference}`
              .toLowerCase()
              .includes(query.toLowerCase()) &&
            (method === "All" || item.paymentMethod === method) &&
            (status === "All" || item.status === status) &&
            (currency === "All" || item.currency === currency),
        ),
        (item) => item.createdAt,
      ),
    [appBranch, currency, method, query, receipts, status],
  );
  const exportRows = isReceipts
    ? visibleReceipts.map((item) => ({
        Receipt: item.receiptNumber,
        Invoice: item.invoiceId,
        Client: item.customerName,
        CustomerNumber: item.customerNumber,
        Phone: item.customerPhone,
        Amount: item.amount,
        Currency: item.currency,
        Method: item.paymentMethod,
        Reference: item.paymentReference,
        Branch: item.branch,
        Status: item.status,
        Issued: item.issuedAt,
        QuantitySummary: item.shipmentQuantitySummary,
      }))
    : visibleTransactions.map((item) => ({
        ...item,
        freightMethod: freightModeFor(item),
      }));
  const clear = () => {
    setQuery("");
    setDirection("All");
    setMethod("All");
    setStatus("All");
    setCurrency("All");
    setFreightMode("All");
  };
  useEffect(() => {
    setQuery("");
    setDirection("All");
    setMethod("All");
    setStatus("All");
    setCurrency("All");
    setFreightMode("All");
  }, [view]);
  const reverse = async () => {
    if (!selectedReceipt) return;
    const result = await voidReceipt(
      selectedReceipt.receiptNumber,
      voidReason,
      user?.fullName ?? "Finance staff",
    );
    setVoidOpen(false);
    setVoidReason("");
    notify({
      title:result.ok ? "Receipt voided" : "Receipt was not voided",
      detail:result.message,
      tone:result.ok ? "success" : "danger",
    });
    if (result.ok) setSearchParams({ receipt: selectedReceipt.receiptNumber });
  };
  const creditCount = visibleTransactions.filter(
    (item) => item.direction === "Credit" && item.status === "Cleared",
  ).length;
  const debitCount = visibleTransactions.filter(
    (item) => item.direction === "Debit" && item.status === "Cleared",
  ).length;
  const clearedCredits = visibleTransactions
    .filter((item) => item.direction === "Credit" && item.status !== "Pending")
    .reduce(
      (sum, item) => sum + convert(item.amount, item.currency, displayCurrency),
      0,
    );
  const clearedDebits = visibleTransactions
    .filter((item) => item.direction === "Debit" && item.status !== "Pending")
    .reduce(
      (sum, item) => sum + convert(item.amount, item.currency, displayCurrency),
      0,
    );
  const sectionTotal =
    view === "payments"
      ? clearedCredits
      : view === "expenses"
        ? clearedDebits
        : clearedCredits - clearedDebits;
  const issuedReceipts = visibleReceipts.filter(
    (item) => item.status === "Issued",
  );
  const issuedReceiptValue = issuedReceipts.reduce(
    (sum, item) => sum + convert(item.amount, item.currency, displayCurrency),
    0,
  );
  const voidedReceiptCount = visibleReceipts.filter(
    (item) => item.status === "Voided",
  ).length;
  const linkedReceiptCount = visibleReceipts.filter((item) =>
    Boolean(item.invoiceId),
  ).length;
  const pageCopy = {
    transactions: {
      title: "Credits and debits",
      description:
        "See every credit (money received) and debit (money spent) for this branch.",
    },
    payments: {
      title: "All money received",
      description:
        "See customer payments and other money received by this branch.",
    },
    expenses: {
      title: "Company costs and purchases",
      description:
        "See each debit (money spent), who was paid, why, how it was paid and the proof attached.",
    },
    receipts: {
      title: "Receipts",
      description: "Open, filter, print and download every customer receipt.",
    },
  }[view];
  const receiptPages = usePagination(
    visibleReceipts,
    10,
    `${query}-${method}-${status}-${currency}-receipts`,
  );
  const transactionPages = usePagination(
    visibleTransactions,
    10,
    `${query}-${method}-${status}-${currency}-${direction}-${freightMode}`,
  );
  return (
    <>
      <PageHeader
        eyebrow={`Finance · ${view === "transactions" ? "Transactions" : view === "payments" ? "Money received" : view === "expenses" ? "Expenses" : "Receipts"}`}
        title={pageCopy.title}
        description={pageCopy.description}
        actions={
          <>
            <ExportMenu filename={`finance-${view}`} rows={exportRows} />
            {(view === "transactions" || view === "expenses") && (
              <Button onClick={() => setPurchaseOpen(true)}>
                <ArrowUpFromLine size={15} />
                Record money spent
              </Button>
            )}
            {(view === "transactions" || view === "payments") && (
              <Button onClick={() => setCreditOpen(true)}>
                <ArrowDownToLine size={15} />
                Record other money received
              </Button>
            )}
            {(view === "transactions" || view === "payments") && (
              <Button variant="primary" onClick={() => setPaymentOpen(true)}>
                <ReceiptText size={15} />
                Record invoice payment
              </Button>
            )}
          </>
        }
      />
      <div className="finance-control-strip">
        <ShieldCheck size={17} />
        <div>
          <strong>Each branch keeps its own money records</strong>
          <span>
            Customer payments, other credits, purchases, costs and corrections
            stay in this branch and appear in the activity log.
          </span>
        </div>
        <Link to="/audit">Open activity log</Link>
      </div>
      <div className="mini-stat-grid">
        {[
          {
            label:
              view === "transactions"
                ? `Credits minus debits · ${displayCurrency}`
                : view === "payments"
                  ? `Money received · ${displayCurrency}`
                  : view === "expenses"
                    ? `Money spent · ${displayCurrency}`
                    : "Issued receipts",
            value: isReceipts
              ? String(issuedReceipts.length)
              : money(sectionTotal, displayCurrency, true),
            meta: isReceipts ? "Ready to print" : "Shown in selected currency",
            icon: WalletCards,
          },
          {
            label: isReceipts
              ? `Receipt value · ${displayCurrency}`
              : "Credits (money received)",
            value: isReceipts
              ? money(issuedReceiptValue, displayCurrency, true)
              : String(creditCount),
            meta: isReceipts
              ? "Total value of issued receipts"
              : "Money received in this view",
            icon: ArrowDownToLine,
          },
          {
            label: isReceipts ? "Voided receipts" : "Debits (money spent)",
            value: isReceipts ? String(voidedReceiptCount) : String(debitCount),
            meta: isReceipts
              ? "Kept in the audit trail"
              : "Money spent in this view",
            icon: ArrowUpFromLine,
          },
          {
            label: isReceipts ? "Invoice-linked receipts" : "Needs checking",
            value: isReceipts
              ? String(linkedReceiptCount)
              : String(
                  sectionTransactions.filter((item) => item.status === "Pending")
                    .length,
                ),
            meta: isReceipts
              ? "Connected to customer invoices"
              : "Waiting for proof or approval",
            icon: WalletCards,
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <Card className="mini-stat" key={item.label}>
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
      {!isReceipts && (
        <div className="transaction-mode-switch">
          <div>
            <strong>Shipping-related records</strong>
            <span>
              Use Air or Sea for records linked to a shipment. Use Other for
              general company costs.
            </span>
          </div>
          <div className="tabs" aria-label="Transport category">
            {(["All", "Air", "Sea", "Other"] as const).map((item) => (
              <button
                type="button"
                className={`tab ${freightMode === item ? "active" : ""}`}
                key={item}
                onClick={() => setFreightMode(item)}
              >
                {item === "Air" && <Plane size={13} />}{" "}
                {item === "Sea" && <Ship size={13} />}{" "}
                {item === "All" ? "All records" : transportCategoryLabel(item)}
              </button>
            ))}
          </div>
        </div>
      )}
      <FilterBar
        searchValue={query}
        onSearchChange={setQuery}
        searchPlaceholder="Search number, client, reference or invoice…"
        selects={[
          ...(view === "transactions"
            ? [
                {
                  label: "Credit or debit",
                  value: direction,
                  onChange: setDirection,
                  options: ["All", "Credit", "Debit"],
                },
              ]
            : []),
          {
            label: "Payment method",
            value: method,
            onChange: setMethod,
            options: ["All", ...methods],
          },
          {
            label: "Record status",
            value: status,
            onChange: setStatus,
            options: [
              "All",
              ...(isReceipts
                ? ["Issued", "Voided"]
                : ["Cleared", "Pending", "Reversed"]),
            ],
          },
          {
            label: "Currency",
            value: currency,
            onChange: setCurrency,
            options: ["All", "GBP", "NGN", "CNY", "USD"],
          },
        ]}
        onClear={clear}
      />
      {(isReceipts ? visibleReceipts.length : visibleTransactions.length) ? (
        <Card className="data-card">
          <div className="table-scroll">
            {isReceipts ? (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Receipt</th>
                    <th>Client / invoice</th>
                    <th>Amount</th>
                    <th>Method</th>
                    <th>Branch</th>
                    <th>Status</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {receiptPages.pageItems.map((item) => (
                    <tr
                      key={item.receiptNumber}
                      onClick={() =>
                        setSearchParams({ receipt: item.receiptNumber })
                      }
                    >
                      <td>
                        <span className="table-id">{item.receiptNumber}</span>
                        <small className="block text-slate-400">
                          {item.issuedAt}
                        </small>
                      </td>
                      <td>
                        <strong className="block text-slate-700">
                          {item.customerName}
                        </strong>
                        <small className="text-slate-400">
                          {item.invoiceId}
                        </small>
                      </td>
                      <td className="table-amount">
                        {money(item.amount, item.currency)}
                      </td>
                      <td>
                        {item.paymentMethod}
                        <small className="block text-slate-400">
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
                        <Printer size={14} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Record</th>
                    <th>Shipping</th>
                    <th>Credit / debit</th>
                    <th>Paid by / paid to</th>
                    <th>Amount</th>
                    <th>Payment method</th>
                    <th>Branch</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {transactionPages.pageItems.map((item) => {
                    const itemMode = freightModeFor(item);
                    return (
                      <tr key={item.id}>
                        <td>
                          <span className="table-id">{item.id}</span>
                          <small className="block text-slate-400">
                            {item.occurredAt}
                          </small>
                        </td>
                        <td>
                          <StatusPill
                            tone={
                              itemMode === "Air"
                                ? "blue"
                                : itemMode === "Sea"
                                  ? "green"
                                  : "slate"
                            }
                          >
                            {transportCategoryLabel(itemMode)}
                          </StatusPill>
                        </td>
                        <td>
                          <StatusPill
                            tone={
                              item.direction === "Credit" ? "green" : "amber"
                            }
                          >
                            {item.direction}
                          </StatusPill>
                          <small className="block mt-1 text-slate-400">
                            {item.category}
                          </small>
                        </td>
                        <td>
                          <strong className="block text-slate-700">
                            {item.counterparty}
                          </strong>
                          <small className="text-slate-400">
                            {item.description}
                          </small>
                        </td>
                        <td className="table-amount">
                          {item.direction === "Debit" ? "-" : "+"}
                          {money(item.amount, item.currency)}
                        </td>
                        <td>
                          {item.paymentMethod}
                          <small className="block text-slate-400">
                            {item.reference}
                          </small>
                        </td>
                        <td>{item.branch}</td>
                        <td>
                          <StatusPill
                            tone={
                              item.status === "Cleared"
                                ? "green"
                                : item.status === "Reversed"
                                  ? "red"
                                  : "amber"
                            }
                          >
                            {item.status}
                          </StatusPill>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
          <Pagination
            page={isReceipts ? receiptPages.page : transactionPages.page}
            pageSize={
              isReceipts ? receiptPages.pageSize : transactionPages.pageSize
            }
            total={
              isReceipts ? visibleReceipts.length : visibleTransactions.length
            }
            onPageChange={
              isReceipts ? receiptPages.setPage : transactionPages.setPage
            }
            onPageSizeChange={
              isReceipts
                ? receiptPages.setPageSize
                : transactionPages.setPageSize
            }
            noun={isReceipts ? "receipts" : "transactions"}
          />
        </Card>
      ) : (
        <Card>
          <EmptyState
            icon={
              isReceipts ? <ReceiptText size={21} /> : <WalletCards size={21} />
            }
            eyebrow={
              (isReceipts ? receipts.length : sectionTransactions.length)
                ? "No filter results"
                : "Finance list ready"
            }
            title={
              (isReceipts ? receipts.length : sectionTransactions.length)
                ? `No ${isReceipts ? "receipts" : "transactions"} match`
                : `No ${isReceipts ? "receipts" : "transactions"} yet`
            }
            description={
              (isReceipts ? receipts.length : sectionTransactions.length)
                ? "Clear the filters or search with fewer words."
                : isReceipts
                  ? "Receipts will appear automatically when invoice payments are recorded."
                  : "Credits (money received), purchases and company costs will appear here after they are saved."
            }
            action={
              (isReceipts ? receipts.length : sectionTransactions.length) ? (
                <Button onClick={clear}>
                  <Filter size={13} />
                  Clear filters
                </Button>
              ) : undefined
            }
          />
        </Card>
      )}
      {!(isReceipts ? visibleReceipts.length : visibleTransactions.length) && (
        <Pagination
          page={isReceipts ? receiptPages.page : transactionPages.page}
          pageSize={
            isReceipts ? receiptPages.pageSize : transactionPages.pageSize
          }
          total={0}
          onPageChange={
            isReceipts ? receiptPages.setPage : transactionPages.setPage
          }
          onPageSizeChange={
            isReceipts ? receiptPages.setPageSize : transactionPages.setPageSize
          }
          noun={isReceipts ? "receipts" : "transactions"}
        />
      )}
      <Drawer
        open={Boolean(selectedReceipt)}
        onClose={() => {
          setSearchParams({});
          setVoidReason("");
        }}
        title={selectedReceipt?.receiptNumber ?? "Receipt"}
        description="Customer payment receipt · ready to download as PDF"
        width="lg"
        footer={
          <>
            <Button onClick={() => setSearchParams({})}>Close</Button>
            {selectedReceipt?.status === "Issued" &&
              hasPermission("finance:approve") && (
                <Button
                  variant="danger"
                  disabled={voidReason.trim().length < 8}
                  onClick={() => setVoidOpen(true)}
                >
                  Cancel and correct
                </Button>
              )}
            <PdfDownloadButton
              onClick={() =>
                selectedReceipt &&
                downloadReceiptPdf(selectedReceipt, "Logistics payment receipt")
              }
            />
          </>
        }
      >
        {selectedReceipt && (
          <>
            <ReceiptPrint
              receipt={selectedReceipt}
              label="Logistics payment receipt"
            />
            {selectedReceipt.status === "Issued" &&
              hasPermission("finance:approve") && (
                <div className="form-section no-print">
                  <label className="field-label" htmlFor="void-reason">
                    Reason for cancelling this receipt
                  </label>
                  <textarea
                    id="void-reason"
                    className="field-textarea"
                    value={voidReason}
                    onChange={(event) => setVoidReason(event.target.value)}
                    placeholder="Explain why this receipt must be cancelled (at least 8 characters)."
                  />
                </div>
              )}
          </>
        )}
      </Drawer>
      <PaymentDrawer open={paymentOpen} onClose={() => setPaymentOpen(false)} />
      <CreditDrawer open={creditOpen} onClose={() => setCreditOpen(false)} />
      <PurchaseDrawer
        open={purchaseOpen}
        onClose={() => setPurchaseOpen(false)}
      />
      <ConfirmDialog
        open={voidOpen}
        onClose={() => setVoidOpen(false)}
        onConfirm={reverse}
        title="Cancel this receipt?"
        description="The receipt stays in the history, and the app adds an equal correction so totals remain accurate."
        impact={voidReason}
        phrase="VOID"
        confirmLabel="Cancel receipt"
      />
    </>
  );
}
