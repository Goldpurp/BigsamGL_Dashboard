import { BadgeCheck, Building2, CalendarDays, CircleAlert, ContactRound, Filter, Mail, MapPin, Phone, Plus, Search, ShieldCheck, Users } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { Button, Card, Drawer, EmptyState, ExportMenu, PageHeader, Pagination } from '../components/ui'
import { useApp } from '../context/AppContext'
import { useAuth } from '../context/AuthContext'
import { useBusinessOperations } from '../context/BusinessOperationsContext'
import { useOperations } from '../context/OperationsContext'
import { usePagination } from '../hooks/usePagination'
import { branchNames } from '../lib/branch-scope'
import { money, safeRecordRef } from '../lib/format'
import type { BranchId, BusinessContact, ContactType, Currency, Supplier } from '../types'

type ContactSection = 'clients' | 'suppliers' | 'directors'

function contactBranchName(branch: BranchId): BusinessContact['branch'] {
  return branch === 'all' ? 'Manchester' : branchNames[branch]
}

interface ContactRow {
  id: string
  type: ContactType
  name: string
  organisation: string
  phone: string
  email: string
  branch: string
  registered?: string
  lastActivity: string
  note?: string
  linkedRecordId?: string
  clientNumber?: string
  shipments?: number
  totalSpend?: number
  referralCount?: number
  currency?: Currency
}

function contactInitials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || 'BG'
}

function ContactDetails({ contact, onClose }: { contact: ContactRow | null; onClose: () => void }) {
  if (!contact) return null
  const isClient = contact.type === 'Client'
  const initials = contactInitials(contact.name)
  const spend = money(contact.totalSpend ?? 0, contact.currency ?? 'GBP', true)
  return <Drawer open onClose={onClose} title={contact.name} description={isClient ? 'Client contact details' : `${contact.type} · ${safeRecordRef(contact.id, contact.type)}`} width="lg" footer={<Button onClick={onClose}>Close</Button>}>
    <div className="contact-detail-shell">
      <section className="contact-detail-hero">
        <div className="contact-detail-avatar">{initials}</div>
        <div className="contact-detail-hero-copy">
          <div className="contact-detail-badges">
            <span className="contact-type-pill">{contact.type}</span>
            <span className="contact-hub-pill"><MapPin size={13}/>{contact.branch}</span>
          </div>
          <h3>{contact.name}</h3>
          <p>{isClient ? 'Saved client contact for this hub.' : contact.organisation}</p>
        </div>
      </section>

      {isClient && <div className="contact-detail-stats">
        <div className="contact-stat-card"><span>Shipments</span><strong>{contact.shipments ?? 0}</strong></div>
        <div className="contact-stat-card"><span>Total spend</span><strong>{spend}</strong></div>
        <div className="contact-stat-card"><span>Referrals</span><strong>{contact.referralCount ?? 0}</strong></div>
      </div>}

      <div className="contact-quick-grid">
        <div className="contact-info-card">
          <span className="contact-info-icon"><Phone size={17}/></span>
          <div><small>Phone number</small><strong>{contact.phone || 'Not supplied'}</strong></div>
        </div>
        <div className="contact-info-card">
          <span className="contact-info-icon"><Mail size={17}/></span>
          <div><small>Email</small><strong>{contact.email || 'Not supplied'}</strong></div>
        </div>
        <div className="contact-info-card">
          <span className="contact-info-icon"><CalendarDays size={17}/></span>
          <div><small>{isClient ? 'Added date' : 'Last activity'}</small><strong>{isClient ? contact.registered : contact.lastActivity}</strong></div>
        </div>
        <div className="contact-info-card">
          <span className="contact-info-icon"><BadgeCheck size={17}/></span>
          <div><small>{isClient ? 'Customer number' : 'Contact reference'}</small><strong>{isClient ? contact.clientNumber || 'Client profile' : safeRecordRef(contact.id, contact.type)}</strong></div>
        </div>
      </div>

      <div className="contact-safe-note">
        <ShieldCheck size={17}/>
        <div><strong>Clean contact record</strong><p>{isClient ? 'This stores the client contact only. Shipment, invoice and credit note details stay in their own sections.' : 'This keeps work contact details separate from finance, private files and protected records.'}</p></div>
      </div>

      {contact.note && <div className="record-note"><strong>Contact note</strong><p>{contact.note}</p></div>}
      {contact.type === 'Director' && <div className="issue-caution"><ShieldCheck size={16}/><p><strong>Private leadership contact:</strong> identity files and bank information do not belong in this contact record.</p></div>}
    </div>
  </Drawer>
}

