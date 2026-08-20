import { AppSelect } from '../components/AppSelect'
import { Ban, CheckCircle2, CircleAlert, Clock3, Edit3, MapPin, PackageCheck, Plus, Trash2, Truck, UserRoundSearch } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { AddressAutocomplete } from '../components/AddressAutocomplete'
import { Avatar, Button, ConfirmDialog, Drawer, EmptyState, ExportMenu, FilterBar, PageHeader, SectionHeader, StatusPill } from '../components/ui'
import { ScheduleWorkspace, ScheduleWorkspaceEmpty } from '../components/ScheduleWorkspace'
import { useApp } from '../context/AppContext'
import { useAuth } from '../context/AuthContext'
import { useOperations } from '../context/OperationsContext'
import { usePagination } from '../hooks/usePagination'
import { branchCurrencies, branchName } from '../lib/branch-scope'
import { formatPersonName } from '../lib/client-matching'
import { maskedEmail, maskedPhone, money } from '../lib/format'
import { randomPublicReference } from '../lib/public-reference'
import { MIN_SCHEDULE_ACTION_REASON_LENGTH, requiresScheduleActionReason, scheduleTimeZoneForHub } from '../lib/schedule-action'
import type { Currency, Customer, PaymentMethod, PickupBooking, PickupPaymentStatus } from '../types'

function nextPickupId(_items: PickupBooking[]) {
  return randomPublicReference('PKU-')
}

function branchCurrency(branch: PickupBooking['branch']): Currency {
  return branch === 'Lagos' ? 'NGN' : branch === 'Guangzhou' ? 'CNY' : 'GBP'
}

function currencySymbol(currency: Currency) {
  return currency === 'NGN' ? '₦' : currency === 'CNY' ? '¥' : currency === 'USD' ? '$' : currency === 'EUR' ? '€' : '£'
}

function normalizePickupPhone(value: string) {
  return value.replace(/\D/g, '').replace(/^00/, '')
}

function normalizePickupAddress(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ')
}

