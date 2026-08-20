import { AppSelect } from '../components/AppSelect'
import { AttachmentUploader } from '../components/AttachmentUploader'
import { PurchaseVatTreatmentField } from '../components/PurchaseVatTreatmentField'
import { ArrowUpFromLine, Boxes, BriefcaseBusiness, ShieldCheck, WalletCards } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Button, Card, ConfirmDialog, Drawer, EmptyState, ExportMenu, FilterBar, PageHeader, Pagination, ReadOnlyValue, StatusPill } from '../components/ui'
import { useApp } from '../context/AppContext'
import { useAuth } from '../context/AuthContext'
import { useBusinessOperations } from '../context/BusinessOperationsContext'
import { useOperations } from '../context/OperationsContext'
import { usePagination } from '../hooks/usePagination'
import { branchCurrencies, branchName, type OperatingBranchId } from '../lib/branch-scope'
import { transportCategoryOptions, type TransportCategory } from '../lib/freight-mode'
import { filesMeetUploadRules } from '../lib/file-selection'
import { money } from '../lib/format'
import { calculateInclusivePurchaseVat, getPurchaseVatOption, resolvedPurchaseVatRate, type PurchaseVatTreatment } from '../lib/purchase-vat'
import type { Currency, PaymentMethod } from '../types'

const methods: PaymentMethod[] = ['Bank transfer', 'Card', 'Cash']
const PURCHASE_RECEIPT_RULES = {
  maxFileBytes: 25_000_000,
  acceptedMimeTypes: ['image/*', 'video/*'],
} as const
type PurchaseKind = 'Goods' | 'Service'
type PurchaseSection = 'goods' | 'services' | 'payments'

function localDateTimeValue(date = new Date()) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

