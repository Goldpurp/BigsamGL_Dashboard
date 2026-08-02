import { Ban, CalendarDays, CircleAlert, Edit3, MapPin, PackageCheck, Plus, Search, Trash2, Truck, UserRoundSearch, WalletCards } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { AddressAutocomplete } from '../components/AddressAutocomplete'
import { Button, Card, ConfirmDialog, Drawer, EmptyState, ExportMenu, PageHeader, Pagination, SectionHeader, StatusPill } from '../components/ui'
import { useApp } from '../context/AppContext'
import { useAuth } from '../context/AuthContext'
import { useOperations } from '../context/OperationsContext'
import { usePagination } from '../hooks/usePagination'
import { branchCurrencies, branchName } from '../lib/branch-scope'
import { formatPersonName } from '../lib/client-matching'
import { maskedEmail, maskedPhone, money } from '../lib/format'
import type { Currency, Customer, PaymentMethod, PickupBooking, PickupPaymentStatus } from '../types'

function nextPickupId(items: PickupBooking[]) {
  const next = items.reduce((max, item) => Math.max(max, Number(item.id.replace(/\D/g, '')) || 0), 0) + 1
  return `PKU-${String(next).padStart(5, '0')}`
}

function branchCurrency(branch: PickupBooking['branch']): Currency {
  return branch === 'Lagos' ? 'NGN' : branch === 'Guangzhou' ? 'USD' : 'GBP'
}

