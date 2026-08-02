import { BadgeCheck, CalendarDays, CheckCircle2, ChevronRight, CircleAlert, Download, Gift, Mail, MapPin, Phone, Search, ShieldCheck, Ship, UserPlus, Users } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Avatar, Button, Card, Drawer, EmptyState, ExportMenu, PageHeader, Pagination, SectionHeader, StatusPill } from '../components/ui'
import { useApp } from '../context/AppContext'
import { useOperations } from '../context/OperationsContext'
import { usePagination } from '../hooks/usePagination'
import { findClientMatches, formatPersonName } from '../lib/client-matching'
import { money } from '../lib/format'
import { apiClient } from '../lib/api-client'
import type { ClientHistoryItem, Customer } from '../types'

const historyTypes = ['All','Shipment','Invoice','Payment','Message','Quote','Profile']

interface ApiHistoryRow {
  id:string
  action:string
  entityType:string
  entityId:string
  createdAt:string
  metadata?:string|null
}
interface ApiLoyaltyRow {
  id:string
  points:number
  referredCustomerName?:string|null
  invoiceNumber?:string|null
  description:string
  occurredAt:string
}
interface ClientHistoryPayload {
  audit:{items:ApiHistoryRow[]}
  loyalty:{history:{items:ApiLoyaltyRow[]}}
}

function historyType(row:ApiHistoryRow):ClientHistoryItem['type'] {
  const value=`${row.entityType} ${row.action}`.toLowerCase()
  if(value.includes('invoice'))return 'Invoice'
  if(value.includes('payment')||value.includes('receipt'))return 'Payment'
  if(value.includes('shipment')||value.includes('manifest')||value.includes('cargo'))return 'Shipment'
  if(value.includes('message')||value.includes('email'))return 'Message'
  if(value.includes('quote'))return 'Quote'
  return 'Profile'
}

function clientHistoryRows(customerId:string,payload:ClientHistoryPayload):ClientHistoryItem[]{
  const audit=payload.audit.items.map((row)=>({
    id:row.id,customerId,year:new Date(row.createdAt).getFullYear(),
    date:new Date(row.createdAt).toLocaleString(),type:historyType(row),
    title:row.action.replace(/([a-z])([A-Z])/g,'$1 $2'),
    detail:row.metadata||`${row.entityType} record updated.`,
    reference:row.entityId,
  } satisfies ClientHistoryItem))
  const loyalty=payload.loyalty.history.items.map((row)=>({
    id:`loyalty-${row.id}`,customerId,year:new Date(row.occurredAt).getFullYear(),
    date:new Date(row.occurredAt).toLocaleString(),type:'Profile' as const,
    title:`${row.points.toLocaleString()} loyalty points`,
    detail:row.referredCustomerName
      ? `${row.description} · Referred client: ${row.referredCustomerName}`
      : row.description,
    reference:row.invoiceNumber||row.id,
  }))
  return [...audit,...loyalty].sort((a,b)=>b.year-a.year||b.id.localeCompare(a.id))
}

function percentage(count: number, total: number) {
  return total ? Math.round((count / total) * 100) : 0
}