function PurchaseDrawer({ open, onClose, kind }: { open: boolean; onClose: () => void; kind: PurchaseKind }) {
  const { recordPurchase } = useOperations()
  const { user } = useAuth()
  const { notify, branch: appBranch, canSwitchBranch, showSuccessAcknowledgement } = useApp()
  const initialBranch: string = branchName(appBranch === 'all' ? 'manchester' : appBranch)
  const [counterparty, setCounterparty] = useState('')
  const [vendorPhone, setVendorPhone] = useState('')
  const [freightMode, setFreightMode] = useState<TransportCategory>('Other')
  const [amount, setAmount] = useState('')
  const [vatPercent, setVatPercent] = useState('0')
  const [vatTreatment, setVatTreatment] = useState<PurchaseVatTreatment | ''>(initialBranch === 'Manchester' ? '' : 'NoVat')
  const [receiptFile, setReceiptFile] = useState<File | null>(null)
  const [branch, setBranch] = useState(initialBranch)
  const [currency, setCurrency] = useState<Currency>(branchCurrencies[appBranch === 'all' ? 'manchester' : appBranch])
  const [method, setMethod] = useState<PaymentMethod>('Bank transfer')
  const [reference, setReference] = useState('')
  const [description, setDescription] = useState('')
  const [purchaseDate, setPurchaseDate] = useState(localDateTimeValue)
  const [confirm, setConfirm] = useState(false)
  const [duplicateConfirm, setDuplicateConfirm] = useState(false)
  const [duplicateReference, setDuplicateReference] = useState<string>()
  const [saving, setSaving] = useState(false)
  const savingRef = useRef(false)

  const vatEligible = branch === 'Manchester' && currency === 'GBP'
  const selectedVatOption = getPurchaseVatOption(vatTreatment)
  const parsedVatPercent = Number(vatPercent)
  const customVatRateValid = !selectedVatOption?.allowsCustomRate || (
    vatPercent.trim() !== ''
    && Number.isFinite(parsedVatPercent)
    && parsedVatPercent >= 0
    && parsedVatPercent <= 100
  )
  const vatRate = vatEligible ? resolvedPurchaseVatRate(vatTreatment, vatPercent) : 0
  const { grossAmount, netAmount, vatAmount } = calculateInclusivePurchaseVat(Number(amount), vatRate)
  const totalOutgoing = grossAmount
  const receiptValid = !receiptFile || filesMeetUploadRules([receiptFile], PURCHASE_RECEIPT_RULES)

  useEffect(() => {
    if (!open || appBranch === 'all') return
    setBranch(branchName(appBranch))
    setCurrency(branchCurrencies[appBranch])
    setVatTreatment(branchName(appBranch) === 'Manchester' ? '' : 'NoVat')
    setVatPercent('0')
  }, [appBranch, open])

  const valid = counterparty.trim().length > 1
    && description.trim().length > 3
    && grossAmount > 0
    && !Number.isNaN(new Date(purchaseDate).getTime())
    && (!vatEligible || (vatTreatment !== '' && customVatRateValid))
    && receiptValid
    && (method === 'Cash' || reference.trim().length >= 4)

  const reset = () => {
    setCounterparty('')
    setVendorPhone('')
    setFreightMode('Other')
    setAmount('')
    setVatPercent('0')
    setReceiptFile(null)
    const resetBranch = appBranch === 'all' ? 'manchester' : appBranch
    setBranch(branchName(resetBranch))
    setCurrency(branchCurrencies[resetBranch])
    setVatTreatment(branchName(resetBranch) === 'Manchester' ? '' : 'NoVat')
    setMethod('Bank transfer')
    setReference('')
    setDescription('')
    setPurchaseDate(localDateTimeValue())
    setConfirm(false)
    setDuplicateConfirm(false)
    setDuplicateReference(undefined)
  }

  const close = () => {
    if (savingRef.current) return
    reset()
    onClose()
  }

  const chooseBranch = (value: string) => {
    setBranch(value)
    const branchId = value.toLowerCase() as OperatingBranchId
    setCurrency(branchCurrencies[branchId])
    setVatTreatment(branchId === 'manchester' ? '' : 'NoVat')
    setVatPercent('0')
  }

  const requestReview = () => {
    if (!valid || saving) return
    setConfirm(true)
  }

  const save = async (allowSequentialDuplicate = false) => {
    if (!valid || savingRef.current) return
    const transactionSummary = `${kind} · ${counterparty.trim()} · ${money(totalOutgoing, currency)} · ${branch} · ${method}`
    savingRef.current = true
    setSaving(true)
    const result = await recordPurchase({
      counterparty:counterparty.trim(),
      vendorPhone:vendorPhone.trim() || undefined,
      amount:grossAmount,
      vatRate,
      vatTreatment:vatEligible ? vatTreatment || 'NoVat' : 'NoVat',
      receiptFile:receiptFile ?? undefined,
      currency,
      branch,
      purchaseDate,
      paymentMethod:method,
      reference:reference.trim(),
      description:`${kind}: ${description.trim()}`,
      category:'Purchase',
      purchaseKind:kind,
      freightMode,
      actor:user?.fullName ?? 'Purchasing staff',
      allowPotentialDuplicate:allowSequentialDuplicate,
      duplicateReason:allowSequentialDuplicate
        ? `Confirmed as a separate consecutive purchase by ${user?.fullName ?? 'Purchasing staff'}.`
        : undefined,
    })
    savingRef.current = false
    setSaving(false)
    setConfirm(false)
    setDuplicateConfirm(false)
    if (!result.ok) {
      if (result.code === 'POSSIBLE_DUPLICATE_PURCHASE') {
        setDuplicateReference(result.duplicateReference)
        setDuplicateConfirm(true)
        return
      }
      notify({ title:'Purchase not saved', detail:result.message, tone:'danger' })
      return
    }
    const savedReference = result.resourceId ?? 'Purchase recorded'
    showSuccessAcknowledgement({
      title:'Purchase and payment saved',
      description:result.message,
      reference:savedReference,
      summary:transactionSummary,
    })
    reset()
    onClose()
  }

  return <>
    <Drawer
      open={open}
      onClose={close}
      title={kind === 'Goods' ? 'Record goods purchased' : 'Record a service purchase'}
      description={kind === 'Goods'
        ? 'Save the purchased goods and payment as one auditable record.'
        : 'Save the service the company paid for and the payment as one auditable record.'}
      width="lg"
      footer={<>
        <Button onClick={close} disabled={saving}>Cancel</Button>
        <Button variant="primary" disabled={!valid || saving} onClick={requestReview}>
          <ArrowUpFromLine size={15}/>{saving ? 'Saving…' : 'Review payment'}
        </Button>
      </>}
    >
      <div className="form-section">
        <div className="form-grid">
          {kind === 'Goods' ? <div>
            <label className="field-label" htmlFor="purchase-freight-mode">Transport category</label>
            <AppSelect id="purchase-freight-mode" className="field-select" value={freightMode} onChange={(event) => setFreightMode(event.target.value as typeof freightMode)}>
              {transportCategoryOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </AppSelect>
          </div> : null}
          <div>
            <label className="field-label" htmlFor="purchase-provider">{kind === 'Goods' ? 'Seller or vendor *' : 'Service provider *'}</label>
            <input
              id="purchase-provider"
              className="field-input"
              value={counterparty}
              onChange={(event) => setCounterparty(event.target.value)}
              placeholder={kind === 'Goods' ? 'Business or person that supplied the goods' : 'Business or person that provided the service'}
            />
          </div>
          <div>
            <label className="field-label" htmlFor="purchase-branch">Hub *</label>
            <AppSelect id="purchase-branch" className="field-select" value={branch} disabled={!canSwitchBranch || appBranch !== 'all'} onChange={(event) => chooseBranch(event.target.value)}>
              <option>Manchester</option><option>Lagos</option><option>Guangzhou</option>
            </AppSelect>
          </div>
          <div>
            <label className="field-label" htmlFor="purchase-provider-phone">Supplier telephone</label>
            <input id="purchase-provider-phone" className="field-input" type="tel" value={vendorPhone} onChange={(event) => setVendorPhone(event.target.value)} placeholder="Telephone number, when supplied"/>
          </div>
          <div>
            <label className="field-label" htmlFor="purchase-currency">Hub currency</label>
            <ReadOnlyValue id="purchase-currency" value={currency}/>
          </div>
          <div>
            <label className="field-label" htmlFor="purchase-amount">Total paid (VAT included) *</label>
            <input id="purchase-amount" className="field-input" type="number" min="0.01" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)}/>
            <p className="field-help">Enter the total amount that left the company account.</p>
          </div>
          <PurchaseVatTreatmentField
            eligible={vatEligible}
            treatment={vatTreatment}
            rate={vatPercent}
            onTreatmentChange={(value) => {
              setVatTreatment(value)
              const option = getPurchaseVatOption(value)
              if (option?.fixedRate !== undefined) setVatPercent(String(option.fixedRate))
              else if (!option) setVatPercent('0')
            }}
            onRateChange={setVatPercent}
            idPrefix={`purchase-${kind.toLowerCase()}`}
          />
          <div>
            <label className="field-label" htmlFor="purchase-date">Purchase date and time *</label>
            <input id="purchase-date" className="field-input" type="datetime-local" value={purchaseDate} onChange={(event) => setPurchaseDate(event.target.value)}/>
          </div>
          <div>
            <label className="field-label" htmlFor="purchase-method">Payment method *</label>
            <AppSelect id="purchase-method" className="field-select" value={method} onChange={(event) => setMethod(event.target.value as PaymentMethod)}>
              {methods.map((item) => <option key={item}>{item}</option>)}
            </AppSelect>
          </div>
          <div>
            <label className="field-label" htmlFor="purchase-reference">Payment reference {method === 'Cash' ? '' : '*'}</label>
            <input id="purchase-reference" className="field-input" value={reference} onChange={(event) => setReference(event.target.value)} placeholder={method === 'Cash' ? 'Generated when left blank' : 'Bank or card reference'}/>
          </div>
          <div className="form-grid-full">
            <AttachmentUploader
              id="purchase-receipt"
              label="Payment receipt"
              description="Images and videos are uploaded securely after the purchase payment is posted."
              prompt="Drop a receipt image or video here"
              browseLabel="Choose receipt"
              accept="image/*,video/*"
              acceptedLabel="Image or video"
              files={receiptFile ? [receiptFile] : []}
              onFilesChange={(nextFiles) => setReceiptFile(nextFiles[0] ?? null)}
              {...PURCHASE_RECEIPT_RULES}
            />
          </div>
          <div className="form-grid-full">
            <label className="field-label" htmlFor="purchase-description">{kind === 'Goods' ? 'Goods purchased *' : 'Service received *'}</label>
            <textarea
              id="purchase-description"
              className="field-textarea"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder={kind === 'Goods'
                ? 'List the purchased goods in terms that will remain useful in reports.'
                : 'Describe the service received in terms that will remain useful in reports.'}
            />
          </div>
        </div>
        <div className="purchase-total-summary mt-4" aria-label="Purchase total">
          <div><span>Net amount before VAT</span><strong>{money(netAmount, currency)}</strong></div>
          <div><span>Input VAT included ({vatRate}%)</span><strong>{money(vatAmount, currency)}</strong></div>
          <div><span>Total paid (VAT included)</span><strong>{money(totalOutgoing, currency)}</strong></div>
        </div>
        <div className="issue-caution mt-4"><ShieldCheck size={16}/><p><strong>Controlled company payment:</strong> this record belongs to {branch}. Corrections use the finance reversal trail; posted payments are never silently overwritten.</p></div>
      </div>
    </Drawer>
    <ConfirmDialog
      open={confirm}
      onClose={() => setConfirm(false)}
      onConfirm={() => void save()}
      title={kind === 'Goods' ? 'Record these goods and their payment?' : 'Record this service and its payment?'}
      description={kind === 'Goods'
        ? 'Confirm the seller, goods, amount, hub and payment evidence.'
        : 'Confirm the service provider, work received, amount, hub and payment evidence.'}
      impact={`${kind} · ${counterparty || 'No payee'}${vendorPhone ? ` · ${vendorPhone}` : ''} · ${money(totalOutgoing, currency)} paid (${money(netAmount, currency)} before VAT + ${money(vatAmount, currency)} input VAT) · ${new Date(purchaseDate).toLocaleString()} · ${method} · ${reference || 'cash reference generated'}`}
      phrase="CONFIRM"
      confirmLabel={saving ? 'Recording…' : 'Record purchase'}
    />
    <ConfirmDialog
      open={duplicateConfirm}
      onClose={() => setDuplicateConfirm(false)}
      onConfirm={() => void save(true)}
      title="Record the same purchase again?"
      description="This matches the purchase recorded immediately before it. Confirm only when this is a separate, intentional payment."
      impact={`${duplicateReference ?? 'Matching recent purchase'} · ${kind} · ${counterparty || 'No payee'} · ${money(totalOutgoing, currency)} · ${branch} · ${method}`}
      phrase="RECORD"
      confirmLabel={saving ? 'Recording…' : 'Record separate purchase'}
    />
  </>
}

