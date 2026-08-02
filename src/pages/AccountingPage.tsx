import { BadgeCheck, BookOpenText, Building2, CircleAlert, FileCheck2, Landmark, RefreshCw, Scale, Search, WalletCards } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Button, Card, EmptyState, ExportMenu, PageHeader, Pagination, SectionHeader, StatusPill } from '../components/ui'
import { useApp } from '../context/AppContext'
import { useBusinessOperations } from '../context/BusinessOperationsContext'
import { useExchangeRates } from '../context/ExchangeRateContext'
import { useOperations } from '../context/OperationsContext'
import { usePagination } from '../hooks/usePagination'
import { buildAccountingModel } from '../lib/accounting'
import { money } from '../lib/format'

type AccountingSection = 'accounts' | 'journals' | 'trial-balance' | 'suppliers'

const sectionText: Record<AccountingSection, { title:string; description:string }> = {
  accounts:{ title:'Accounts built from current app records', description:'See what each live invoice, payment and company cost has added to the accounts.' },
  journals:{ title:'Automatic accounting journals', description:'Every posted invoice and cleared money record creates an equal debit and credit entry.' },
  'trial-balance':{ title:'Trial balance', description:'Check that all posted debits and credits still match after every app change.' },
  suppliers:{ title:'Supplier bills and purchase orders', description:'Review supplier balances and orders without mixing them into customer payments.' },
}

function branchMatches(value: string, branch: ReturnType<typeof useApp>['branch']) {
  if (branch === 'all' || value === 'All branches') return true
  return value.toLowerCase().startsWith(branch === 'guangzhou' ? 'guangzhou' : branch)
}