function ClientDrawer({ customer, onClose }: { customer: Customer | null; onClose: () => void }) {
  const { history, shipments, invoices, customers } = useOperations()
  const [year, setYear] = useState('All')
  const [type, setType] = useState('All')
  const [query, setQuery] = useState('')
  const [visibleHistoryCount, setVisibleHistoryCount] = useState(10)
  const historyLoadMoreRef = useRef<HTMLDivElement | null>(null)
  const historyQuery=useQuery({
    queryKey:['client-history',customer?.id],
    enabled:Boolean(customer?.id),
    queryFn:async()=>{
      const clientId=customer!.id
      const [audit,loyalty]=await Promise.all([
        apiClient.request<ClientHistoryPayload['audit']>(`/api/clients/${clientId}/history?pageSize=100`),
        apiClient.request<ClientHistoryPayload['loyalty']>(`/api/loyalty/customers/${clientId}?pageSize=100`),
      ])
      return clientHistoryRows(clientId,{audit,loyalty})
    },
    staleTime:60_000,
  })
  const fallbackItems = customer ? history.filter((item) => item.customerId === customer.id) : []
  const allItems = historyQuery.data ?? fallbackItems
  const years = [...new Set(allItems.map((item) => item.year))].sort((a, b) => b - a)
  const filtered = allItems.filter((item) => (year === 'All' || item.year === Number(year)) && (type === 'All' || item.type === type) && `${item.title} ${item.detail} ${item.reference}`.toLowerCase().includes(query.toLowerCase()))
  const visibleHistory = filtered.slice(0, visibleHistoryCount)
  const hasMoreHistory = visibleHistory.length < filtered.length

  useEffect(() => {
    setVisibleHistoryCount(10)
  }, [customer?.id, query, type, year])

  useEffect(() => {
    if (!hasMoreHistory) return
    const node = historyLoadMoreRef.current
    if (!node) return
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        setVisibleHistoryCount((count) => Math.min(count + 10, filtered.length))
      }
    }, { rootMargin:'220px 0px', threshold:0.01 })
    observer.observe(node)
    return () => observer.disconnect()
  }, [filtered.length, hasMoreHistory])

  if (!customer) return null
  const receivers = shipments.filter((item) => item.clientIds.includes(customer.id)).map((item) => ({ ...item.receiver, tracking:item.trackingNumber }))
  const referrals = invoices.filter((item) => item.referredByCustomerId === customer.id).map((item) => customers.find((person) => person.id === item.customerId)?.name ?? item.customer)
  const exportRows = filtered.map((item) => ({ Date:item.date, Type:item.type, Title:item.title, Details:item.detail, Reference:item.reference }))

  return <Drawer open onClose={onClose} title={customer.name} description={`${customer.clientNumber || 'Client profile'} · client history and loyalty`} width="xl">
    <div className="contact-detail-shell">
      <section className="contact-detail-hero customer-detail-hero">
        <div className="contact-detail-avatar">{customer.initials}</div>
        <div className="contact-detail-hero-copy">
          <div className="contact-detail-badges">
            <span className="contact-type-pill">Client</span>
            <span className="contact-hub-pill"><MapPin size={13}/>{customer.branch}</span>
          </div>
          <h3>{customer.name}</h3>
          <p>Registered client profile with patronage, referrals and spending history.</p>
        </div>
      </section>

      <div className="contact-detail-stats customer-detail-stats">
        <div className="contact-stat-card"><span>Patronage</span><strong>{customer.shipments}</strong><small>customer shipments</small></div>
        <div className="contact-stat-card"><span>Total spent</span><strong>{money(customer.totalSpend, customer.currency, true)}</strong><small>{customer.currency} records</small></div>
        <div className="contact-stat-card"><span>Referrals</span><strong>{customer.referralCount}</strong><small>{customer.loyaltyPoints} loyalty points</small></div>
        <div className="contact-stat-card"><span>Open balance</span><strong>{money(customer.balance, customer.currency, true)}</strong><small>to be cleared</small></div>
      </div>

      <div className="contact-quick-grid customer-quick-grid">
        <div className="contact-info-card"><span className="contact-info-icon"><Phone size={17}/></span><div><small>Phone number</small><strong>{customer.phone || 'Not supplied'}</strong></div></div>
        <div className="contact-info-card"><span className="contact-info-icon"><Mail size={17}/></span><div><small>Email</small><strong>{customer.email || 'Not supplied'}</strong></div></div>
        <div className="contact-info-card"><span className="contact-info-icon"><CalendarDays size={17}/></span><div><small>Registered</small><strong>{customer.joined}</strong></div></div>
        <div className="contact-info-card"><span className="contact-info-icon"><BadgeCheck size={17}/></span><div><small>Latest patronage</small><strong>{customer.lastPatronage}</strong></div></div>
      </div>

      <div className="contact-safe-note">
        <ShieldCheck size={17}/>
        <div><strong>Client record stays simple</strong><p>This page keeps the client’s contact and loyalty history. Receiver addresses, invoices, payments and shipment details stay in their own records.</p></div>
      </div>
    </div>
    <div className="form-section"><SectionHeader title="Referral loyalty" description={`${customer.referralCount} referral${customer.referralCount === 1 ? '':'s'} and ${customer.loyaltyPoints} loyalty points`}/>{referrals.length ? <div className="side-list">{referrals.slice(0,5).map((name,index)=><div className="side-item" key={`${name}-${index}`}><div className="exception-icon tone-green"><Gift size={15}/></div><div className="side-item-copy"><strong>{name}</strong><span>Referral linked to a customer shipment invoice</span></div></div>)}</div>:<EmptyState compact icon={<Gift size={18}/>} eyebrow="Loyalty ready" title="No referrals linked yet" description="A system-selected referral will appear here after the referred customer completes a shipment."/>}</div>
    {receivers.length > 0 && <div className="form-section"><SectionHeader title="Receiver details" description="Saved with each shipment, not the client profile"/><div className="side-list">{receivers.slice(0,3).map((receiver) => <div className="side-item" key={receiver.tracking}><div className="exception-icon tone-violet"><Ship size={15}/></div><div className="side-item-copy"><strong>{receiver.name} · {receiver.tracking}</strong><span>{receiver.deliveryType} · Invoice {receiver.invoiceNumber}{receiver.address ? ` · ${receiver.address}` : ''}</span></div></div>)}</div></div>}
    <div className="form-section"><div className="flex flex-wrap items-start justify-between gap-3"><SectionHeader title="Patronage history" description={historyQuery.isLoading?'Loading the protected client history…':`${allItems.length} records across ${years.length} years`}/><ExportMenu filename={`${customer.name.replace(/\s+/g,'-').toLowerCase()}-history`} rows={exportRows}/></div>{historyQuery.isError&&<div className="issue-caution mb-3"><CircleAlert size={15}/><p>The live history could not be refreshed. The last available records are shown.</p></div>}<div className="toolbar compact"><div className="search-field"><Search size={14}/><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search the history…"/></div><select className="field-select compact-select" value={year} onChange={(event) => setYear(event.target.value)}><option>All</option>{years.map((item) => <option key={item}>{item}</option>)}</select><select className="field-select compact-select" value={type} onChange={(event) => setType(event.target.value)}>{historyTypes.map((item) => <option key={item}>{item}</option>)}</select></div><div className="timeline">{visibleHistory.map((item: ClientHistoryItem) => <div className="timeline-item" key={item.id}><div className="timeline-marker"/><div className="timeline-copy"><div><StatusPill tone={item.type === 'Payment' ? 'green' : item.type === 'Shipment' ? 'blue' : 'slate'}>{item.type}</StatusPill><span>{item.date}</span></div><strong>{item.title}</strong><p>{item.detail}</p><small>{item.reference}</small></div></div>)}</div>{!historyQuery.isLoading&&filtered.length === 0 && <EmptyState compact icon={<Search size={18}/>} eyebrow={allItems.length ? 'No filter results':'Customer timeline'} title={allItems.length ? 'No history matches':'No patronage history yet'} description={allItems.length ? 'Change the year, record type or search words.':'Shipments, invoices and payments will build this customer timeline automatically.'}/>} {filtered.length > 0 && <div className="timeline-load-status" ref={historyLoadMoreRef}><span>Showing {visibleHistory.length} of {filtered.length} history records</span>{hasMoreHistory ? <Button size="sm" onClick={() => setVisibleHistoryCount((count) => Math.min(count + 10, filtered.length))}>Load more</Button> : <small>End of history</small>}</div>}</div>
  </Drawer>
}