export default function PurchasesPage() {
  const location = useLocation()
  const raw = location.pathname.split('/')[2] || 'goods'
  const section: PurchaseSection = raw === 'services' || raw === 'payments' ? raw : 'goods'
  const { purchaseOrders } = useBusinessOperations()
  const { transactions } = useOperations()
  const { hasPermission } = useAuth()
  const { branch: appBranch, canSwitchBranch } = useApp()
  const [query, setQuery] = useState('')
  const [branch, setBranch] = useState('All')
  const [method, setMethod] = useState('All')
  const [newOpen, setNewOpen] = useState(false)

  const moneyOut = useMemo(() => transactions.filter((item) => item.direction === 'Debit' && ['Purchase', 'Expense'].includes(item.category)), [transactions])
  const boughtLines = useMemo(() => purchaseOrders.flatMap((order) => order.lines.map((line) => {
    const purchaseKind = order.purchaseKind
      ?? (order.note.startsWith('Goods:')
        ? 'Goods'
        : order.note.startsWith('Service:')
          ? 'Service'
          : 'Running cost')
    return {
      order:order.id,
      provider:order.supplierName,
      branch:order.branch,
      currency:order.currency,
      date:order.issuedAt,
      status:order.status,
      purchaseKind,
      ...line,
    }
  })), [purchaseOrders])

  const goods = useMemo(() => boughtLines.filter((item) => item.purchaseKind === 'Goods'), [boughtLines])
  const services = useMemo(() => boughtLines.filter((item) => item.purchaseKind === 'Service'), [boughtLines])
  const selectedLines = section === 'services' ? services : goods
  const normalizedQuery = query.trim().toLowerCase()
  const visibleLines = useMemo(() => selectedLines.filter((item) => (
    `${item.itemName} ${item.description} ${item.provider} ${item.order}`.toLowerCase().includes(normalizedQuery)
    && (branch === 'All' || item.branch === branch)
  )), [branch, normalizedQuery, selectedLines])
  const visiblePayments = useMemo(() => moneyOut.filter((item) => (
    `${item.id} ${item.counterparty} ${item.reference} ${item.description}`.toLowerCase().includes(normalizedQuery)
    && (branch === 'All' || item.branch === branch)
    && (method === 'All' || item.paymentMethod === method)
  )), [branch, method, moneyOut, normalizedQuery])

  const paymentPages = usePagination(visiblePayments, 10, `${query}-${branch}-${method}`)
  const linePages = usePagination(visibleLines, 10, `${section}-${query}-${branch}`)
  const exportRows = section === 'payments'
    ? visiblePayments.map((item) => ({ ...item }))
    : visibleLines.map((item) => ({
      Purchase:item.order,
      Type:item.purchaseKind,
      Description:item.description,
      Provider:item.provider,
      Branch:item.branch,
      Quantity:item.quantity,
      Unit:item.unit,
      UnitPrice:item.unitPrice,
      Currency:item.currency,
      Amount:item.quantity * item.unitPrice,
      Status:item.status,
      Date:item.date,
    }))

  const clearFilters = () => { setQuery(''); setBranch('All'); setMethod('All') }
  const purchaseKind: PurchaseKind = section === 'services' ? 'Service' : 'Goods'
  const pageTitle = section === 'goods'
    ? 'Goods purchased by the company'
    : section === 'services'
      ? 'Services purchased by the company'
      : 'Purchase payment history'
  const pageDescription = section === 'goods'
    ? 'Record physical goods purchased for company use. Each entry stays linked to its payment and reporting trail.'
    : section === 'services'
      ? 'Record completed services and provider payments separately from physical goods.'
      : 'Review payments posted from both goods and service purchases without changing their original classification.'
  const createLabel = section === 'goods' ? 'Record goods' : 'Record service'
  const registerSummary = section === 'goods'
    ? {
        eyebrow:'Goods register',
        title:'Physical goods only',
        description:'This list contains only physical items purchased by the company.',
        partyLabel:'Sellers',
        icon:Boxes,
      }
    : {
        eyebrow:'Service register',
        title:'Services only',
        description:'This list contains only services provided to the company.',
        partyLabel:'Providers',
        icon:BriefcaseBusiness,
      }
  const registerProviders = new Set(selectedLines.map((item) => item.provider)).size
  const registerHubs = new Set(selectedLines.map((item) => item.branch)).size

  return <>
    <PageHeader
      eyebrow="Purchases"
      title={pageTitle}
      description={pageDescription}
      actions={<>
        <ExportMenu filename={`purchases-${section}`} rows={exportRows}/>
        {section !== 'payments' && hasPermission('purchases:manage')
          ? <Button variant="primary" onClick={() => setNewOpen(true)}><ArrowUpFromLine size={15}/>{createLabel}</Button>
          : null}
      </>}
    />
    {section === 'payments'
      ? <div className="mini-stat-grid three">
          {[
            { label:'Goods', value:String(goods.length), meta:'Goods purchases', icon:Boxes },
            { label:'Services', value:String(services.length), meta:'Service purchases', icon:BriefcaseBusiness },
            { label:'Payments', value:String(moneyOut.length), meta:'Money spent', icon:WalletCards },
          ].map((item) => { const Icon = item.icon; return <Card className="mini-stat" key={item.label}><div className="mini-stat-head"><span>{item.label}</span><Icon size={15}/></div><strong>{item.value}</strong><small>{item.meta}</small></Card> })}
        </div>
      : <section className={`purchase-register-overview purchase-register-overview-${section}`} aria-label={`${registerSummary.title} summary`}>
          <div className="purchase-register-identity">
            <span className="purchase-register-icon"><registerSummary.icon size={22}/></span>
            <div>
              <small>{registerSummary.eyebrow}</small>
              <h2>{registerSummary.title}</h2>
              <p>{registerSummary.description}</p>
            </div>
          </div>
          <dl className="purchase-register-facts">
            <div><dt>Records</dt><dd>{selectedLines.length}</dd></div>
            <div><dt>{registerSummary.partyLabel}</dt><dd>{registerProviders}</dd></div>
            <div><dt>Hubs</dt><dd>{registerHubs}</dd></div>
          </dl>
        </section>}
    <FilterBar searchValue={query} onSearchChange={setQuery} searchPlaceholder={section === 'goods'
      ? 'Search goods, seller or purchase number…'
      : section === 'services'
        ? 'Search service, provider or purchase number…'
        : 'Search payment, provider or reference…'} selects={[
      ...(canSwitchBranch && appBranch === 'all' ? [{label:'Hub',value:branch,onChange:setBranch,options:['All','Manchester','Lagos','Guangzhou']}] : []),
      ...(section === 'payments' ? [{label:'Payment method',value:method,onChange:setMethod,options:['All',...methods]}] : []),
    ]} onClear={clearFilters}/>

    {section === 'payments' ? <Card className="data-card purchase-ledger-card">
      {visiblePayments.length ? <div className="table-scroll"><table className="data-table"><thead><tr><th>Payment</th><th>Paid to / reason</th><th>Amount</th><th>Method</th><th>Hub</th><th>Status</th></tr></thead><tbody>
        {paymentPages.pageItems.map((item) => <tr key={item.id}><td><span className="table-id">{item.id}</span><small className="block text-slate-400">{item.occurredAt}</small></td><td><strong className="block text-slate-700">{item.counterparty}</strong><small className="text-slate-400">{item.description}</small></td><td className="table-amount">{money(item.amount, item.currency)}</td><td>{item.paymentMethod}<small className="block text-slate-400">{item.reference}</small></td><td>{item.branch}</td><td><StatusPill tone={item.status === 'Cleared' ? 'green' : 'amber'}>{item.status}</StatusPill></td></tr>)}
      </tbody></table></div> :
        <EmptyState icon={<WalletCards size={20}/>} eyebrow="Payment register ready" title="No purchase payments match" description="Clear the filters, or record a purchase from the Goods or Services page."/>
      }
      <Pagination page={paymentPages.page} pageSize={paymentPages.pageSize} total={visiblePayments.length} onPageChange={paymentPages.setPage} onPageSizeChange={paymentPages.setPageSize} noun="purchase payments"/>
    </Card> : <Card className="data-card purchase-ledger-card">
      {visibleLines.length ? <div className="table-scroll"><table className="data-table"><thead><tr><th>{section === 'goods' ? 'Goods' : 'Service'}</th><th>{section === 'goods' ? 'Seller / vendor' : 'Service provider'}</th><th>Quantity</th><th>Amount</th><th>Hub</th><th>Purchase</th><th>Status</th></tr></thead><tbody>
        {linePages.pageItems.map((item) => <tr key={item.id}><td><strong className="block text-slate-700">{item.description.replace(/^(Goods|Service|Running cost):\s*/i, '')}</strong></td><td>{item.provider}</td><td>{item.quantity} {item.unit}</td><td className="table-amount">{money(item.quantity * item.unitPrice, item.currency)}</td><td>{item.branch}</td><td><span className="table-id">{item.order}</span><small className="block text-slate-400">{item.date}</small></td><td><StatusPill>{item.status}</StatusPill></td></tr>)}
      </tbody></table></div> :
        <EmptyState icon={section === 'goods' ? <Boxes size={20}/> : <BriefcaseBusiness size={20}/>} eyebrow={`${section === 'goods' ? 'Goods' : 'Services'} register ready`} title={`No ${section === 'goods' ? 'goods' : 'services'} match`} description={`Clear the filters or ${section === 'goods' ? 'record the first goods purchase' : 'record the first service purchase'}.`} action={hasPermission('purchases:manage') ? <Button variant="primary" onClick={() => setNewOpen(true)}>{createLabel}</Button> : undefined}/>
      }
      <Pagination page={linePages.page} pageSize={linePages.pageSize} total={visibleLines.length} onPageChange={linePages.setPage} onPageSizeChange={linePages.setPageSize} noun={section === 'goods' ? 'goods records' : 'service records'}/>
    </Card>}
    {section !== 'payments' ? <PurchaseDrawer open={newOpen} onClose={() => setNewOpen(false)} kind={purchaseKind}/> : null}
  </>
}
