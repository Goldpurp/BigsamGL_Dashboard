import { BadgeCheck, BookOpenText, Building2, CalendarDays, CircleAlert, CircleHelp, FileCheck2, Landmark, LockKeyhole, RefreshCw, Scale, Search, TrendingUp, WalletCards } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Button, Card, EmptyState, ExportMenu, PageHeader, Pagination, SectionHeader, StatusPill } from '../components/ui'
import { useApp } from '../context/AppContext'
import { useBusinessOperations } from '../context/BusinessOperationsContext'
import { useExchangeRates } from '../context/ExchangeRateContext'
import { useOperations } from '../context/OperationsContext'
import { usePagination } from '../hooks/usePagination'
import { getAccountingJournals, getTrialBalance, getVatReturn, type AccountingJournalItem, type TrialBalanceReport, type VatReturnReport } from '../lib/accounting-api'
import { accountingDateKey, buildAccountingModel } from '../lib/accounting'
import { userFacingError } from '../lib/api-client'
import { branchName } from '../lib/branch-scope'
import { isOpaqueIdentifier, money, visibleRecordReference } from '../lib/format'

type AccountingSection = 'accounts' | 'journals' | 'trial-balance' | 'vat-return' | 'suppliers'

const sectionText: Record<AccountingSection, { title:string; description:string }> = {
  accounts:{ title:'Account totals from current records', description:'See how invoices, payments and company costs affect each account.' },
  journals:{ title:'Money movement records', description:'A simple list of invoices, payments, purchases and the account used for each one.' },
  'trial-balance':{ title:'Debit and credit balance check', description:'Check that total debits and total credits are equal.' },
  'vat-return':{ title:'UK VAT summary', description:'See the VAT collected and paid for the dates you choose.' },
  suppliers:{ title:'Supplier balances and purchase orders', description:'See what the company owes suppliers and which orders are still open.' },
}

const accountTypeLabel = (type: string) => ({
  Asset: 'Assets',
  Liability: 'Money owed',
  Equity: 'Owner funds',
  Revenue: 'Sales income',
  Expense: 'Company costs',
}[type] ?? type)

const accountPlainName = (code: string, fallback: string) => ({
  '1000':'Cash',
  '1010':'Bank',
  '1020':'Card',
  '1100':'Customer balance',
  '2000':'Company loan',
  '2100':'Customer credit',
  '3000':'Owner funds',
  '4000':'Shipping income',
  '4100':'Other income',
  '5000':'Purchase costs',
  '5200':'Running costs',
}[code] ?? fallback)

const accountPurpose = (code: string) => ({
  '1000':'Cash received or paid',
  '1010':'Bank transfers received or paid',
  '1020':'Card payments awaiting settlement',
  '1100':'Amounts customers still owe',
  '2000':'Loans owed by the company',
  '2100':'Credit available to customers',
  '3000':'Funds introduced by the owner',
  '4000':'Income from shipping services',
  '4100':'Income outside shipping sales',
  '5000':'Goods and shipping purchases',
  '5200':'Day-to-day business costs',
}[code] ?? 'Accounting balance')

type JournalDisplayLine = { accountCode: string; accountName: string; debit: number; credit: number }

function journalAccountLabel(lines: JournalDisplayLine[], source: string) {
  const findAccount = (codes: string[]) => lines.find((line) => codes.includes(line.accountCode))
  const moneyAccount = findAccount(['1000', '1010', '1020'])
  if (moneyAccount) return accountPlainName(moneyAccount.accountCode, moneyAccount.accountName)

  const sourceName = source.toLowerCase()
  const mainAccount = sourceName.includes('invoice')
    ? findAccount(['1100'])
    : sourceName.includes('purchase') || sourceName.includes('cost')
      ? findAccount(['5000', '5200'])
      : sourceName.includes('income')
        ? findAccount(['4000', '4100'])
        : findAccount(['1100', '2100', '4000', '4100', '5000', '5200', '2000', '3000']) ?? lines[0]

  return mainAccount ? accountPlainName(mainAccount.accountCode, mainAccount.accountName) : source
}

const journalDescriptionLabel = (description: string) => description.replace(/^Customer shipment invoice\b/i, 'Invoice')