function NewContactDrawer({ open, section, onClose }: { open: boolean; section: ContactSection; onClose: () => void }) {
  const { createContact, createSupplier } = useBusinessOperations()
  const { createCustomer } = useOperations()
  const { user } = useAuth()
  const { notify, branch:appBranch, canSwitchBranch } = useApp()
  const [name, setName] = useState('')
  const [organisation, setOrganisation] = useState(section === 'directors' ? 'BiGSAM Global Logistics' : '')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [branch, setBranch] = useState<BusinessContact['branch']>(contactBranchName(appBranch))
  const [category, setCategory] = useState<Supplier['category']>('Other')
  const [note, setNote] = useState('')
  const isClient = section === 'clients'
  const isSupplier = section === 'suppliers'
  const assignedClientHub = appBranch === 'all' ? null : contactBranchName(appBranch)
  const title = isClient ? 'Add a client contact' : isSupplier ? 'Add a supplier contact' : 'Add a director contact'

  useEffect(() => {
    if (open && appBranch !== 'all') setBranch(contactBranchName(appBranch))
  }, [appBranch, open])

  const clear = () => {
    setName('')
    setOrganisation(section === 'directors' ? 'BiGSAM Global Logistics' : '')
    setPhone('')
    setEmail('')
    setBranch(contactBranchName(appBranch))
    setCategory('Other')
    setNote('')
  }
  const close = () => {
    clear()
    onClose()
  }
  const valid = Boolean(
    name.trim()
    && phone.trim().length >= 7
    && (isClient ? (!email.trim() || email.includes('@')) : email.includes('@'))
    && (!isClient || assignedClientHub)
    && (isClient || organisation.trim()),
  )
  const save = async () => {
    if (!valid) return
    const saveBranch = isClient ? assignedClientHub : branch
    if (!saveBranch) return
    if (isClient) {
      const currency: Currency = saveBranch === 'Lagos' ? 'NGN' : saveBranch === 'Guangzhou' ? 'USD' : 'GBP'
      const result = await createCustomer({ name:name.trim(), phone:phone.trim(), email:email.trim(), branch:saveBranch, currency, manager:user?.fullName ?? 'Contacts team' })
      notify({
        title:result.ok ? 'Client contact added' : 'Possible matching contact',
        detail:result.ok ? `${name.trim()} was added to the ${saveBranch} hub contact list.` : `These details match ${result.existingId}. Open the existing record instead.`,
        tone:result.ok ? 'success' : 'warning',
      })
      if (result.ok) close()
      return
    }
    if (isSupplier) {
      const currency: Currency = branch === 'Lagos' ? 'NGN' : branch === 'Guangzhou' ? 'USD' : 'GBP'
      const result = await createSupplier({ name:organisation.trim(), contactName:name.trim(), phone:phone.trim(), email:email.trim(), branch, category, currency, actor:user?.fullName ?? 'Contacts team' })
      notify({ title:result.ok ? 'Supplier contact added' : 'Supplier not added', detail:result.message, tone:result.ok ? 'success' : 'warning' })
      if (result.ok) close()
      return
    }
    const result = await createContact({ type:'Director', name:name.trim(), organisation:organisation.trim(), phone:phone.trim(), email:email.trim(), branch, note:note.trim() || undefined, actor:user?.fullName ?? 'Contacts team' })
    notify({ title:result.ok ? 'Director contact added' : 'Contact not added', detail:result.message, tone:result.ok ? 'success' : 'warning' })
    if (result.ok) close()
  }

  return <Drawer open={open} onClose={close} title={title} description={isClient ? 'Add the name, phone number and email when supplied. The added date and hub are automatic.' : 'Names, phones and emails are checked before saving'} width="lg" footer={<><Button onClick={close}>Cancel</Button><Button variant="primary" disabled={!valid} onClick={save}><Plus size={15}/>Check and save contact</Button></>}>
    <div className="form-section">
      {isClient && (assignedClientHub ? <div className="invoice-number-rule"><ShieldCheck size={17}/><div><strong>{assignedClientHub} hub contact</strong><span>This contact will be added only to the hub selected at the top of the dashboard. The added date is recorded automatically.</span></div></div>:<div className="shipment-attempt-alert"><CircleAlert size={17}/><div><strong>Choose one hub first</strong><span>Switch from All branches to Manchester, Lagos or Guangzhou before adding this client contact.</span></div></div>)}
      <div className="form-grid">
        <div className={isClient ? 'form-grid-full' : ''}><label className="field-label" htmlFor="new-contact-name">{isSupplier ? 'Contact person' : 'Full name'} <span className="field-required">*</span></label><input id="new-contact-name" className="field-input" value={name} onChange={(event) => setName(event.target.value)} placeholder={isClient ? 'Client name' : 'Contact person'} required/></div>
        {!isClient && <div><label className="field-label" htmlFor="new-contact-organisation">{isSupplier ? 'Supplier company' : 'Company or organisation'}</label><input id="new-contact-organisation" className="field-input" value={organisation} onChange={(event) => setOrganisation(event.target.value)}/></div>}
        <div><label className="field-label" htmlFor="new-contact-phone">Phone number <span className="field-required">*</span></label><input id="new-contact-phone" className="field-input" value={phone} onChange={(event) => setPhone(event.target.value)} required/></div>
        <div><label className="field-label" htmlFor="new-contact-email">Email</label><input id="new-contact-email" type="email" className="field-input" value={email} onChange={(event) => setEmail(event.target.value)}/></div>
        {!isClient && <div><label className="field-label" htmlFor="new-contact-branch">Hub</label><select id="new-contact-branch" className="field-select" value={branch} disabled={!canSwitchBranch || appBranch !== 'all'} onChange={(event) => setBranch(event.target.value as BusinessContact['branch'])}><option>Manchester</option><option>Lagos</option><option>Guangzhou</option></select></div>}
        {isSupplier && <div><label className="field-label" htmlFor="new-contact-category">Supplier type</label><select id="new-contact-category" className="field-select" value={category} onChange={(event) => setCategory(event.target.value as Supplier['category'])}><option>Carrier</option><option>Packaging</option><option>Warehouse</option><option>Compliance</option><option>Technology</option><option>Other</option></select></div>}
        {!isClient && !isSupplier && <div className="form-grid-full"><label className="field-label" htmlFor="new-contact-note">Simple note </label><textarea id="new-contact-note" className="field-textarea" value={note} onChange={(event) => setNote(event.target.value)} placeholder="Only information needed to work with this contact."/></div>}
      </div>
      <div className="issue-caution mt-4"><CircleAlert size={16}/><p><strong>Check before saving:</strong> matching contact details will be shown instead of making a duplicate.</p></div>
    </div>
  </Drawer>
}