function PickupEditor({ open, pickup, onClose }: { open: boolean; pickup: PickupBooking | null; onClose: () => void }) {
  const { customers, pickupBookings, savePickupBooking } = useOperations()
  const { user } = useAuth()
  const { notify, branch:appBranch, canSwitchBranch } = useApp()
  const [customerId, setCustomerId] = useState('')
  const [clientName, setClientName] = useState('')
  const [clientPhone, setClientPhone] = useState('')
  const [clientEmail, setClientEmail] = useState('')
  const [pickupAddress, setPickupAddress] = useState('')
  const [city, setCity] = useState('')
  const [contents, setContents] = useState('')
  const [itemType, setItemType] = useState<PickupBooking['itemType']>('Non-fragile')
  const [itemNotes, setItemNotes] = useState('')
  const [pickupDate, setPickupDate] = useState(new Date().toISOString().slice(0, 10))
  const [pickupTime, setPickupTime] = useState('10:00')
  const [branch, setBranch] = useState<PickupBooking['branch']>(branchName(appBranch === 'all' ? 'manchester' : appBranch) as PickupBooking['branch'])
  const [amount, setAmount] = useState('')
  const [currency, setCurrency] = useState<Currency>(branchCurrencies[appBranch === 'all' ? 'manchester' : appBranch])
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Bank transfer')
  const [paymentStatus, setPaymentStatus] = useState<PickupPaymentStatus>('Unpaid')
  const [status, setStatus] = useState<PickupBooking['status']>('Booked')
  const [assignedDriver, setAssignedDriver] = useState('')
  const [confirm, setConfirm] = useState(false)

  useEffect(() => {
    if (!open) return
    setCustomerId(pickup?.customerId ?? '')
    setClientName(pickup?.clientName ?? '')
    setClientPhone(pickup?.clientPhone ?? '')
    setClientEmail(pickup?.clientEmail ?? '')
    setPickupAddress(pickup?.pickupAddress ?? '')
    setCity(pickup?.city ?? '')
    setContents(pickup?.contents ?? '')
    setItemType(pickup?.itemType ?? 'Non-fragile')
    setItemNotes(pickup?.itemNotes ?? '')
    setPickupDate(pickup?.pickupDate ?? new Date().toISOString().slice(0, 10))
    setPickupTime(pickup?.pickupTime ?? '10:00')
    const scopedBranch = appBranch === 'all' ? 'manchester' : appBranch
    setBranch(pickup?.branch ?? branchName(scopedBranch) as PickupBooking['branch'])
    setAmount(pickup ? String(pickup.amount) : '')
    setCurrency(pickup?.currency ?? branchCurrencies[scopedBranch])
    setPaymentMethod(pickup?.paymentMethod ?? 'Bank transfer')
    setPaymentStatus(pickup?.paymentStatus ?? 'Unpaid')
    setStatus(pickup?.status ?? 'Booked')
    setAssignedDriver(pickup?.assignedDriver ?? '')
    setConfirm(false)
  }, [appBranch, open, pickup])

  const suggestions = useMemo(() => clientName.trim().length < 2 || customerId ? [] : customers.filter((item) => `${item.name} ${item.company} ${item.phone} ${item.email}`.toLowerCase().includes(clientName.trim().toLowerCase())).slice(0, 4), [clientName, customerId, customers])
  const chooseCustomer = (customer: Customer) => {
    setCustomerId(customer.id)
    setClientName(customer.name)
    setClientPhone(customer.phone)
    setClientEmail(customer.email)
    if (['Manchester', 'Lagos', 'Guangzhou'].includes(customer.branch)) {
      const nextBranch = customer.branch as PickupBooking['branch']
      setBranch(nextBranch)
      setCurrency(branchCurrency(nextBranch))
    }
  }
  const valid = Boolean(clientName.trim() && clientPhone.trim() && clientEmail.includes('@') && pickupAddress.trim() && city.trim() && contents.trim() && pickupDate && pickupTime && amount !== '' && Number(amount) >= 0)
  const save = async () => {
    if (!valid) return
    const actor = user?.fullName ?? 'Schedule staff'
    const record: PickupBooking = {
      id:pickup?.id ?? nextPickupId(pickupBookings), customerId:customerId || undefined, clientName:formatPersonName(clientName), clientPhone:clientPhone.trim(), clientEmail:clientEmail.trim().toLowerCase(),
      pickupAddress:pickupAddress.trim(), city:city.trim(), itemType, contents:contents.trim(), itemNotes:itemNotes.trim() || undefined, pickupDate, pickupTime, branch,
      amount:Number(amount), currency, paymentMethod, paymentStatus, status, assignedDriver:assignedDriver.trim() || undefined,
      createdAt:pickup?.createdAt ?? '16 Jul 2026 · just now', createdBy:pickup?.createdBy ?? actor, updatedAt:pickup ? '16 Jul 2026 · just now' : undefined, updatedBy:pickup ? actor : undefined,
    }
    if (!await savePickupBooking(record)) {
      notify({ title:'Pickup not saved', detail:'Check the name, phone, email, address, city, contents, time and price.', tone:'warning' })
      return
    }
    notify({ title:pickup ? 'Pickup updated':'Pickup booked', detail:`${record.id} · ${record.clientName} · ${pickupDate} at ${pickupTime}` })
    setConfirm(false)
    onClose()
  }

  return <><Drawer open={open} onClose={onClose} title={pickup ? 'Edit pickup booking':'Book a pickup'} description={pickup ? `${pickup.id} · update this collection only`:'The person can be new or already saved in contacts'} width="xl" footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!valid} onClick={() => setConfirm(true)}><PackageCheck size={15}/>{pickup ? 'Check and save':'Check and book pickup'}</Button></>}>
    <div className="pickup-purpose-note"><Truck size={18}/><div><strong>Pickup booking only</strong><span>This schedules collection from an address. It does not create an invoice or manifest.</span></div></div>
    <div className="form-section"><SectionHeader title="Person and collection address" description="Enter a new person, or choose a matching saved contact"/><div className="form-grid">
      <div className="form-grid-full client-suggestion-field"><label className="field-label" htmlFor="pickup-client-name">Name</label><div className="search-field"><UserRoundSearch size={15}/><input id="pickup-client-name" value={clientName} onChange={(event) => { setClientName(event.target.value); setCustomerId('') }} onBlur={() => setClientName(formatPersonName(clientName))} placeholder="Enter the person’s name" autoComplete="off"/></div>{suggestions.length > 0 && <div className="client-suggestion-list">{suggestions.map((item) => <button type="button" key={item.id} onClick={() => chooseCustomer(item)}><strong>{item.name}</strong><span>{item.phone}{item.email ? ` · ${item.email}` : ''}</span><small>{item.clientNumber || 'Saved customer'}</small></button>)}</div>}{customerId && <div className="match-clear"><PackageCheck size={16}/><div><strong>Saved customer selected</strong><span>{customers.find((item) => item.id === customerId)?.clientNumber || 'Customer profile'} · details can still be updated for this pickup</span></div><Button size="sm" onClick={() => setCustomerId('')}>Use as new</Button></div>}</div>
      <div><label className="field-label" htmlFor="pickup-phone">Phone</label><input id="pickup-phone" className="field-input" value={clientPhone} onChange={(event) => setClientPhone(event.target.value)} placeholder="Collection contact number"/></div>
      <div><label className="field-label" htmlFor="pickup-email">Email</label><input id="pickup-email" className="field-input" type="email" value={clientEmail} onChange={(event) => setClientEmail(event.target.value)} placeholder="name@example.com"/></div>
      <AddressAutocomplete id="pickup-address" className="form-grid-full" label="Pickup address" value={pickupAddress} onChange={setPickupAddress} onCityChange={setCity} countryCodes={[branch === 'Manchester' ? 'GB' : branch === 'Lagos' ? 'NG' : 'CN']} placeholder="Start typing the collection street, building or postcode" required/>
      <div><label className="field-label" htmlFor="pickup-city">City</label><input id="pickup-city" className="field-input" value={city} onChange={(event) => setCity(event.target.value)} placeholder="Collection city"/></div>
      <div><label className="field-label" htmlFor="pickup-branch">Managing hub</label><select id="pickup-branch" className="field-select" value={branch} disabled={!canSwitchBranch || appBranch !== 'all' || Boolean(pickup)} onChange={(event) => { const value=event.target.value as PickupBooking['branch']; setBranch(value); setCurrency(branchCurrency(value)) }}><option>Manchester</option><option>Lagos</option><option>Guangzhou</option></select></div>
      <div><label className="field-label" htmlFor="pickup-date">Pickup date</label><input id="pickup-date" className="field-input" type="date" value={pickupDate} onChange={(event) => setPickupDate(event.target.value)}/></div>
      <div><label className="field-label" htmlFor="pickup-time">Pickup time</label><input id="pickup-time" className="field-input" type="time" value={pickupTime} onChange={(event) => setPickupTime(event.target.value)}/></div>
      <div><label className="field-label" htmlFor="pickup-status">Pickup state</label><select id="pickup-status" className="field-select" value={status} onChange={(event) => setStatus(event.target.value as PickupBooking['status'])}><option>Booked</option><option>Driver assigned</option><option>Collected</option><option>Cancelled</option></select></div>
      <div><label className="field-label" htmlFor="pickup-driver">Driver or collection team </label><input id="pickup-driver" className="field-input" value={assignedDriver} onChange={(event) => setAssignedDriver(event.target.value)} placeholder="Driver or collection team"/></div>
    </div></div>
    <div className="form-section"><SectionHeader title="Contents and pickup payment" description="Use the same simple wording throughout the app"/><div className="form-grid">
      <div><label className="field-label" htmlFor="pickup-goods-type">Goods type</label><select id="pickup-goods-type" className="field-select" value={itemType} onChange={(event) => setItemType(event.target.value as PickupBooking['itemType'])}><option>Non-fragile</option><option>Fragile</option></select></div>
      <div><label className="field-label" htmlFor="pickup-amount">Pickup price</label><div className="pickup-money-field"><input className="field-input" aria-label="Pickup currency" value={currency} readOnly/><input id="pickup-amount" className="field-input" type="number" min="0" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)}/></div></div>
      <div className="form-grid-full"><label className="field-label" htmlFor="pickup-contents">Contents</label><textarea id="pickup-contents" className="field-textarea" value={contents} onChange={(event) => setContents(event.target.value)} placeholder="What will the driver collect?"/></div>
      <div className="form-grid-full"><label className="field-label" htmlFor="pickup-notes">Access or handling note </label><textarea id="pickup-notes" className="field-textarea" value={itemNotes} onChange={(event) => setItemNotes(event.target.value)} placeholder="Gate code, stairs, vehicle size or handling note"/></div>
      <div><label className="field-label" htmlFor="pickup-payment-method">Payment type</label><select id="pickup-payment-method" className="field-select" value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value as PaymentMethod)}><option>Bank transfer</option><option>Card</option><option>Cash</option></select></div>
      <div><label className="field-label" htmlFor="pickup-payment-status">Payment state</label><select id="pickup-payment-status" className="field-select" value={paymentStatus} onChange={(event) => setPaymentStatus(event.target.value as PickupPaymentStatus)}><option>Unpaid</option><option>Part paid</option><option>Paid</option></select></div>
    </div><div className="issue-caution mt-4"><CircleAlert size={16}/><p><strong>Check before saving:</strong> confirm the person, phone, exact address, contents, date, time and price.</p></div></div>
  </Drawer><ConfirmDialog
    open={confirm}
    onClose={() => setConfirm(false)}
    onConfirm={() => void save()}
    title={pickup ? 'Save these pickup changes?' : 'Book this pickup?'}
    description="Confirm the person, collection address, date, time, contents and price before continuing."
    impact={`${pickup?.id ?? 'New pickup'} · ${formatPersonName(clientName)} · ${pickupDate} ${pickupTime} · ${money(Number(amount) || 0, currency)}`}
    phrase={pickup ? 'SAVE' : 'BOOK'}
    confirmLabel={pickup ? 'Save pickup changes' : 'Book pickup'}
  /></>
}