function AddClientDrawer({ open, onClose, onUseExisting }: { open: boolean; onClose: () => void; onUseExisting: (id: string) => void }) {
  const { notify, branch:appBranch } = useApp()
  const { customers, invoices, createCustomer } = useOperations()
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [checkedDifferent, setCheckedDifferent] = useState(false)
  const [reason, setReason] = useState('')
  const assignedHub = appBranch === 'manchester' ? { name:'Manchester',currency:'GBP' as const }:appBranch === 'lagos' ? { name:'Lagos',currency:'NGN' as const }:appBranch === 'guangzhou' ? { name:'Guangzhou',currency:'USD' as const }:null
  const matches = useMemo(() => findClientMatches({ name, phone, email }, customers, invoices).slice(0,3), [customers, email, invoices, name, phone])
  const hasExact = matches.some((match) => match.exactFields.length > 0)
  const hasPossible = matches.some((match) => match.possibleFields.length > 0)
  const required = name.trim().length > 2 && phone.trim().length > 6
  const emailValid = !email.trim() || email.includes('@')
  const canCreate = Boolean(assignedHub && required && emailValid && !hasExact && (!hasPossible || (checkedDifferent && reason.trim().length >= 8)))
  const reset = () => { setName(''); setPhone(''); setEmail(''); setCheckedDifferent(false); setReason('') }
  const close = () => { reset(); onClose() }
  const submit = async () => {
    if (!assignedHub) return
    const result = await createCustomer({ name:formatPersonName(name), phone, email, branch:assignedHub.name, currency:assignedHub.currency, manager:'Assigned automatically', duplicateReviewReason:hasPossible ? reason.trim():undefined })
    if (!result.ok && result.existingId) { notify({ title:'Existing client found', detail:'The matching profile was kept. A duplicate was not created.', tone:'warning' }); onUseExisting(result.existingId); reset(); return }
    if (result.customer) { notify({ title:'Client registered', detail:`${result.customer.name} was created without an invoice or shipment.` }); close() }
  }

  return <Drawer open={open} onClose={close} title="Register a client" description="Add the name, phone number and email when supplied. The added date and hub are automatic." footer={<><Button onClick={close}>Cancel</Button><Button variant="primary" disabled={!canCreate} onClick={submit}><UserPlus size={15}/>Check and register</Button></>} width="lg"><div className="form-section">{assignedHub ? <div className="invoice-number-rule"><ShieldCheck size={17}/><div><strong>{assignedHub.name} hub contact</strong><span>This client will be added only to the current hub. The added date is recorded automatically.</span></div></div>:<div className="shipment-attempt-alert"><CircleAlert size={17}/><div><strong>Choose one hub first</strong><span>Switch from All branches to Manchester, Lagos or Guangzhou before registering a client.</span></div></div>}<div className="form-grid"><div><label className="field-label" htmlFor="client-name">Full name *</label><input className="field-input" id="client-name" value={name} onChange={(event) => { setName(event.target.value); setCheckedDifferent(false) }} onBlur={() => setName(formatPersonName(name))} placeholder="Client name" autoComplete="off"/></div><div><label className="field-label" htmlFor="client-phone">Phone number *</label><input className="field-input" id="client-phone" value={phone} onChange={(event) => { setPhone(event.target.value); setCheckedDifferent(false) }} placeholder="+234…" autoComplete="off"/></div><div className="form-grid-full"><label className="field-label" htmlFor="client-email">Email </label><input className="field-input" id="client-email" type="email" value={email} onChange={(event) => { setEmail(event.target.value); setCheckedDifferent(false) }} placeholder="name@example.com" autoComplete="off"/></div></div>
    {matches.length > 0 ? <div className={`match-panel ${hasExact ? 'exact':'possible'}`}><div className="match-panel-head"><CircleAlert size={17}/><div><strong>{hasExact ? 'This client already exists':'Possible existing client'}</strong><span>{hasExact ? 'A matching name, phone number or email cannot be saved twice.':'Check these suggestions before making another profile.'}</span></div></div>{matches.map((match) => <div className="match-card" key={match.customer.id}><Avatar initials={match.customer.initials} size="sm" tone={match.exactFields.length ? 'amber':'blue'}/><div><strong>{match.customer.name} · {match.customer.clientNumber || 'Saved client'}</strong><span>{match.customer.phone}{match.customer.email ? ` · ${match.customer.email}`:''}</span><small>Matches: {[...match.exactFields,...match.possibleFields.map((field) => `similar ${field}`)].join(', ')}</small></div><Button size="sm" onClick={() => { onUseExisting(match.customer.id); reset() }}>Use this client</Button></div>)}{!hasExact && hasPossible && <div className="match-override"><label><input type="checkbox" checked={checkedDifferent} onChange={(event) => setCheckedDifferent(event.target.checked)}/>I checked the suggested profiles and this is a different person.</label>{checkedDifferent && <><label className="field-label" htmlFor="different-reason">Why is this a different client?</label><textarea id="different-reason" className="field-textarea" value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Add a short reason for the permanent history…"/></>}</div>}</div> : required && emailValid && <div className="match-clear"><CheckCircle2 size={16}/><div><strong>No existing client matched</strong><span>The contact can be registered. No invoice will be created.</span></div></div>}
    <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-[10.5px] leading-4 text-amber-800"><strong>Privacy check:</strong> do not add addresses, passwords, card details or identity documents here. Receiver addresses belong to a shipment.</div><div className="mt-3 flex items-start gap-2 text-[10px] leading-4 text-slate-500"><ShieldCheck size={15} className="mt-0.5 shrink-0"/><span>Exact matches are blocked. A possible match needs a reason before it can be ignored, and that reason should be audited by the API.</span></div></div></Drawer>
}

export default function CustomersPage() {
  const [query, setQuery] = useState('')
  const [addOpen, setAddOpen] = useState(false)
  const { customers } = useOperations()
  const navigate = useNavigate()
  const { customerId } = useParams()
  const selected = customers.find((item) => item.id === customerId) ?? null
  const filtered = useMemo(() => customers.filter((customer) => `${customer.name} ${customer.phone} ${customer.email} ${customer.clientNumber ?? ''} ${customer.joined}`.toLowerCase().includes(query.toLowerCase())), [customers, query])
  const pages = usePagination(filtered, 10, query)
  const emailCount = customers.filter((item) => item.email.trim()).length
  const phoneCount = customers.filter((item) => item.phone.trim()).length
  const referralCount = customers.reduce((sum,item) => sum + item.referralCount, 0)
  const exportRows = filtered.map((item) => ({ ClientNumber:item.clientNumber ?? '', Name:item.name, Phone:item.phone, Email:item.email, Branch:item.branch, Registered:item.joined, Patronage:item.shipments, LastPatronage:item.lastPatronage, Referrals:item.referralCount, LoyaltyPoints:item.loyaltyPoints, TotalSpend:item.totalSpend, Currency:item.currency }))

  return <>
    <PageHeader eyebrow="Clients" title="Client patronage and loyalty history" description="See when each client registered, every shipment patronage, referrals, loyalty points and total spend." actions={<><ExportMenu filename="client-list" rows={exportRows}/><Button variant="primary" onClick={() => setAddOpen(true)}><UserPlus size={15}/>Register client</Button></>}/>
    <div className="mini-stat-grid">{[
      { label:'Registered clients', value:customers.length.toLocaleString(), meta:'No active or dormant labels', icon:Users },
      { label:'Registered with email', value:`${percentage(emailCount, customers.length)}%`, meta:`${emailCount} of ${customers.length} clients`, icon:Mail },
      { label:'Registered with phone', value:`${percentage(phoneCount, customers.length)}%`, meta:`${phoneCount} of ${customers.length} clients`, icon:Phone },
      { label:'Referrals recorded', value:referralCount.toLocaleString(), meta:'Used for loyalty rewards', icon:Gift },
    ].map((stat) => { const Icon = stat.icon; return <Card className="mini-stat" key={stat.label}><div className="mini-stat-head"><span>{stat.label}</span><Icon size={15}/></div><strong>{stat.value}</strong><small>{stat.meta}</small></Card> })}</div>
    <div className="toolbar"><div className="search-field"><Search size={15}/><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Name, phone, email or registration date…"/></div></div>
    <div className="workspace-grid">
      <Card className="data-card">
        {filtered.length ? <>
          <div className="table-scroll"><table className="data-table"><thead><tr><th>Client</th><th>Contact</th><th>Registered</th><th>Patronage</th><th>Referrals</th><th>Total spent</th><th/></tr></thead><tbody>{pages.pageItems.map((customer) => <tr key={customer.id} onClick={() => navigate(`/customers/${customer.id}/history`)}><td><div className="entity-cell"><Avatar initials={customer.initials} size="sm" tone="blue"/><div><strong>{customer.name}</strong><span>{customer.clientNumber || 'Client profile'} · {customer.branch}</span></div></div></td><td><div className="contact-lines"><span><Phone size={12}/><strong>{customer.phone || 'Not supplied'}</strong></span><span><Mail size={12}/><small>{customer.email || 'No email supplied'}</small></span></div></td><td>{customer.joined}<small className="block text-slate-400">Last: {customer.lastPatronage}</small></td><td><strong>{customer.shipments}</strong><small className="block text-slate-400">shipments</small></td><td><strong>{customer.referralCount}</strong><small className="block text-slate-400">{customer.loyaltyPoints} points</small></td><td className="table-amount">{money(customer.totalSpend, customer.currency)}</td><td><button className="row-action" aria-label={`Open ${customer.name}'s history`}><ChevronRight size={15}/></button></td></tr>)}</tbody></table></div>
          <Pagination page={pages.page} pageSize={pages.pageSize} total={filtered.length} onPageChange={pages.setPage} onPageSizeChange={pages.setPageSize} noun="clients"/>
        </> : <EmptyState icon={customers.length ? <Search size={21}/> : <UserPlus size={21}/>} eyebrow={customers.length ? 'No search results':'Client register ready'} title={customers.length ? 'No clients match':'No clients registered yet'} description={customers.length ? 'Clear the search or try a name, phone number, email or registration date.':'Register the first client here, or let shipment creation save a new contact automatically.'} action={customers.length ? <Button onClick={() => setQuery('')}>Clear search</Button> : <Button variant="primary" onClick={() => setAddOpen(true)}><UserPlus size={14}/>Register first client</Button>}/>} 
      </Card>
      <aside className="space-y-3.5"><Card><SectionHeader title="Loyalty rules" description="One clear client record"/><div className="side-list"><div className="side-item"><div className="exception-icon tone-green"><Ship size={15}/></div><div className="side-item-copy"><strong>Patronage</strong><span>Every completed shipment stays in the client history</span></div></div><div className="side-item"><div className="exception-icon tone-blue"><Gift size={15}/></div><div className="side-item-copy"><strong>Referral rewards</strong><span>Count and loyalty points update from linked referrals</span></div></div><div className="side-item"><div className="exception-icon tone-amber"><Download size={15}/></div><div className="side-item-copy"><strong>Safe exports</strong><span>Spend keeps its original currency for Office 365</span></div></div></div></Card><Card><SectionHeader title="Contact coverage" description="Calculated from the current client list"/><div className="side-list"><div className="side-item"><div className="exception-icon tone-green"><Mail size={15}/></div><div className="side-item-copy"><strong>{percentage(emailCount, customers.length)}% registered with email</strong><span>{customers.length-emailCount} client{customers.length-emailCount===1?'':'s'} without an email</span></div></div><div className="side-item"><div className="exception-icon tone-green"><Phone size={15}/></div><div className="side-item-copy"><strong>{percentage(phoneCount, customers.length)}% registered with phone</strong><span>{customers.length-phoneCount} client{customers.length-phoneCount===1?'':'s'} without a phone</span></div></div></div></Card></aside>
    </div>
    <ClientDrawer customer={selected} onClose={() => navigate('/customers')}/>
    <AddClientDrawer open={addOpen} onClose={() => setAddOpen(false)} onUseExisting={(id) => { setAddOpen(false); navigate(`/customers/${id}/history`) }}/>
  </>
}