const journalSourceLabel = (source: string) => ({
  Invoice:'Sales invoice',
  InvoiceCorrection:'Invoice correction',
  CreditNote:'Credit note',
  CreditNoteIssue:'Credit note',
  CreditApplication:'Credit applied',
  Payment:'Customer payment',
  CompanyPurchase:'Company purchase',
  PurchasePayout:'Purchase payment',
  Expense:'Company cost',
  FinancialTransaction:'Direct finance entry',
  Manual:'Manual accounting entry',
  Adjustment:'Accounting adjustment',
  JournalReversal:'Reversal',
  ReceiptVoid:'Voided receipt',
}[source] ?? source.replace(/([a-z])([A-Z])/g, '$1 $2'))

function accountingDateLabel(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('en-GB', {
    day:'2-digit', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit',
  }).format(date).replace(',', ' ·')
}

const vatBoxLabel = (code: string) => ({
  '1':'VAT charged on sales',
  '4':'VAT paid on purchases',
  '5':'VAT to pay or reclaim',
  '6':'Total sales',
  '7':'Total purchases',
}[code] ?? `VAT Box ${code}`)

function branchMatches(value: string, branch: ReturnType<typeof useApp>['branch']) {
  if (branch === 'all' || value === 'All branches') return true
  return value.toLowerCase().startsWith(branch === 'guangzhou' ? 'guangzhou' : branch)
}