export default function ContactsPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const { contactId } = useParams()
  const raw = location.pathname.split('/')[2] || 'clients'
  const section = (['clients', 'suppliers', 'directors'].includes(raw) ? raw : 'clients') as ContactSection
  const { customers } = useOperations()
  const { suppliers, partnerContacts } = useBusinessOperations()
  const { hasPermission } = useAuth()
  const { branch:appBranch, canSwitchBranch } = useApp()
  const [query, setQuery] = useState('')
  const [branch, setBranch] = useState('All')
  const [newOpen, setNewOpen] = useState(false)

  const clientRows: ContactRow[] = customers.map((item) => ({ id:item.id, type:'Client', name:item.name, organisation:'', phone:item.phone, email:item.email, branch:item.branch, registered:item.joined, lastActivity:item.lastPatronage, linkedRecordId:item.id, clientNumber:item.clientNumber, shipments:item.shipments, totalSpend:item.totalSpend, referralCount:item.referralCount, currency:item.currency }))
  const supplierRows: ContactRow[] = suppliers.map((item) => ({ id:item.id, type:'Supplier', name:item.contactName, organisation:item.name, phone:item.phone, email:item.email, branch:item.branch, lastActivity:`Last purchase ${item.lastOrder}` }))
  const directorRows: ContactRow[] = partnerContacts.filter((item) => item.type === 'Director').map((item) => ({ ...item }))
  const source = section === 'clients' ? clientRows : section === 'suppliers' ? supplierRows : directorRows
  const visible = source.filter((item) => `${item.name} ${item.organisation} ${item.phone} ${item.email} ${item.id}`.toLowerCase().includes(query.toLowerCase()) && (branch === 'All' || item.branch === branch))
  const selected = [...clientRows, ...supplierRows, ...directorRows].find((item) => item.id === contactId) ?? null
  const rows = section === 'clients'
    ? visible.map((item) => ({ Name:item.name,PhoneNumber:item.phone,Email:item.email,AddedDate:item.registered ?? '' }))
    : visible.map((item) => ({ Group:item.type,Name:item.name,Organisation:item.organisation,Phone:item.phone,Email:item.email,Hub:item.branch,LastActivity:item.lastActivity }))
  const pages = usePagination(visible, 10, `${section}-${query}-${branch}`)
  const title = section === 'clients' ? 'Clients' : section === 'suppliers' ? 'Suppliers' : 'Directors'
  const canAdd = hasPermission('contacts:manage')
  const contactStats = [
    { label:'Clients', value:String(clientRows.length), meta:'Names, phones and emails', icon:Users },
    { label:'Suppliers', value:String(supplierRows.length), meta:'Purchase contacts', icon:Building2 },
    ...(hasPermission('governance:view') ? [{ label:'Directors', value:String(directorRows.length), meta:'Private leadership contacts', icon:ContactRound }] : []),
  ]

  return <>
    <PageHeader eyebrow="Contacts" title={`${title}, kept in a separate list`} description={section === 'clients' ? 'Each hub keeps its own client names, phone numbers, emails when supplied and added dates.':'Names and contact details are kept in the correct hub list.'} actions={<><ExportMenu filename={`contacts-${section}`} rows={rows}/>{canAdd && <Button variant="primary" onClick={() => setNewOpen(true)}><Plus size={15}/>Add contact</Button>}</>}/>
    <div className="mini-stat-grid">{contactStats.map((item) => { const Icon=item.icon;return <Card className="mini-stat" key={item.label}><div className="mini-stat-head"><span>{item.label}</span><Icon size={15}/></div><strong>{item.value}</strong><small>{item.meta}</small></Card> })}</div>
    <div className="toolbar">
      <div className="search-field"><Search size={15}/><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={`Search ${title.toLowerCase()}…`}/></div>
      {canSwitchBranch && appBranch === 'all' && <select className="field-select compact-select" aria-label="Contact hub" value={branch} onChange={(event) => setBranch(event.target.value)}><option>All</option><option>Manchester</option><option>Lagos</option><option>Guangzhou</option></select>}
      <Button size="sm" onClick={() => { setQuery('');setBranch('All') }}><Filter size={13}/>Clear</Button>
    </div>
    {visible.length ? <Card className="data-card"><div className="table-scroll"><table className="data-table">
      {section === 'clients' ? <><thead><tr><th>Name</th><th>Contact</th><th>Added date</th></tr></thead><tbody>{pages.pageItems.map((item) => <tr key={item.id} onClick={() => navigate(`/contacts/${section}/${item.id}`)}><td><strong className="block text-slate-700">{item.name}</strong></td><td><div className="contact-lines"><span><Phone size={12}/><strong>{item.phone || 'Not supplied'}</strong></span><span><Mail size={12}/><small>{item.email || 'No email supplied'}</small></span></div></td><td>{item.registered}</td></tr>)}</tbody></>:<><thead><tr><th>Name</th><th>Organisation</th><th>Contact</th><th>Hub</th><th>Last activity</th></tr></thead><tbody>{pages.pageItems.map((item) => <tr key={item.id} onClick={() => navigate(`/contacts/${section}/${item.id}`)}><td><strong className="block text-slate-700">{item.name}</strong><small className="text-slate-400">{item.id}</small></td><td>{item.organisation}</td><td><div className="contact-lines"><span><Phone size={12}/><strong>{item.phone || 'Not supplied'}</strong></span><span><Mail size={12}/><small>{item.email || 'No email supplied'}</small></span></div></td><td>{item.branch}</td><td>{item.lastActivity}</td></tr>)}</tbody></>}
    </table></div><Pagination page={pages.page} pageSize={pages.pageSize} total={visible.length} onPageChange={pages.setPage} onPageSizeChange={pages.setPageSize} noun={title.toLowerCase()}/></Card> : <Card><EmptyState icon={<ContactRound size={20}/>} title={`No ${title.toLowerCase()} match`} description="Change the search or hub filter."/></Card>}
    {section === 'directors' && <Card className="mt-3.5"><div className="issue-caution"><ShieldCheck size={16}/><p><strong>Restricted information:</strong> this page stores contact details only. Identity files and bank information need a separate protected system.</p></div></Card>}
    <ContactDetails contact={selected} onClose={() => navigate(`/contacts/${section}`)}/>
    <NewContactDrawer open={newOpen} section={section} onClose={() => setNewOpen(false)}/>
  </>
}