export default function AccountingPage() {
  const location = useLocation()
  const { branch, currency } = useApp()
  const { convert, snapshot, refresh, refreshing } = useExchangeRates()
  const { invoices, transactions } = useOperations()
  const { suppliers, purchaseOrders } = useBusinessOperations()
  const [query, setQuery] = useState('')
  const rawSection = location.pathname.split('/')[2] || 'accounts'
  const section = (['accounts', 'journals', 'trial-balance', 'suppliers'].includes(rawSection) ? rawSection : 'accounts') as AccountingSection
  const model = useMemo(() => buildAccountingModel({ invoices, transactions, branch, currency, convert }), [branch, convert, currency, invoices, transactions])

  const visibleAccounts = model.accounts.filter((account) => `${account.code} ${account.name} ${account.type}`.toLowerCase().includes(query.toLowerCase()))
  const visibleJournals = model.journals.filter((journal) => `${journal.id} ${journal.reference} ${journal.description} ${journal.branch} ${journal.source}`.toLowerCase().includes(query.toLowerCase()))
  const visibleSuppliers = suppliers.filter((supplier) => branchMatches(supplier.branch, branch) && `${supplier.id} ${supplier.name} ${supplier.contactName} ${supplier.category}`.toLowerCase().includes(query.toLowerCase()))
  const visibleOrders = purchaseOrders.filter((order) => branchMatches(order.branch, branch) && `${order.id} ${order.supplierName} ${order.status} ${order.category}`.toLowerCase().includes(query.toLowerCase()))
  const accountPages = usePagination(visibleAccounts, 10, `${query}-${branch}-${currency}-accounts`)
  const journalPages = usePagination(visibleJournals, 10, `${query}-${branch}-${currency}-journals`)
  const supplierPages = usePagination(visibleSuppliers, 10, `${query}-${branch}-suppliers`)
  const orderPages = usePagination(visibleOrders, 10, `${query}-${branch}-orders`)

  const supplierBalance = visibleSuppliers.reduce((sum, supplier) => sum + convert(supplier.openBalance, supplier.currency, currency), 0)
  const ordersWaiting = visibleOrders.filter((order) => ['Draft', 'Pending approval', 'Approved', 'Part received'].includes(order.status))
  const ordersWaitingValue = ordersWaiting.reduce((sum, order) => sum + convert(order.total, order.currency, currency), 0)
  const accountGroups = (['Asset', 'Liability', 'Revenue', 'Expense'] as const).map((type) => {
    const accounts = model.accounts.filter((account) => account.type === type)
    return { type, count:accounts.length, amount:accounts.reduce((sum, account) => sum + account.balance, 0) }
  })

  const exportRows = section === 'accounts'
    ? visibleAccounts.map((account) => ({ Code:account.code, Account:account.name, Type:account.type, Debits:account.debit, Credits:account.credit, Balance:account.balance, Currency:currency, Entries:account.entries }))
    : section === 'journals'
      ? visibleJournals.flatMap((journal) => journal.lines.map((line) => ({ Journal:journal.id, Date:journal.date, Reference:journal.reference, Source:journal.source, Branch:journal.branch, Description:journal.description, AccountCode:line.accountCode, Account:line.accountName, Debit:line.debit, Credit:line.credit, Currency:currency, Status:journal.status })))
      : section === 'trial-balance'
        ? visibleAccounts.map((account) => ({ Code:account.code, Account:account.name, Type:account.type, DebitBalance:account.debitBalance, CreditBalance:account.creditBalance, Currency:currency }))
        : visibleOrders.map((order) => ({ PurchaseOrder:order.id, Supplier:order.supplierName, Branch:order.branch, Category:order.category, Amount:order.total, Currency:order.currency, Status:order.status, Issued:order.issuedAt, Expected:order.expectedAt, RequestedBy:order.requestedBy, ApprovedBy:order.approvedBy ?? '' }))

  const pageStats = section === 'suppliers'
    ? [
        { label:`Supplier balances · ${currency}`, value:money(supplierBalance, currency, true), meta:`${visibleSuppliers.filter((supplier) => supplier.openBalance > 0).length} suppliers have a balance`, icon:WalletCards },
        { label:'Open purchase orders', value:String(ordersWaiting.length), meta:money(ordersWaitingValue, currency, true), icon:BookOpenText },
        { label:'Suppliers', value:String(visibleSuppliers.length), meta:'Current branch view', icon:Building2 },
      ]
    : [
        { label:`Cash and bank · ${currency}`, value:money(model.cashBalance, currency, true), meta:'From cleared payments and costs', icon:Landmark },
        { label:`Client balances · ${currency}`, value:money(model.receivables, currency, true), meta:'Invoices less recorded payments', icon:WalletCards },
        { label:`Revenue · ${currency}`, value:money(model.revenue, currency, true), meta:'Posted customer invoices', icon:FileCheck2 },
        { label:`Costs · ${currency}`, value:money(model.expenses, currency, true), meta:'Purchases and running expenses', icon:Scale },
      ]

  return <>
    <PageHeader eyebrow="Accounting" title={sectionText[section].title} description={sectionText[section].description} actions={<><ExportMenu filename={`accounting-${section}`} rows={exportRows}/><Button size="sm" loading={refreshing} onClick={() => void refresh()}><RefreshCw size={14}/>Refresh rates</Button></>} />
    <div className="accounting-live-strip">
      <BadgeCheck size={18}/>
      <div><strong>Connected to the current app data</strong><span>Invoices, receipts and credit or debit records update these figures automatically. Display currency: {currency}.</span></div>
      <StatusPill tone={snapshot ? 'green' : 'red'}>{snapshot ? 'Live exchange rates' : 'Rates unavailable'}</StatusPill>
    </div>
    <div className={`mini-stat-grid ${pageStats.length === 3 ? 'three' : ''}`}>{pageStats.map((stat) => { const Icon = stat.icon; return <Card className="mini-stat" key={stat.label}><div className="mini-stat-head"><span>{stat.label}</span><Icon size={15}/></div><strong>{stat.value}</strong><small>{stat.meta}</small></Card> })}</div>

    {section === 'accounts' && <>
      <Card className="mb-3.5"><SectionHeader title="Account groups" description="Only accounts used by the current records are shown"/><div className="account-groups accounting-groups-live">{accountGroups.map((group) => <div className={`account-group account-${group.type.toLowerCase()}`} key={group.type}><span>{group.type}</span><strong>{money(group.amount, currency, true)}</strong><small>{group.count} account{group.count === 1 ? '' : 's'}</small></div>)}</div></Card>
      <div className="toolbar"><div className="search-field"><Search size={15}/><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Find an account…"/></div></div>
      {visibleAccounts.length ? <Card className="data-card"><div className="table-scroll"><table className="data-table"><thead><tr><th>Account</th><th>Type</th><th>Posted debits</th><th>Posted credits</th><th>Current balance</th><th>Entries</th></tr></thead><tbody>{accountPages.pageItems.map((account) => <tr key={account.code}><td><span className="table-id">{account.code}</span><strong className="ml-2 text-slate-700">{account.name}</strong></td><td>{account.type}</td><td className="table-amount">{money(account.debit, currency)}</td><td className="table-amount">{money(account.credit, currency)}</td><td className="table-amount">{money(account.balance, currency)}</td><td>{account.entries}</td></tr>)}</tbody></table></div><Pagination page={accountPages.page} pageSize={accountPages.pageSize} total={visibleAccounts.length} onPageChange={accountPages.setPage} onPageSizeChange={accountPages.setPageSize} noun="accounts"/></Card> : <Card><EmptyState icon={<BookOpenText size={21}/>} eyebrow="Accounts ready" title="No accounts match" description="Clear the search to see the accounts created from current app records."/></Card>}
    </>}

    {section === 'journals' && <>
      <div className="toolbar"><div className="search-field"><Search size={15}/><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Journal, invoice, transaction or description…"/></div></div>
      {visibleJournals.length ? <Card className="data-card"><div className="table-scroll"><table className="data-table"><thead><tr><th>Journal</th><th>Source</th><th>Description</th><th>Debit side</th><th>Credit side</th><th>Amount</th><th>Status</th></tr></thead><tbody>{journalPages.pageItems.map((journal) => { const debit = journal.lines.find((line) => line.debit > 0); const credit = journal.lines.find((line) => line.credit > 0); const amount = journal.lines.reduce((sum, line) => sum + line.debit, 0); return <tr key={journal.id}><td><span className="table-id">{journal.id}</span><small className="block text-slate-400">{journal.date}</small></td><td>{journal.source}<small className="block text-slate-400">{journal.reference}</small></td><td><strong className="block text-slate-700">{journal.description}</strong><small className="text-slate-400">{journal.branch}</small></td><td>{debit?.accountCode} · {debit?.accountName}</td><td>{credit?.accountCode} · {credit?.accountName}</td><td className="table-amount">{money(amount, currency)}</td><td><StatusPill tone="green">{journal.status}</StatusPill></td></tr> })}</tbody></table></div><Pagination page={journalPages.page} pageSize={journalPages.pageSize} total={visibleJournals.length} onPageChange={journalPages.setPage} onPageSizeChange={journalPages.setPageSize} noun="journals"/></Card> : <Card><EmptyState icon={<BookOpenText size={21}/>} eyebrow={model.journals.length ? 'No search results':'Journal workspace ready'} title={model.journals.length ? 'No journals match':'No journal entries yet'} description={model.journals.length ? 'Clear the search or use an invoice, transaction or description.':'Posted invoices and cleared money records will create balanced journals automatically.'}/></Card>}
    </>}

    {section === 'trial-balance' && <>
      <Card className={`balance-banner ${model.balanced ? '' : 'balance-banner-warning'}`}><div className="balance-banner-icon">{model.balanced ? <BadgeCheck size={21}/> : <CircleAlert size={21}/>}</div><div className="balance-banner-copy"><h2>{model.balanced ? 'Trial balance matches' : 'Trial balance needs checking'}</h2><p>{model.journals.length} automatic journals · current {currency} reporting view</p></div><div className="balance-sums"><div><span>Total debits</span><strong>{money(model.totalDebits, currency)}</strong></div><div><span>Total credits</span><strong>{money(model.totalCredits, currency)}</strong></div></div><StatusPill tone={model.balanced ? 'green' : 'red'}>{model.balanced ? 'Balanced' : 'Check'}</StatusPill></Card>
      <div className="toolbar"><div className="search-field"><Search size={15}/><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Find an account in the trial balance…"/></div></div>
      {visibleAccounts.length ? <Card className="data-card"><div className="table-scroll"><table className="data-table"><thead><tr><th>Code</th><th>Account</th><th>Type</th><th>Debit balance</th><th>Credit balance</th></tr></thead><tbody>{accountPages.pageItems.map((account) => <tr key={account.code}><td><span className="table-id">{account.code}</span></td><td><strong className="text-slate-700">{account.name}</strong></td><td>{account.type}</td><td className="table-amount">{account.debitBalance ? money(account.debitBalance, currency) : '—'}</td><td className="table-amount">{account.creditBalance ? money(account.creditBalance, currency) : '—'}</td></tr>)}</tbody><tfoot><tr><td colSpan={3}><strong>Trial balance total</strong></td><td className="table-amount">{money(model.totalDebits, currency)}</td><td className="table-amount">{money(model.totalCredits, currency)}</td></tr></tfoot></table></div><Pagination page={accountPages.page} pageSize={accountPages.pageSize} total={visibleAccounts.length} onPageChange={accountPages.setPage} onPageSizeChange={accountPages.setPageSize} noun="accounts"/></Card> : <Card><EmptyState icon={<Scale size={21}/>} eyebrow="Trial balance ready" title="No accounts match" description="Clear the account search to review the current debit and credit balances."/></Card>}
    </>}

    {section === 'suppliers' && <div className="accounting-supplier-grid">
      <Card className="data-card"><SectionHeader title="Supplier balances" description="Contact and balance view from the supplier list"/>{visibleSuppliers.length ? <><div className="table-scroll"><table className="data-table"><thead><tr><th>Supplier</th><th>Service</th><th>Branch</th><th>Open balance</th></tr></thead><tbody>{supplierPages.pageItems.map((supplier) => <tr key={supplier.id}><td><span className="table-id">{supplier.id}</span><strong className="block text-slate-700">{supplier.name}</strong><small className="text-slate-400">{supplier.contactName}</small></td><td>{supplier.category}</td><td>{supplier.branch}</td><td className="table-amount">{money(supplier.openBalance, supplier.currency)}</td></tr>)}</tbody></table></div><Pagination page={supplierPages.page} pageSize={supplierPages.pageSize} total={visibleSuppliers.length} onPageChange={supplierPages.setPage} onPageSizeChange={supplierPages.setPageSize} noun="suppliers"/></> : <EmptyState compact icon={<Building2 size={19}/>} eyebrow="Supplier ledger ready" title="No suppliers match" description="Add a supplier or clear the search to build this balance view."/>}</Card>
      <Card className="data-card"><SectionHeader title="Purchase orders" description="Orders waiting, approved or received"/>{visibleOrders.length ? <><div className="table-scroll"><table className="data-table"><thead><tr><th>Order</th><th>Supplier</th><th>Amount</th><th>Status</th></tr></thead><tbody>{orderPages.pageItems.map((order) => <tr key={order.id}><td><span className="table-id">{order.id}</span><small className="block text-slate-400">{order.issuedAt}</small></td><td><strong className="text-slate-700">{order.supplierName}</strong><small className="block text-slate-400">{order.branch}</small></td><td className="table-amount">{money(order.total, order.currency)}</td><td><StatusPill tone={order.status === 'Received' ? 'green' : order.status === 'Cancelled' ? 'red' : order.status === 'Pending approval' ? 'amber' : 'blue'}>{order.status}</StatusPill></td></tr>)}</tbody></table></div><Pagination page={orderPages.page} pageSize={orderPages.pageSize} total={visibleOrders.length} onPageChange={orderPages.setPage} onPageSizeChange={orderPages.setPageSize} noun="orders"/></> : <EmptyState compact icon={<WalletCards size={19}/>} eyebrow="Purchasing ready" title="No purchase orders match" description="Supplier orders will appear here after the first purchase is recorded."/>}</Card>
    </div>}

    <div className="accounting-note"><CircleAlert size={15}/><span>These are management accounts from the dashboard records. Final tax and statutory accounts still need the approved accounting process.</span></div>
  </>
}