function isPotentialDuplicatePickup(candidate: PickupBooking, existing: PickupBooking) {
  if (existing.status === 'Cancelled' || existing.branch !== candidate.branch) return false
  if (normalizePickupPhone(existing.clientPhone) !== normalizePickupPhone(candidate.clientPhone)) return false
  if (normalizePickupAddress(existing.pickupAddress) !== normalizePickupAddress(candidate.pickupAddress)) return false
  const candidateTime = new Date(`${candidate.pickupDate}T${candidate.pickupTime}:00`).getTime()
  const existingTime = new Date(`${existing.pickupDate}T${existing.pickupTime}:00`).getTime()
  return Number.isFinite(candidateTime) && Number.isFinite(existingTime)
    && Math.abs(candidateTime - existingTime) <= 30 * 60_000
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
  const [confirm, setConfirm] = useState(false)
  const [duplicateConfirm, setDuplicateConfirm] = useState(false)
  const [saving, setSaving] = useState(false)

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
    setConfirm(false)
    setDuplicateConfirm(false)
    setSaving(false)
  }, [appBranch, open, pickup])

  const suggestions = useMemo(() => clientName.trim().length < 2 || customerId ? [] : customers.filter((item) => `${item.name} ${item.company} ${item.phone} ${item.email}`.toLowerCase().includes(clientName.trim().toLowerCase())).slice(0, 4), [clientName, customerId, customers])
  const chooseCustomer = (customer: Customer) => {
    setCustomerId(customer.id)
    setClientName(customer.name)
    setClientPhone(customer.phone)
    setClientEmail(customer.email)
    if (canSwitchBranch && appBranch === 'all' && ['Manchester', 'Lagos', 'Guangzhou'].includes(customer.branch)) {
      const nextBranch = customer.branch as PickupBooking['branch']
      setBranch(nextBranch)
      setCurrency(branchCurrency(nextBranch))
    }
  }
  const valid = Boolean(clientName.trim() && clientPhone.trim() && (!clientEmail.trim() || clientEmail.includes('@')) && pickupAddress.trim() && city.trim() && contents.trim() && pickupDate && pickupTime && amount !== '' && Number(amount) >= 0)
  const save = async (allowPotentialDuplicate = false) => {
    if (!valid || saving) return
    const actor = user?.fullName ?? 'Schedule staff'
    const record: PickupBooking = {
      id:pickup?.id ?? nextPickupId(pickupBookings), customerId:customerId || undefined, clientName:formatPersonName(clientName), clientPhone:clientPhone.trim(), clientEmail:clientEmail.trim().toLowerCase(),
      pickupAddress:pickupAddress.trim(), city:city.trim(), itemType, contents:contents.trim(), itemNotes:itemNotes.trim() || undefined, pickupDate, pickupTime, branch,
      amount:Number(amount), currency, paymentMethod, paymentStatus, status:pickup?.status ?? 'Booked',
      createdAt:pickup?.createdAt ?? '16 Jul 2026 · just now', createdBy:pickup?.createdBy ?? actor, updatedAt:pickup ? '16 Jul 2026 · just now' : undefined, updatedBy:pickup ? actor : undefined,
    }
    if (!pickup && !allowPotentialDuplicate && pickupBookings.some((existing) => isPotentialDuplicatePickup(record, existing))) {
      setConfirm(false)
      setDuplicateConfirm(true)
      return
    }
    setSaving(true)
    const result = await savePickupBooking(record, { allowPotentialDuplicate })
    setSaving(false)
    if (!result.ok) {
      setConfirm(false)
      if (!pickup && result.code === 'POSSIBLE_DUPLICATE_PICKUP' && !allowPotentialDuplicate) {
        setDuplicateConfirm(true)
        return
      }
      notify({ title:'Pickup not saved', detail:result.message, tone:'danger' })
      return
    }
    notify({ title:pickup ? 'Pickup updated':'Pickup booked', detail:`${record.id} · ${record.clientName} · ${pickupDate} at ${pickupTime}` })
    setConfirm(false)
    setDuplicateConfirm(false)
    onClose()
  }

  return <><Drawer open={open} onClose={onClose} title={pickup ? 'Edit pickup booking':'Book a pickup'} description={pickup ? `${pickup.id} · update this collection only`:'The person can be new or already saved in contacts'} width="xl" footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!valid} onClick={() => setConfirm(true)}><PackageCheck size={15}/>{pickup ? 'Check and save':'Check and book pickup'}</Button></>}>
    <div className="pickup-purpose-note"><Truck size={18}/><div><strong>Pickup booking only</strong><span>This schedules collection from an address. It does not create an invoice or manifest.</span></div></div>
    <div className="form-section"><SectionHeader title="Person and collection address" description="Enter a new person, or choose a matching saved contact"/><div className="form-grid">
      <div className="form-grid-full client-suggestion-field"><label className="field-label" htmlFor="pickup-client-name">Name</label><div className="search-field"><UserRoundSearch size={15}/><input id="pickup-client-name" value={clientName} onChange={(event) => { setClientName(event.target.value); setCustomerId('') }} onBlur={() => setClientName(formatPersonName(clientName))} placeholder="Enter the person’s name" autoComplete="off"/></div>{suggestions.length > 0 && <div className="client-suggestion-list pickup-contact-suggestions">{suggestions.map((item) => <button className="pickup-contact-suggestion" type="button" key={item.id} onClick={() => chooseCustomer(item)}><Avatar className="pickup-suggestion-avatar" initials={item.name.split(/\s+/).slice(0,2).map((part) => part[0]).join('').toUpperCase()} name={item.name} size="sm" tone="green"/><span className="pickup-suggestion-copy"><strong>{item.name}</strong><small><span>{item.phone}</span>{item.email && <span>{item.email}</span>}</small></span><span className="pickup-suggestion-reference">{item.clientNumber || 'Saved contact'}</span></button>)}</div>}{customerId && <div className="match-clear"><PackageCheck size={16}/><div><strong>Saved customer linked</strong><span>{customers.find((item) => item.id === customerId)?.clientNumber || 'Customer profile'}</span></div></div>}</div>
      <div><label className="field-label" htmlFor="pickup-phone">Phone</label><input id="pickup-phone" className="field-input" value={clientPhone} onChange={(event) => setClientPhone(event.target.value)} placeholder="Collection contact number"/></div>
      <div><label className="field-label" htmlFor="pickup-email">Email</label><input id="pickup-email" className="field-input" type="email" value={clientEmail} onChange={(event) => setClientEmail(event.target.value)} placeholder="name@example.com"/></div>
      <AddressAutocomplete id="pickup-address" className="form-grid-full" label="Pickup address" value={pickupAddress} onChange={setPickupAddress} onCityChange={setCity} countryCodes={[branch === 'Manchester' ? 'GB' : branch === 'Lagos' ? 'NG' : 'CN']} placeholder="Start typing the collection street, building or postcode" required/>
      <div><label className="field-label" htmlFor="pickup-city">City</label><input id="pickup-city" className="field-input" value={city} onChange={(event) => setCity(event.target.value)} placeholder="Collection city"/></div>
      <div><label className="field-label" htmlFor="pickup-branch">Managing hub</label><AppSelect id="pickup-branch" className="field-select" value={branch} disabled={!canSwitchBranch || appBranch !== 'all' || Boolean(pickup)} onChange={(event) => { const value=event.target.value as PickupBooking['branch']; setBranch(value); setCurrency(branchCurrency(value)) }}><option>Manchester</option><option>Lagos</option><option>Guangzhou</option></AppSelect></div>
      <div><label className="field-label" htmlFor="pickup-date">Pickup date</label><input id="pickup-date" className="field-input" type="date" value={pickupDate} onChange={(event) => setPickupDate(event.target.value)}/></div>
      <div><label className="field-label" htmlFor="pickup-time">Pickup time</label><input id="pickup-time" className="field-input" type="time" value={pickupTime} onChange={(event) => setPickupTime(event.target.value)}/></div>
    </div></div>
    <div className="form-section"><SectionHeader title="Contents and pickup payment" description="Use the same simple wording throughout the app"/><div className="form-grid">
      <div><label className="field-label" htmlFor="pickup-goods-type">Goods type</label><AppSelect id="pickup-goods-type" className="field-select" value={itemType} onChange={(event) => setItemType(event.target.value as PickupBooking['itemType'])}><option>Non-fragile</option><option>Fragile</option><option>Mixed</option></AppSelect></div>
      <div><label className="field-label" htmlFor="pickup-amount">Pickup price</label><div className="pickup-money-field"><span className="pickup-currency-symbol" aria-hidden="true">{currencySymbol(currency)}</span><input id="pickup-amount" className="field-input" type="number" min="0" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} aria-label={`Pickup price in ${currency}`}/></div></div>
      <div className="form-grid-full"><label className="field-label" htmlFor="pickup-contents">Contents</label><textarea id="pickup-contents" className="field-textarea" value={contents} onChange={(event) => setContents(event.target.value)} placeholder="What will the driver collect?"/></div>
      <div className="form-grid-full"><label className="field-label" htmlFor="pickup-notes">Access or handling note </label><textarea id="pickup-notes" className="field-textarea" value={itemNotes} onChange={(event) => setItemNotes(event.target.value)} placeholder="Gate code, stairs, vehicle size or handling note"/></div>
      <div><label className="field-label" htmlFor="pickup-payment-method">Payment type</label><AppSelect id="pickup-payment-method" className="field-select" value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value as PaymentMethod)}><option>Bank transfer</option><option>Card</option><option>Cash</option></AppSelect></div>
      <div><label className="field-label" htmlFor="pickup-payment-status">Payment state</label><AppSelect id="pickup-payment-status" className="field-select" value={paymentStatus} onChange={(event) => setPaymentStatus(event.target.value as PickupPaymentStatus)}><option>Unpaid</option><option>Part paid</option><option>Paid</option></AppSelect></div>
    </div><div className="issue-caution mt-4"><CircleAlert size={16}/><p><strong>Check before saving:</strong> confirm the person, phone, exact address, contents, date, time and price.</p></div></div>
  </Drawer><ConfirmDialog
    open={confirm}
    onClose={() => setConfirm(false)}
    onConfirm={() => void save()}
    title={pickup ? 'Save these pickup changes?' : 'Book this pickup?'}
    description="Confirm the person, collection address, date, time, contents and price before continuing."
    impact={`${pickup?.id ?? 'New pickup'} · ${formatPersonName(clientName)} · ${pickupDate} ${pickupTime} · ${money(Number(amount) || 0, currency)}`}
    phrase={pickup ? 'SAVE' : 'BOOK'}
    confirmLabel={saving ? 'Saving…' : pickup ? 'Save pickup changes' : 'Book pickup'}
  /><ConfirmDialog
    open={duplicateConfirm}
    onClose={() => setDuplicateConfirm(false)}
    onConfirm={() => void save(true)}
    title="Book this as a separate pickup?"
    description="A pickup with the same phone, address and a time within 30 minutes already exists. Check the details before creating another record."
    impact={`${formatPersonName(clientName)} · ${pickupAddress.trim()} · ${pickupDate} ${pickupTime}`}
    phrase="BOOK"
    confirmLabel={saving ? 'Saving…' : 'Book separate pickup'}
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
  const [pendingAction, setPendingAction] = useState<{ kind:'collect' | 'cancel' | 'delete'; pickup:PickupBooking } | null>(null)
  const [actionReason, setActionReason] = useState('')
  const visible = useMemo(() => pickupBookings.filter((item) => (statusFilter === 'All' || item.status === statusFilter) && `${item.id} ${item.clientName} ${item.clientPhone} ${item.clientEmail} ${item.pickupAddress} ${item.city} ${item.contents} ${item.itemType}`.toLowerCase().includes(query.trim().toLowerCase())), [pickupBookings, query, statusFilter])
  const pages = usePagination(visible, 10, `${query}-${statusFilter}`)
  const pickupOverview = useMemo(() => {
    let booked = 0
    let collected = 0
    let cancelled = 0
    for (const item of visible) {
      if (item.status === 'Booked') booked += 1
      else if (item.status === 'Collected') collected += 1
      else cancelled += 1
    }
    const next = visible
      .filter((item) => item.status === 'Booked')
      .sort((a, b) => `${a.pickupDate}T${a.pickupTime}`.localeCompare(`${b.pickupDate}T${b.pickupTime}`))[0] ?? null
    return { booked, collected, cancelled, next }
  }, [visible])
  const exportRows = visible.map((item) => ({ Pickup:item.id, Name:item.clientName, Phone:maskedPhone(item.clientPhone), Email:maskedEmail(item.clientEmail), Address:item.pickupAddress, City:item.city, Contents:item.contents, GoodsType:item.itemType, Date:item.pickupDate, Time:item.pickupTime, Branch:item.branch, Price:item.amount, Currency:item.currency, PaymentType:item.paymentMethod, PaymentState:item.paymentStatus, PickupState:item.status }))
  const openNew = () => { setEditorPickup(null); setEditorOpen(true) }
  const openEdit = (item: PickupBooking) => { setEditorPickup(item); setEditorOpen(true) }
  const pickupAside = <>
    <section className="schedule-insight-card">
      <header className="schedule-insight-head"><h3>Pickup overview</h3><p>Based on the current filters</p></header>
      <div className="schedule-insight-list">
        <div className="schedule-insight-row"><span className="schedule-insight-icon active"><Clock3 size={16}/></span><span><strong>Booked</strong><small>Waiting for collection</small></span><b>{pickupOverview.booked}</b></div>
        <div className="schedule-insight-row"><span className="schedule-insight-icon completed"><CheckCircle2 size={16}/></span><span><strong>Collected</strong><small>Successfully received</small></span><b>{pickupOverview.collected}</b></div>
        <div className="schedule-insight-row"><span className="schedule-insight-icon cancelled"><CircleAlert size={16}/></span><span><strong>Cancelled</strong><small>Kept in history</small></span><b>{pickupOverview.cancelled}</b></div>
      </div>
    </section>
    <section className="schedule-insight-card">
      <header className="schedule-insight-head"><h3>Next pickup</h3><p>Nearest booked collection</p></header>
      {pickupOverview.next ? <button type="button" className="schedule-next-event" onClick={() => openEdit(pickupOverview.next!)}>
        <span className="schedule-record-date"><strong>{new Date(`${pickupOverview.next.pickupDate}T12:00:00`).toLocaleDateString('en-GB', { day:'2-digit' })}</strong><small>{new Date(`${pickupOverview.next.pickupDate}T12:00:00`).toLocaleDateString('en-GB', { month:'short' })}</small></span>
        <span><strong>{pickupOverview.next.clientName}</strong><small><Clock3 size={11}/>{pickupOverview.next.pickupTime} · {pickupOverview.next.branch}</small><small><MapPin size={11}/>{pickupOverview.next.city}</small></span>
        <Edit3 size={15}/>
      </button> : <EmptyState compact tone="pickup" className="schedule-next-empty" icon={<CheckCircle2 size={19}/>} eyebrow="Pickup queue clear" title="No pickup waiting" description="New bookings will appear here."/>}
    </section>
  </>
  const confirmAction = async () => {
    if (!pendingAction) return
    const actor = user?.fullName ?? 'Schedule staff'
    const { kind, pickup } = pendingAction
    const ok = await (kind === 'collect'
      ? setPickupBookingStatus(pickup.id, 'Collected', actor, actionReason)
      : kind === 'cancel' ? setPickupBookingStatus(pickup.id, 'Cancelled', actor, actionReason)
      : removePickupBooking(pickup.id, actor, actionReason))
    notify({
      title:ok ? kind === 'collect' ? 'Pickup collected' : kind === 'cancel' ? 'Pickup cancelled':'Pickup deleted' : 'Pickup was not changed',
      detail:ok ? `${pickup.id} · ${pickup.clientName}`:'The pickup may already have been changed. Refresh the list and try again.',
      tone:ok ? 'success':'warning',
    })
    if (editorPickup?.id === pickup.id) {
      setEditorOpen(false)
      setEditorPickup(null)
    }
    setPendingAction(null)
    setActionReason('')
  }
  const actionNeedsReason = Boolean(pendingAction) && (
    pendingAction?.kind !== 'collect'
    || requiresScheduleActionReason(pendingAction.pickup.pickupDate, scheduleTimeZoneForHub(pendingAction.pickup.branch))
  )
  return <>
    <PageHeader eyebrow="Schedule · Pickups" title="Book and manage pickups" description="Schedule collection for a new or saved person without creating a shipment record." actions={<><ExportMenu filename="pickup-bookings" rows={exportRows}/>{hasPermission('schedule:manage') && <Button variant="primary" onClick={openNew}><Plus size={15}/>Book pickup</Button>}</>}/>
    <div className="pickup-scope-banner"><Truck size={18}/><div><strong>Every pickup stays in this list</strong><span>Book, collect or cancel here. The date and time also appear automatically in All schedule.</span></div></div>
    <ScheduleWorkspace tone="pickup" icon={Truck} title="Pickup list" description="Booked, collected and cancelled pickups in one clear list." count={visible.length} countLabel={visible.length === 1 ? 'pickup' : 'pickups'} controls={<FilterBar searchValue={query} onSearchChange={setQuery} searchPlaceholder="Search pickup, person, phone, city or contents…" selects={[{ label:'Pickup state', value:statusFilter, onChange:setStatusFilter, options:['All','Booked','Collected','Cancelled'] }]} onClear={() => { setQuery(''); setStatusFilter('All') }}/>} pagination={{ page:pages.page, pageSize:pages.pageSize, total:visible.length, onPageChange:pages.setPage, onPageSizeChange:pages.setPageSize, noun:'pickups' }} aside={pickupAside}>{visible.length ? <div className="table-scroll"><table className="data-table pickup-table"><thead><tr><th>Pickup / person</th><th>Collection address</th><th>Contents</th><th>Date and time</th><th>Payment</th><th>Pickup state</th><th>Actions</th></tr></thead><tbody>{pages.pageItems.map((item) => <tr key={item.id} onClick={() => item.status === 'Booked' && openEdit(item)}><td><span className="table-id">{item.id}</span><strong>{item.clientName}</strong><small>{maskedPhone(item.clientPhone)}{item.clientEmail ? ` · ${maskedEmail(item.clientEmail)}` : ''}</small></td><td><span className="pickup-address"><MapPin size={13}/>{item.pickupAddress}</span><small>{item.city} · {item.branch}</small></td><td><strong>{item.contents}</strong><small>{item.itemType}{item.itemNotes ? ` · ${item.itemNotes}`:''}</small></td><td><strong>{new Date(`${item.pickupDate}T12:00:00`).toLocaleDateString('en-GB', { day:'2-digit',month:'short',year:'numeric' })}</strong><small>{item.pickupTime}</small></td><td><strong>{money(item.amount, item.currency)}</strong><small>{item.paymentMethod}</small><StatusPill tone={item.paymentStatus === 'Paid' ? 'green' : item.paymentStatus === 'Part paid' ? 'amber' : 'red'}>{item.paymentStatus}</StatusPill></td><td><StatusPill tone={item.status === 'Collected' ? 'green' : item.status === 'Cancelled' ? 'red' : 'amber'}>{item.status}</StatusPill></td><td>{hasPermission('schedule:manage') && <div className="pickup-row-actions"><button className="row-action" title={item.status === 'Booked' ? 'Edit pickup':'Only booked pickups can be edited'} aria-label={`Edit ${item.id}`} disabled={item.status !== 'Booked'} onClick={(event) => { event.stopPropagation(); openEdit(item) }}><Edit3 size={14}/></button><button className="row-action success" title={item.status === 'Booked' ? 'Mark as collected':'Only booked pickups can be collected'} aria-label={`Collect ${item.id}`} disabled={item.status !== 'Booked'} onClick={(event) => { event.stopPropagation(); setPendingAction({ kind:'collect',pickup:item }) }}><PackageCheck size={14}/></button><button className="row-action cancel" title={item.status === 'Collected' ? 'Collected pickups cannot be cancelled':item.status === 'Cancelled' ? 'Pickup is already cancelled':'Cancel pickup'} aria-label={`Cancel ${item.id}`} disabled={item.status === 'Collected' || item.status === 'Cancelled'} onClick={(event) => { event.stopPropagation(); setPendingAction({ kind:'cancel',pickup:item }) }}><Ban size={14}/></button><button className="row-action danger" title="Delete pickup" aria-label={`Delete ${item.id}`} onClick={(event) => { event.stopPropagation(); setPendingAction({ kind:'delete',pickup:item }) }}><Trash2 size={14}/></button></div>}</td></tr>)}</tbody></table></div> : <ScheduleWorkspaceEmpty tone="pickup" icon={Truck} eyebrow={pickupBookings.length ? 'No filter results':'Pickup schedule ready'} title={pickupBookings.length ? 'No pickups match':'No pickup bookings yet'} description={pickupBookings.length ? 'Clear the search or choose another pickup state.':'Book the first customer collection. Pickup records stay separate from shipments until goods are received.'} action={hasPermission('schedule:manage') ? <Button variant="primary" onClick={openNew}><Plus size={14}/>Book first pickup</Button> : undefined}/>}</ScheduleWorkspace>
    <PickupEditor open={editorOpen} pickup={editorPickup} onClose={() => setEditorOpen(false)}/>
    <ConfirmDialog open={Boolean(pendingAction)} onClose={() => { setPendingAction(null); setActionReason('') }} onConfirm={confirmAction} title={pendingAction?.kind === 'delete' ? 'Delete this pickup?' : pendingAction?.kind === 'collect' ? 'Mark this pickup as collected?' : 'Cancel this pickup?'} description={`${pendingAction?.pickup.id ?? ''} · ${pendingAction?.pickup.clientName ?? ''}`} impact={pendingAction?.kind === 'delete' ? 'This removes the pickup from the active list. The action is still kept in the activity log for accountability.' : pendingAction?.kind === 'collect' ? 'The pickup will be closed as collected and can no longer be edited or cancelled. Its actual action date is saved.' : 'The pickup stays in the list with a Cancelled state for review.'} reasonField={actionNeedsReason ? { value:actionReason, onChange:setActionReason, label:pendingAction?.kind === 'collect' ? 'Reason collection happened on a different date' : pendingAction?.kind === 'cancel' ? 'Reason for cancellation' : 'Reason for deletion', placeholder:'Give a clear operational reason', required:true, minLength:MIN_SCHEDULE_ACTION_REASON_LENGTH, helperText:`Use at least ${MIN_SCHEDULE_ACTION_REASON_LENGTH} characters. This is saved in the activity log.` } : undefined} phrase={pendingAction?.kind === 'delete' ? 'DELETE' : pendingAction?.kind === 'collect' ? 'COLLECT' : 'CANCEL'} confirmLabel={pendingAction?.kind === 'delete' ? 'Delete pickup' : pendingAction?.kind === 'collect' ? 'Mark collected' : 'Cancel pickup'}/>
  </>
}