export default function PickupBookingsPage() {
  const { pickupBookings, removePickupBooking, setPickupBookingStatus } = useOperations()
  const { hasPermission, user } = useAuth()
  const { notify } = useApp()
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')
  const [editorOpen, setEditorOpen] = useState(false)
  const [editorPickup, setEditorPickup] = useState<PickupBooking | null>(null)
  const [pendingAction, setPendingAction] = useState<{ kind:'cancel' | 'delete'; pickup:PickupBooking } | null>(null)
  const visible = useMemo(() => pickupBookings.filter((item) => (statusFilter === 'All' || item.status === statusFilter) && `${item.id} ${item.clientName} ${item.clientPhone} ${item.clientEmail} ${item.pickupAddress} ${item.city} ${item.contents} ${item.itemType}`.toLowerCase().includes(query.trim().toLowerCase())), [pickupBookings, query, statusFilter])
  const pages = usePagination(visible, 10, `${query}-${statusFilter}`)
  const exportRows = visible.map((item) => ({ Pickup:item.id, Name:item.clientName, Phone:maskedPhone(item.clientPhone), Email:maskedEmail(item.clientEmail), Address:item.pickupAddress, City:item.city, Contents:item.contents, GoodsType:item.itemType, Date:item.pickupDate, Time:item.pickupTime, Branch:item.branch, Price:item.amount, Currency:item.currency, PaymentType:item.paymentMethod, PaymentState:item.paymentStatus, PickupState:item.status, Driver:item.assignedDriver ?? '' }))
  const openNew = () => { setEditorPickup(null); setEditorOpen(true) }
  const openEdit = (item: PickupBooking) => { setEditorPickup(item); setEditorOpen(true) }
  const confirmAction = async () => {
    if (!pendingAction) return
    const actor = user?.fullName ?? 'Schedule staff'
    const { kind, pickup } = pendingAction
    const ok = await (kind === 'cancel'
      ? setPickupBookingStatus(pickup.id, 'Cancelled', actor)
      : removePickupBooking(pickup.id, actor))
    notify({
      title:ok ? kind === 'cancel' ? 'Pickup cancelled':'Pickup deleted' : 'Pickup was not changed',
      detail:ok ? `${pickup.id} · ${pickup.clientName}`:'The pickup may already have been changed. Refresh the list and try again.',
      tone:ok ? kind === 'delete' ? 'warning':'success':'warning',
    })
    if (editorPickup?.id === pickup.id) {
      setEditorOpen(false)
      setEditorPickup(null)
    }
    setPendingAction(null)
  }
  return <>
    <PageHeader eyebrow="Schedule · Pickups" title="Book and manage pickups" description="Schedule collection for a new or saved person without creating a shipment record." actions={<><ExportMenu filename="pickup-bookings" rows={exportRows}/>{hasPermission('schedule:manage') && <Button variant="primary" onClick={openNew}><Plus size={15}/>Book pickup</Button>}</>}/>
    <div className="pickup-scope-banner"><Truck size={18}/><div><strong>One clear pickup list</strong><span>Operations is reserved for manifests and third-party shipment tracking.</span></div></div>
    <div className="mini-stat-grid">{[
      {label:'Booked',value:String(pickupBookings.filter((item) => item.status === 'Booked').length),meta:'Waiting for a driver',icon:CalendarDays},
      {label:'Driver assigned',value:String(pickupBookings.filter((item) => item.status === 'Driver assigned').length),meta:'Collection team confirmed',icon:Truck},
      {label:'Collected',value:String(pickupBookings.filter((item) => item.status === 'Collected').length),meta:'Goods picked up',icon:PackageCheck},
      {label:'Payment due',value:String(pickupBookings.filter((item) => item.paymentStatus !== 'Paid' && item.status !== 'Cancelled').length),meta:'Unpaid or part paid',icon:WalletCards},
    ].map((stat) => { const Icon=stat.icon; return <Card className="mini-stat" key={stat.label}><div className="mini-stat-head"><span>{stat.label}</span><Icon size={15}/></div><strong>{stat.value}</strong><small>{stat.meta}</small></Card> })}</div>
    <Card className="data-card mt-3.5"><div className="pickup-table-tools"><div className="search-field"><Search size={15}/><input aria-label="Search pickup bookings" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Pickup, person, phone, city or contents…"/></div><select aria-label="Pickup status filter" className="field-select" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option>All</option><option>Booked</option><option>Driver assigned</option><option>Collected</option><option>Cancelled</option></select></div>{visible.length ? <><div className="table-scroll"><table className="data-table pickup-table"><thead><tr><th>Pickup / person</th><th>Collection address</th><th>Contents</th><th>Date and time</th><th>Payment</th><th>Pickup state</th><th>Actions</th></tr></thead><tbody>{pages.pageItems.map((item) => <tr key={item.id} onClick={() => openEdit(item)}><td><span className="table-id">{item.id}</span><strong>{item.clientName}</strong><small>{maskedPhone(item.clientPhone)} · {maskedEmail(item.clientEmail)}</small></td><td><span className="pickup-address"><MapPin size={13}/>{item.pickupAddress}</span><small>{item.city} · {item.branch}</small></td><td><strong>{item.contents}</strong><small>{item.itemType}{item.itemNotes ? ` · ${item.itemNotes}`:''}</small></td><td><strong>{new Date(`${item.pickupDate}T12:00:00`).toLocaleDateString('en-GB', { day:'2-digit',month:'short',year:'numeric' })}</strong><small>{item.pickupTime}</small></td><td><strong>{money(item.amount, item.currency)}</strong><small>{item.paymentMethod}</small><StatusPill tone={item.paymentStatus === 'Paid' ? 'green' : item.paymentStatus === 'Part paid' ? 'amber' : 'red'}>{item.paymentStatus}</StatusPill></td><td><StatusPill tone={item.status === 'Collected' ? 'green' : item.status === 'Cancelled' ? 'red' : item.status === 'Driver assigned' ? 'blue' : 'amber'}>{item.status}</StatusPill>{item.assignedDriver && <small>{item.assignedDriver}</small>}</td><td>{hasPermission('schedule:manage') && <div className="pickup-row-actions"><button className="row-action" title="Edit pickup" aria-label={`Edit ${item.id}`} onClick={(event) => { event.stopPropagation(); openEdit(item) }}><Edit3 size={14}/></button><button className="row-action cancel" title={item.status === 'Collected' ? 'Collected pickups cannot be cancelled':item.status === 'Cancelled' ? 'Pickup is already cancelled':'Cancel pickup'} aria-label={`Cancel ${item.id}`} disabled={item.status === 'Collected' || item.status === 'Cancelled'} onClick={(event) => { event.stopPropagation(); setPendingAction({ kind:'cancel',pickup:item }) }}><Ban size={14}/></button><button className="row-action danger" title="Delete pickup" aria-label={`Delete ${item.id}`} onClick={(event) => { event.stopPropagation(); setPendingAction({ kind:'delete',pickup:item }) }}><Trash2 size={14}/></button></div>}</td></tr>)}</tbody></table></div><Pagination page={pages.page} pageSize={pages.pageSize} total={visible.length} onPageChange={pages.setPage} onPageSizeChange={pages.setPageSize} noun="pickups"/></> : <EmptyState icon={<Truck size={21}/>} eyebrow={pickupBookings.length ? 'No filter results':'Pickup schedule ready'} title={pickupBookings.length ? 'No pickups match':'No pickup bookings yet'} description={pickupBookings.length ? 'Clear the search or choose another pickup state.':'Book the first customer collection. Pickup records stay separate from shipments until goods are received.'} action={hasPermission('schedule:manage') ? <Button variant="primary" onClick={openNew}><Plus size={14}/>Book first pickup</Button> : undefined}/>}</Card>
    <PickupEditor open={editorOpen} pickup={editorPickup} onClose={() => setEditorOpen(false)}/>
    <ConfirmDialog open={Boolean(pendingAction)} onClose={() => setPendingAction(null)} onConfirm={confirmAction} title={pendingAction?.kind === 'delete' ? 'Delete this pickup?':'Cancel this pickup?'} description={`${pendingAction?.pickup.id ?? ''} · ${pendingAction?.pickup.clientName ?? ''}`} impact={pendingAction?.kind === 'delete' ? 'This removes the pickup from the active list. The action is still kept in change history for accountability.':'The pickup stays in the list with a Cancelled state and can still be reviewed or edited later.'} phrase={pendingAction?.kind === 'delete' ? 'DELETE':'CANCEL'} confirmLabel={pendingAction?.kind === 'delete' ? 'Delete pickup':'Cancel pickup'}/>
  </>
}