export default function AccountingPage() {
  const location = useLocation()
  const { branch, currency } = useApp()
  const { convert, snapshot, refresh, refreshing } = useExchangeRates()
  const { invoices, transactions, receipts, staffMembers } = useOperations()
  const { suppliers, purchaseOrders } = useBusinessOperations()
  const [query, setQuery] = useState('')
  const [journalFrom, setJournalFrom] = useState('')
  const [journalTo, setJournalTo] = useState('')
  const today = new Date().toISOString().slice(0, 10)
  const [reportFrom, setReportFrom] = useState(`${new Date().getFullYear()}-01-01`)
  const [reportTo, setReportTo] = useState(today)
  const [vatReturn, setVatReturn] = useState<VatReturnReport | null>(null)
  const [vatLoading, setVatLoading] = useState(false)
  const [vatError, setVatError] = useState('')
  const [trialBalance, setTrialBalance] = useState<TrialBalanceReport | null>(null)
  const [journalItems, setJournalItems] = useState<AccountingJournalItem[]>([])
  const [ledgerLoading, setLedgerLoading] = useState(false)
  const [ledgerError, setLedgerError] = useState('')
  const ledgerRequest = useRef<AbortController | null>(null)
  const rawSection = location.pathname.split('/')[2] || 'accounts'
  const section = (['accounts', 'journals', 'trial-balance', 'vat-return', 'suppliers'].includes(rawSection) ? rawSection : 'accounts') as AccountingSection
  const isLedgerSection = section === 'accounts' || section === 'journals' || section === 'trial-balance'

  const loadLedger = useCallback(async () => {
    ledgerRequest.current?.abort()
    const controller = new AbortController()
    ledgerRequest.current = controller
    setLedgerLoading(true)
    setLedgerError('')
    try {
      const [balance, journals] = await Promise.all([
        getTrialBalance(journalTo || today, currency, controller.signal),
        getAccountingJournals({
          from:journalFrom || undefined,
          to:journalTo || undefined,
          currency,
          signal:controller.signal,
        }),
      ])
      if (controller.signal.aborted) return
      setTrialBalance(balance)
      setJournalItems(journals)
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
      setLedgerError(userFacingError(error))
    } finally {
      if (ledgerRequest.current === controller) setLedgerLoading(false)
    }
  }, [currency, journalFrom, journalTo, today])

  useEffect(() => {
    if (!isLedgerSection) return
    void loadLedger()
    return () => ledgerRequest.current?.abort()
  }, [branch, isLedgerSection, loadLedger])

  const operationalLedger = useMemo(() => {
    const invoiceByTransaction = new Map(receipts.map((receipt) => [receipt.transactionId, receipt.invoiceId]))
    return buildAccountingModel({
      invoices,
      transactions:transactions.map((transaction) => ({
        ...transaction,
        invoiceId:transaction.invoiceId || invoiceByTransaction.get(transaction.id),
      })),
      branch,
      currency,
      convert,
    })
  }, [branch, convert, currency, invoices, receipts, transactions])

  const usingOfficialLedger = Boolean(
    journalItems.length || (trialBalance && (trialBalance.totalDebits !== 0 || trialBalance.totalCredits !== 0)),
  ) || operationalLedger.journals.length === 0

  const accounts = useMemo(() => usingOfficialLedger ? (trialBalance?.accounts ?? [])
    .filter((account) => account.debit !== 0 || account.credit !== 0)
    .map((account) => {
      const debitBalance = Math.max(0, account.balance)
      const creditBalance = Math.max(0, -account.balance)
      const normalBalance = account.type === 'Asset' || account.type === 'Expense'
        ? account.balance
        : -account.balance
      return {
        ...account,
        debitBalance,
        creditBalance,
        balance:normalBalance,
      }
    }) : operationalLedger.accounts, [operationalLedger.accounts, trialBalance, usingOfficialLedger])

  const journals = useMemo(() => usingOfficialLedger ? journalItems.map(({ entry, lines }) => ({
    id:entry.journalNumber,
    date:accountingDateLabel(entry.entryDate),
    dateKey:accountingDateKey(entry.entryDate),
    source:journalSourceLabel(entry.sourceType),
    reference:entry.description.match(/\bBGL[A-Z0-9-]+\b/)?.[0] ?? entry.journalNumber,
    description:entry.description,
    branch:branchName(branch),
    status:entry.status,
    lines:lines.map((line) => ({
      accountCode:line.accountCode,
      accountName:line.accountName,
      debit:line.debit,
      credit:line.credit,
    })),
  })) : operationalLedger.journals.map((journal) => ({
    ...journal,
    dateKey:accountingDateKey(journal.date),
  })), [branch, journalItems, operationalLedger.journals, usingOfficialLedger])

  const accountValues = useMemo(() => {
    const value = (codes: string[]) => accounts
      .filter((account) => codes.includes(account.code))
      .reduce((sum, account) => sum + account.balance, 0)
    return {
      cashBalance:value(['1000', '1010', '1020']),
      receivables:value(['1100']),
      revenue:value(['4000', '4100']),
      expenses:value(['5000', '5200']),
    }
  }, [accounts])

  const visibleAccounts = accounts.filter((account) => `${account.code} ${account.name} ${account.type}`.toLowerCase().includes(query.toLowerCase()))
  const visibleJournals = journals.filter((journal) => {
    const searchText = `${journal.id} ${journal.reference} ${journal.description} ${journal.branch} ${journal.source} ${journal.lines.map((line) => `${line.accountCode} ${line.accountName}`).join(' ')}`.toLowerCase()
    const inDateRange = (!journalFrom || journal.dateKey >= journalFrom) && (!journalTo || journal.dateKey <= journalTo)
    return inDateRange && searchText.includes(query.toLowerCase())
  })
  const visibleSuppliers = suppliers
    .filter((supplier) => branchMatches(supplier.branch, branch) && `${supplier.reference ?? ''} ${supplier.name} ${supplier.contactName} ${supplier.category}`.toLowerCase().includes(query.toLowerCase()))
    .map((supplier) => ({ ...supplier, id:supplier.reference || visibleRecordReference(supplier.id,'Supplier') }))
  const visibleOrders = purchaseOrders.filter((order) => branchMatches(order.branch, branch) && `${order.id} ${order.supplierName} ${order.status} ${order.category}`.toLowerCase().includes(query.toLowerCase()))
  const accountPages = usePagination(visibleAccounts, 10, `${query}-${branch}-${currency}-accounts`)
  const journalPages = usePagination(visibleJournals, 10, `${query}-${branch}-${currency}-journals`)
  const supplierPages = usePagination(visibleSuppliers, 10, `${query}-${branch}-suppliers`)
  const orderPages = usePagination(visibleOrders, 10, `${query}-${branch}-orders`)

  const supplierBalance = visibleSuppliers.reduce((sum, supplier) => sum + convert(supplier.openBalance, supplier.currency, currency), 0)
  const ordersWaiting = visibleOrders.filter((order) => ['Draft', 'Pending approval', 'Approved'].includes(order.status))
  const ordersWaitingValue = ordersWaiting.reduce((sum, order) => sum + convert(order.total, order.currency, currency), 0)
  const accountGroups = (['Asset', 'Liability', 'Equity', 'Revenue', 'Expense'] as const).map((type) => {
    const matchingAccounts = accounts.filter((account) => account.type === type)
    return { type, count:matchingAccounts.length, amount:matchingAccounts.reduce((sum, account) => sum + account.balance, 0) }
  }).filter((group) => group.count > 0)
  const totalDebits = usingOfficialLedger ? trialBalance?.totalDebits ?? 0 : operationalLedger.totalDebits
  const totalCredits = usingOfficialLedger ? trialBalance?.totalCredits ?? 0 : operationalLedger.totalCredits
  const ledgerBalanced = Math.abs(totalDebits - totalCredits) < 0.01

  const loadVatReturn = useCallback(async () => {
    if (!reportFrom || !reportTo || reportFrom > reportTo) {
      setVatError('Choose valid dates. The start date cannot be after the end date.')
      setVatReturn(null)
      return
    }
    setVatLoading(true)
    setVatError('')
    try {
      setVatReturn(await getVatReturn(reportFrom, reportTo))
    } catch (error) {
      setVatError(userFacingError(error))
      setVatReturn(null)
    } finally {
      setVatLoading(false)
    }
  }, [reportFrom, reportTo])

  useEffect(() => {
    if (section === 'vat-return') void loadVatReturn()
  }, [branch, loadVatReturn, section])

  const staffName = (value?: string) => {
    if (!value) return ''
    const staff = staffMembers.find((item) => item.apiUserId === value || item.id === value)
    return staff?.name ?? (isOpaqueIdentifier(value) ? 'Staff member' : value)
  }

  const exportRows = section === 'accounts'
    ? visibleAccounts.map((account) => ({ AccountCode:account.code, Account:account.name, Type:account.type, Debits:account.debit, Credits:account.credit, CurrentBalance:account.balance, Currency:currency }))
    : section === 'journals'
      ? visibleJournals.flatMap((journal) => journal.lines.map((line) => ({ Journal:journal.id, Date:journal.date, Reference:journal.reference, Source:journal.source, Hub:journal.branch, Description:journal.description, AccountCode:line.accountCode, Account:line.accountName, Debit:line.debit, Credit:line.credit, Currency:currency, Status:journal.status === 'Posted' ? 'Posted to accounts' : journal.status })))
      : section === 'trial-balance'
        ? visibleAccounts.map((account) => ({ Code:account.code, Account:account.name, Type:account.type, DebitBalance:account.debitBalance, CreditBalance:account.creditBalance, Currency:currency }))
        : section === 'vat-return'
          ? vatReturn ? [vatReturn.box1, vatReturn.box4, vatReturn.box5, vatReturn.box6, vatReturn.box7].map((box) => ({ ReportingFrom:vatReturn.from.slice(0,10), ReportingTo:vatReturn.to.slice(0,10), Scope:vatReturn.scope, Box:box.code, Description:box.label, Amount:box.amount, Currency:vatReturn.currency, Locked:box.isLocked ? 'Yes' : 'No' })) : []
          : visibleOrders.map((order) => ({ PurchaseOrder:order.id, Supplier:order.supplierName, Branch:order.branch, Category:order.category, Amount:order.total, Currency:order.currency, Status:order.status, Issued:order.issuedAt, Expected:order.expectedAt, RequestedBy:staffName(order.requestedBy), ApprovedBy:staffName(order.approvedBy) }))

  const pageStats = section === 'vat-return'
    ? [
        { label:'VAT refund expected from HMRC', value:money(vatReturn?.pendingHmrcTaxRefund ?? 0, 'GBP', true), meta:'Shown when VAT paid is higher than VAT charged', icon:Landmark },
        { label:'Purchases and company costs', value:money(vatReturn?.totalCorporateExpenses ?? 0, 'GBP', true), meta:`${vatReturn?.purchaseCount ?? 0} purchases included`, icon:WalletCards },
        { label:'Sales invoiced', value:money(vatReturn?.totalRevenueEarned ?? 0, 'GBP', true), meta:`${vatReturn?.salesInvoiceCount ?? 0} sales invoices with 0% VAT`, icon:TrendingUp },
      ]
    : section === 'suppliers'
    ? [
        { label:`Amount owed to suppliers · ${currency}`, value:money(supplierBalance, currency, true), meta:`${visibleSuppliers.filter((supplier) => supplier.openBalance > 0).length} suppliers still need payment`, icon:WalletCards },
        { label:'Orders still open', value:String(ordersWaiting.length), meta:money(ordersWaitingValue, currency, true), icon:BookOpenText },
        { label:'Suppliers in this branch', value:String(visibleSuppliers.length), meta:'Current branch only', icon:Building2 },
      ]
    : [
        { label:`Cash and bank total · ${currency}`, value:money(accountValues.cashBalance, currency, true), meta:'Cash, bank and card-clearing balances', icon:Landmark },
        { label:`Customers still owe · ${currency}`, value:money(accountValues.receivables, currency, true), meta:'Invoices less payments posted to those invoices', icon:WalletCards },
        { label:`Income recorded · ${currency}`, value:money(accountValues.revenue, currency, true), meta:'Shipping sales and other recorded income', icon:FileCheck2 },
        { label:`Company costs · ${currency}`, value:money(accountValues.expenses, currency, true), meta:'Purchases and day-to-day costs posted to accounts', icon:Scale },
      ]

  const vatBoxes = vatReturn ? [vatReturn.box1, vatReturn.box4, vatReturn.box5, vatReturn.box6, vatReturn.box7] : []

  return <>
    <PageHeader eyebrow="Accounting" title={sectionText[section].title} description={sectionText[section].description} actions={<><ExportMenu filename={`accounting-${section}-${section === 'vat-return' ? `${reportFrom}-to-${reportTo}` : today}`} rows={exportRows}/><Button size="sm" loading={section === 'vat-return' ? vatLoading : isLedgerSection ? ledgerLoading : refreshing} onClick={() => void (section === 'vat-return' ? loadVatReturn() : isLedgerSection ? loadLedger() : refresh())}><RefreshCw size={14}/>{section === 'vat-return' ? 'Refresh VAT' : isLedgerSection ? 'Refresh accounts' : 'Update exchange rates'}</Button></>} />
    <div className="accounting-live-strip">
      <BadgeCheck size={18}/>
      <div><strong>{isLedgerSection ? usingOfficialLedger ? 'Using the official posted ledger' : 'Using finalised historical app records' : 'Using current app records'}</strong><span>{section === 'vat-return' ? 'UK sales and purchases in GBP update this VAT summary.' : isLedgerSection ? usingOfficialLedger ? `Only ${branchName(branch)} entries in ${currency} are included. Posted entries update these balances automatically.` : `This hub has historical invoices and payments that pre-date its ledger backfill. Their balanced accounting view is shown separately in ${currency}; no hubs are combined.` : `Invoices, receipts, credits and debits update these totals automatically. Totals are shown in ${currency}.`}</span></div>
      <StatusPill tone={section === 'vat-return' ? (vatError ? 'red' : vatReturn ? 'green' : 'blue') : isLedgerSection ? (ledgerError ? 'red' : ledgerLoading ? 'blue' : 'green') : snapshot ? 'green' : 'red'}>
        {section === 'vat-return' ? (vatError ? 'VAT dates unavailable' : vatReturn ? 'VAT dates ready' : 'Loading VAT') : isLedgerSection ? (ledgerError ? 'Accounts unavailable' : ledgerLoading ? 'Loading accounts' : usingOfficialLedger ? 'Official ledger data' : 'Historical accounting view') : snapshot ? 'Current exchange rates' : 'Exchange rates unavailable'}
      </StatusPill>
    </div>
    {isLedgerSection && ledgerError && <div className="accounting-load-error" role="alert"><CircleAlert size={17}/><div><strong>Accounting records could not be loaded</strong><span>{ledgerError}</span></div><Button size="sm" onClick={() => void loadLedger()}><RefreshCw size={13}/>Try again</Button></div>}
    <div className={`mini-stat-grid ${pageStats.length === 3 ? 'three' : ''}`}>{pageStats.map((stat) => { const Icon = stat.icon; return <Card className="mini-stat" key={stat.label}><div className="mini-stat-head"><span>{stat.label}</span><Icon size={15}/></div><strong>{stat.value}</strong><small>{stat.meta}</small></Card> })}</div>

    {section === 'accounts' && <>
      <div className="accounting-simple-guide">
        <CircleHelp size={19}/>
        <div><strong>Accounts are shown in plain business language.</strong><span>Bank, card, cash, customer balances, income and costs are kept separate for this hub. Internal accounting codes are hidden from this screen.</span></div>
      </div>
      <Card className="mb-3.5"><SectionHeader title="Account types" description="Combined current balance for each account category in this hub"/><div className="account-groups accounting-groups-live">{accountGroups.map((group) => <div className={`account-group account-${group.type.toLowerCase()}`} key={group.type}><span>{accountTypeLabel(group.type)}</span><strong>{money(group.amount, currency, true)}</strong><small>Combined balance · {group.count} account{group.count === 1 ? '' : 's'} in use</small></div>)}</div></Card>
      <div className="toolbar"><div className="search-field"><Search size={15}/><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Find an account…"/></div></div>
      <Card className="data-card">{visibleAccounts.length ? <div className="table-scroll"><table className="data-table accounting-account-table"><thead><tr><th>Account</th><th>What it tracks</th><th>Category</th><th>Current balance</th></tr></thead><tbody>{accountPages.pageItems.map((account) => <tr key={account.code}><td><div className="accounting-account-plain"><strong>{accountPlainName(account.code, account.name)}</strong></div></td><td><span className="accounting-account-purpose">{accountPurpose(account.code)}</span></td><td><span className="accounting-type-copy"><b>{accountTypeLabel(account.type)}</b></span></td><td className="table-amount accounting-current-balance"><strong>{money(account.balance, currency)}</strong><small>Current position</small></td></tr>)}</tbody></table></div> : <EmptyState icon={<BookOpenText size={21}/>} eyebrow={ledgerLoading ? 'Loading official ledger' : 'Account list ready'} title={ledgerLoading ? 'Loading accounts…' : 'No accounts match'} description={ledgerLoading ? 'The posted balances for this hub are being prepared.' : 'Clear the search to see accounts used by posted records.'}/>}<Pagination page={accountPages.page} pageSize={accountPages.pageSize} total={visibleAccounts.length} onPageChange={accountPages.setPage} onPageSizeChange={accountPages.setPageSize} noun="accounts"/></Card>
    </>}

    {section === 'journals' && <>
      <div className="toolbar accounting-journal-toolbar">
        <div className="search-field"><Search size={15}/><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search invoice, payment, account or description…"/></div>
        <label className="accounting-date-filter"><span><CalendarDays size={13}/>Start date</span><input type="date" value={journalFrom} max={journalTo || today} onChange={(event) => setJournalFrom(event.target.value)}/></label>
        <label className="accounting-date-filter"><span><CalendarDays size={13}/>End date</span><input type="date" value={journalTo} min={journalFrom || undefined} max={today} onChange={(event) => setJournalTo(event.target.value)}/></label>
        {(journalFrom || journalTo) && <Button variant="ghost" size="sm" onClick={() => { setJournalFrom(''); setJournalTo('') }}>Clear dates</Button>}
      </div>
      <Card className="data-card">{visibleJournals.length ? <div className="table-scroll"><table className="data-table accounting-activity-table"><thead><tr><th>Date</th><th>Reference</th><th>Transaction</th><th>Payment / account</th><th>Amount</th><th>Status</th></tr></thead><tbody>{journalPages.pageItems.map((journal) => { const amount = journal.lines.filter((line) => line.debit > 0).reduce((sum, line) => sum + line.debit, 0); const [recordDate, recordTime] = journal.date.split(' · '); const statusTone = journal.status === 'Reversed' ? 'red' : journal.status === 'Draft' ? 'amber' : 'green'; return <tr key={journal.id}><td><span className="accounting-list-date"><strong>{recordDate}</strong>{recordTime && <small>{recordTime}</small>}</span></td><td><span className="table-id">{journal.reference}</span></td><td><span className="accounting-list-transaction"><strong>{journalDescriptionLabel(journal.description)}</strong><small>{journal.source} · {journal.branch}</small></span></td><td><strong className="accounting-list-account">{journalAccountLabel(journal.lines, journal.source)}</strong></td><td className="table-amount"><strong>{money(amount, currency)}</strong></td><td><StatusPill tone={statusTone}>{journal.status === 'Posted' ? 'Finalised' : journal.status}</StatusPill></td></tr> })}</tbody></table></div> : <EmptyState icon={<BookOpenText size={21}/>} eyebrow={ledgerLoading ? 'Loading records' : journals.length ? 'No search results':'Transaction list ready'} title={ledgerLoading ? 'Loading transactions…' : journals.length ? 'No records match':'No finalised transactions yet'} description={ledgerLoading ? 'The records for this hub are being prepared.' : journals.length ? 'Clear the search or change the dates to return to the complete list.':'Saved invoices, payments and purchases will appear here automatically.'}/>}<Pagination page={journalPages.page} pageSize={journalPages.pageSize} total={visibleJournals.length} onPageChange={journalPages.setPage} onPageSizeChange={journalPages.setPageSize} noun="records"/></Card>
    </>}

    {section === 'trial-balance' && <>
      <Card className={`balance-banner ${ledgerBalanced ? '' : 'balance-banner-warning'}`}><div className="balance-banner-icon">{ledgerBalanced ? <BadgeCheck size={21}/> : <CircleAlert size={21}/>}</div><div className="balance-banner-copy"><h2>{ledgerBalanced ? 'Debits and credits match' : 'Debits and credits do not match'}</h2><p>{usingOfficialLedger ? 'Official posted ledger' : 'Historical balanced accounting view'} for {branchName(branch)} · as at {trialBalance ? new Date(trialBalance.asAt).toLocaleDateString('en-GB') : today} · {currency}</p></div><div className="balance-sums"><div><span>Total debits</span><strong>{money(totalDebits, currency)}</strong></div><div><span>Total credits</span><strong>{money(totalCredits, currency)}</strong></div></div><StatusPill tone={ledgerBalanced ? 'green' : 'red'}>{ledgerBalanced ? 'Matches' : 'Check totals'}</StatusPill></Card>
      <div className="toolbar"><div className="search-field"><Search size={15}/><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Find an account…"/></div></div>
      <Card className="data-card">{visibleAccounts.length ? <div className="table-scroll"><table className="data-table"><thead><tr><th>Account</th><th>What it tracks</th><th>Category</th><th>Total debits</th><th>Total credits</th></tr></thead><tbody>{accountPages.pageItems.map((account) => <tr key={account.code}><td><strong className="text-slate-700">{accountPlainName(account.code, account.name)}</strong></td><td>{accountPurpose(account.code)}</td><td>{accountTypeLabel(account.type)}</td><td className="table-amount">{account.debit ? money(account.debit, currency) : '—'}</td><td className="table-amount">{account.credit ? money(account.credit, currency) : '—'}</td></tr>)}</tbody><tfoot><tr><td colSpan={3}><strong>{usingOfficialLedger ? 'Finalised account total' : 'Historical record total'}</strong></td><td className="table-amount">{money(totalDebits, currency)}</td><td className="table-amount">{money(totalCredits, currency)}</td></tr></tfoot></table></div> : <EmptyState icon={<Scale size={21}/>} eyebrow={ledgerLoading ? 'Loading official ledger' : 'Balance check ready'} title={ledgerLoading ? 'Loading balances…' : 'No accounts match'} description={ledgerLoading ? 'The posted debits and credits are being prepared.' : 'Clear the search to see current debit and credit balances.'}/>}<Pagination page={accountPages.page} pageSize={accountPages.pageSize} total={visibleAccounts.length} onPageChange={accountPages.setPage} onPageSizeChange={accountPages.setPageSize} noun="accounts"/></Card>
    </>}

    {section === 'vat-return' && <>
      <Card className="vat-return-controls">
        <SectionHeader title="Choose VAT dates" description="Only Manchester branch sales and purchases in GBP are included."/>
        <div className="vat-return-window">
          <label className="vat-report-date"><span><CalendarDays size={13}/>Start date</span><input type="date" value={reportFrom} max={reportTo || undefined} onChange={(event) => setReportFrom(event.target.value)}/></label>
          <label className="vat-report-date"><span><CalendarDays size={13}/>End date</span><input type="date" value={reportTo} min={reportFrom || undefined} max={today} onChange={(event) => setReportTo(event.target.value)}/></label>
          <Button size="sm" loading={vatLoading} onClick={() => void loadVatReturn()}><RefreshCw size={14}/>Show VAT summary</Button>
        </div>
      </Card>

      {vatLoading && !vatReturn && <Card className="vat-return-panel"><div className="vat-return-skeleton" aria-label="Loading VAT return"><i/><i/><i/><i/><i/></div></Card>}
      {!vatLoading && vatError && <Card className="vat-return-panel"><EmptyState icon={<CircleAlert size={22}/>} eyebrow="VAT unavailable" title="The VAT summary could not be prepared" description={vatError} action={<Button size="sm" onClick={() => void loadVatReturn()}><RefreshCw size={14}/>Try again</Button>}/></Card>}
      {!vatLoading && !vatError && !vatReturn && <Card className="vat-return-panel"><EmptyState icon={<Landmark size={22}/>} eyebrow="VAT summary ready" title="Choose start and end dates" description="Select the first and last date for this UK VAT summary."/></Card>}
      {!vatLoading && !vatError && vatReturn && !vatReturn.isEligible && <Card className="vat-return-panel"><EmptyState icon={<LockKeyhole size={22}/>} eyebrow="UK VAT only" title="Choose the Manchester GBP view" description={vatReturn.scope}/></Card>}

      {!vatLoading && !vatError && vatReturn?.isEligible && <>
        <Card className="vat-return-panel">
          <SectionHeader title="VAT box totals" description={`${new Date(vatReturn.from).toLocaleDateString('en-GB')} to ${new Date(vatReturn.to).toLocaleDateString('en-GB')}. Box 1 stays at zero because logistics sales have 0% VAT.`}/>
          <div className="vat-box-grid">
            {vatBoxes.map((box) => {
              const isPosition = box.code === '5'
              const isRefund = isPosition && box.amount < 0
              return <article className={`vat-box ${box.isLocked ? 'locked' : ''} ${isRefund ? 'refund' : ''}`} key={box.code}>
                <div className="vat-box-head"><span>Box {box.code}</span>{box.isLocked && <LockKeyhole size={15}/>}</div>
                <strong>{money(isRefund ? Math.abs(box.amount) : box.amount, 'GBP')}</strong>
                <small>{isRefund ? 'VAT refund expected' : vatBoxLabel(box.code)}</small>
              </article>
            })}
          </div>
        </Card>
        <Card className="vat-return-panel">
          <SectionHeader title="What is included" description="Records used for these VAT totals"/>
          <div className="vat-return-outcome">
            <div className="vat-outcome-card"><span>Sales invoices with 0% VAT</span><strong>{vatReturn.salesInvoiceCount}</strong><small>{money(vatReturn.totalRevenueEarned, 'GBP')} total sales shown in Box 6</small></div>
            <div className="vat-outcome-card"><span>Purchases with VAT</span><strong>{vatReturn.purchaseCount}</strong><small>{money(vatReturn.totalCorporateExpenses, 'GBP')} purchases and company costs</small></div>
            <div className="vat-outcome-card refund"><span>VAT refund expected</span><strong>{money(vatReturn.pendingHmrcTaxRefund, 'GBP')}</strong><small>Shown when Box 5 is below zero</small></div>
          </div>
        </Card>
        <div className="vat-return-guidance"><FileCheck2 size={18}/><div><strong>VAT summary built from saved records</strong><span>Box 1 is VAT charged on sales and stays at zero here. Box 4 is VAT paid on purchases. Box 5 is the difference. Box 6 is total UK sales. Box 7 is total UK purchases. Check the records before filing with HMRC.</span></div></div>
      </>}
    </>}

    {section === 'suppliers' && <div className="accounting-supplier-grid">
      <Card className="data-card"><SectionHeader title="Supplier balances" description="Contact details and amount still owed"/>{visibleSuppliers.length ? <div className="table-scroll"><table className="data-table"><thead><tr><th>Supplier</th><th>Service</th><th>Branch</th><th>Amount owed</th></tr></thead><tbody>{supplierPages.pageItems.map((supplier) => <tr key={supplier.id}><td><span className="table-id">{supplier.id}</span><strong className="block text-slate-700">{supplier.name}</strong><small className="text-slate-400">{supplier.contactName}</small></td><td>{supplier.category}</td><td>{supplier.branch}</td><td className="table-amount">{money(supplier.openBalance, supplier.currency)}</td></tr>)}</tbody></table></div> : <EmptyState compact icon={<Building2 size={19}/>} eyebrow="Supplier list ready" title="No suppliers match" description="Add a supplier or clear the search."/>}<Pagination page={supplierPages.page} pageSize={supplierPages.pageSize} total={visibleSuppliers.length} onPageChange={supplierPages.setPage} onPageSizeChange={supplierPages.setPageSize} noun="suppliers"/></Card>
      <Card className="data-card"><SectionHeader title="Purchase orders" description="Orders waiting for approval or already approved"/>{visibleOrders.length ? <div className="table-scroll"><table className="data-table"><thead><tr><th>Order</th><th>Supplier</th><th>Amount</th><th>Status</th></tr></thead><tbody>{orderPages.pageItems.map((order) => <tr key={order.id}><td><span className="table-id">{order.id}</span><small className="block text-slate-400">{order.issuedAt}</small></td><td><strong className="text-slate-700">{order.supplierName}</strong><small className="block text-slate-400">{order.branch}</small></td><td className="table-amount">{money(order.total, order.currency)}</td><td><StatusPill tone={order.status === 'Cancelled' ? 'red' : order.status === 'Pending approval' ? 'amber' : 'blue'}>{order.status}</StatusPill></td></tr>)}</tbody></table></div> : <EmptyState compact icon={<WalletCards size={19}/>} eyebrow="Purchase order list ready" title="No purchase orders match" description="Supplier orders will appear here after the first purchase is saved."/>}<Pagination page={orderPages.page} pageSize={orderPages.pageSize} total={visibleOrders.length} onPageChange={orderPages.setPage} onPageSizeChange={orderPages.setPageSize} noun="orders"/></Card>
    </div>}

    <div className="accounting-note"><CircleAlert size={15}/><span>{isLedgerSection && usingOfficialLedger ? 'These figures come from the official hub ledger.' : isLedgerSection ? 'Historical figures are reconstructed from finalised records until the official ledger backfill is completed.' : 'These totals come from dashboard records.'} Use the approved accountant and filing process for final tax returns and official accounts.</span></div>
  </>
}
