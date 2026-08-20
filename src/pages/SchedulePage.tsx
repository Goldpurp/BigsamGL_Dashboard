import { AppSelect } from '../components/AppSelect'
import { CalendarDays, CheckCircle2, ChevronLeft, ChevronRight, CircleAlert, Clock3, MapPin, Plus, Settings, Truck, Users } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { Button, Card, ConfirmDialog, Drawer, EmptyState, ExportMenu, FilterBar, PageHeader, SectionHeader, StatusPill } from '../components/ui'
import { ScheduleWorkspace, ScheduleWorkspaceEmpty } from '../components/ScheduleWorkspace'
import { useApp } from '../context/AppContext'
import { useAuth } from '../context/AuthContext'
import { useBusinessOperations } from '../context/BusinessOperationsContext'
import { useOperations } from '../context/OperationsContext'
import { usePagination } from '../hooks/usePagination'
import { branchName } from '../lib/branch-scope'
import { isOpaqueIdentifier } from '../lib/format'
import { MIN_SCHEDULE_ACTION_REASON_LENGTH, requiresScheduleActionReason } from '../lib/schedule-action'
import type { AppointmentStatus, AppointmentType, BusinessAppointment, PickupBooking } from '../types'

const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const generalScheduleTypes: AppointmentType[] = ['Supplier delivery', 'Team meeting', 'Shipment check']
type ScheduleSection = 'calendar' | 'meetings' | 'maintenance'

const sectionCopy: Record<ScheduleSection, {
  eyebrow: string
  title: string
  description: string
  action: string
  drawerTitle: string
  drawerDescription: string
  fixedType?: AppointmentType
  titleLabel: string
  titlePlaceholder: string
  placeLabel: string
  peopleLabel: string
  noteLabel: string
  notePlaceholder: string
}> = {
  calendar:{
    eyebrow:'Schedule · All schedule',
    title:'One calendar for every planned activity',
    description:'Pickup bookings, boss meetings, maintenance and other work appear here in date and time order.',
    action:'Add other activity',
    drawerTitle:'Add another schedule activity',
    drawerDescription:'Use this for supplier deliveries, team meetings or shipment checks.',
    titleLabel:'Activity title',
    titlePlaceholder:'What needs to happen?',
    placeLabel:'Place',
    peopleLabel:'People involved',
    noteLabel:'Preparation note',
    notePlaceholder:'What should be ready before this time?',
  },
  meetings:{
    eyebrow:'Schedule · Boss meetings',
    title:'Boss meetings, clearly planned',
    description:'Keep leadership meetings easy to find, prepare for and complete.',
    action:'Schedule meeting',
    drawerTitle:'Schedule a boss meeting',
    drawerDescription:'Use the title to say what the meeting is about. No extra meeting type is needed.',
    fixedType:'Boss meeting',
    titleLabel:'Meeting title',
    titlePlaceholder:'What is the meeting about?',
    placeLabel:'Meeting place',
    peopleLabel:'People attending',
    noteLabel:'Meeting preparation',
    notePlaceholder:'Agenda, documents or preparation needed',
  },
  maintenance:{
    eyebrow:'Schedule · Maintenance',
    title:'Maintenance without missed timing',
    description:'Plan equipment, vehicle and facility work in one focused list.',
    action:'Schedule maintenance',
    drawerTitle:'Schedule maintenance',
    drawerDescription:'Record what needs attention, where it is and when the work should happen.',
    fixedType:'Maintenance',
    titleLabel:'Maintenance title',
    titlePlaceholder:'What needs maintenance?',
    placeLabel:'Equipment or place',
    peopleLabel:'Person or team responsible',
    noteLabel:'Work details',
    notePlaceholder:'Parts, access or preparation needed',
  },
}

function tone(status: AppointmentStatus) {
  return status === 'Completed' ? 'green' : status === 'Cancelled' ? 'red' : status === 'In progress' ? 'amber' : 'blue'
}

function appointmentReference(item: BusinessAppointment) {
  if (!item.linkedType || !item.linkedId) return 'Not linked'
  return isOpaqueIdentifier(item.linkedId)
    ? `${item.attendeeName} · ${item.linkedType.toLowerCase()} record`
    : `${item.linkedType} · ${item.linkedId}`
}

function localDateValue(date = new Date()) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function monthDateValue(year: number, month: number, day: number) {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

function pickupAsAppointment(item: PickupBooking): BusinessAppointment {
  return {
    id:`pickup-${item.id}`,
    title:`Pickup for ${item.clientName}`,
    type:'Pickup',
    date:item.pickupDate,
    startTime:item.pickupTime,
    timeZone:item.branch === 'Manchester' ? 'Europe/London' : item.branch === 'Guangzhou' ? 'Asia/Shanghai' : 'Africa/Lagos',
    branch:item.branch,
    location:`${item.pickupAddress}, ${item.city}`,
    owner:'Pickup team',
    attendeeName:item.clientName,
    attendeeContact:item.clientPhone,
    status:item.status === 'Collected' ? 'Completed' : item.status === 'Cancelled' ? 'Cancelled' : 'Scheduled',
    reminderMinutes:30,
    note:item.contents,
  }
}

function ScheduleDetails({ item, onClose, showLinkedRecord }: { item: BusinessAppointment | null; onClose: () => void; showLinkedRecord: boolean }) {
  const { setAppointmentStatus } = useBusinessOperations()
  const { notify } = useApp()
  const { user } = useAuth()
  const [pendingStatus, setPendingStatus] = useState<AppointmentStatus | null>(null)
  const [actionReason, setActionReason] = useState('')
  const [savingStatus, setSavingStatus] = useState(false)
  if (!item) return null

  const change = async (status: AppointmentStatus) => {
    if (savingStatus) return
    setSavingStatus(true)
    const result = await setAppointmentStatus(item.id, status, user?.fullName ?? 'Staff', actionReason)
    notify({ title:result.ok ? 'Schedule updated' : 'Change blocked', detail:result.message, tone:result.ok ? 'success' : 'warning' })
    setSavingStatus(false)
    if (result.ok) { setPendingStatus(null); setActionReason('') }
  }

  const finalise = () => {
    if (pendingStatus) void change(pendingStatus)
  }

  return <><Drawer open onClose={onClose} title={item.title} description={`${item.type} · ${item.id}`} width="lg" footer={<>
    <Button onClick={onClose}>Close</Button>
    {!['Completed', 'Cancelled'].includes(item.status) && <Button variant="primary" disabled={savingStatus} onClick={() => setPendingStatus('Completed')}><CheckCircle2 size={15}/>Mark completed</Button>}
  </>}>
    <div className="appointment-hero">
      <div className="date-tile large"><strong>{item.date.slice(-2)}</strong>{new Date(`${item.date}T12:00:00`).toLocaleDateString('en-GB', { month:'short' })}</div>
      <div><StatusPill tone={tone(item.status)}>{item.status}</StatusPill><h3>{item.startTime}</h3><p>{item.timeZone}</p></div>
    </div>
    <div className="detail-list">
      <div className="detail-row"><span>Schedule reference</span><strong>{item.id}</strong></div>
      <div className="detail-row"><span>Schedule category</span><strong>{item.type}</strong></div>
      <div className="detail-row"><span>Date and time</span><strong>{new Date(`${item.date}T12:00:00`).toLocaleDateString('en-GB', { day:'2-digit', month:'short', year:'numeric' })} · {item.startTime} · {item.timeZone}</strong></div>
      <div className="detail-row"><span>Responsible person</span><strong>{item.owner}</strong></div>
      <div className="detail-row"><span>People involved</span><strong>{item.attendeeName}{item.attendeeCount && item.attendeeCount > 1 ? ` + ${item.attendeeCount - 1} more` : ''}{item.attendeeContact ? ` · ${item.attendeeContact}` : ''}</strong></div>
      <div className="detail-row"><span>Branch and place</span><strong>{item.branch} · {item.location}</strong></div>
      <div className="detail-row"><span>Reminder</span><strong>{item.reminderMinutes > 0 ? `${item.reminderMinutes} minutes before` : 'No reminder'}</strong></div>
      {showLinkedRecord && <div className="detail-row"><span>Linked record</span><strong>{appointmentReference(item)}</strong></div>}
      {item.completedAt && <div className="detail-row"><span>Completed</span><strong>{new Date(item.completedAt).toLocaleString('en-GB')}</strong></div>}
      {item.cancelledAt && <div className="detail-row"><span>Cancelled</span><strong>{new Date(item.cancelledAt).toLocaleString('en-GB')}</strong></div>}
      {item.cancellationReason && <div className="detail-row"><span>Cancellation reason</span><strong>{item.cancellationReason}</strong></div>}
    </div>
    {item.note && <div className="record-note"><strong>Preparation note</strong><p>{item.note}</p></div>}
    {!['Completed', 'Cancelled'].includes(item.status) && <div className="form-section"><SectionHeader title="Change status" description="Every status change is confirmed. A reason is required when the action date differs from the scheduled date."/><div className="appointment-status-actions">{(['Confirmed', 'In progress', 'Cancelled'] as AppointmentStatus[]).map((status) => <Button size="sm" key={status} variant={status === 'Cancelled' ? 'danger' : 'secondary'} disabled={savingStatus || item.status === status} onClick={() => { setActionReason(''); setPendingStatus(status) }}>{status}</Button>)}</div></div>}
  </Drawer><ConfirmDialog
    open={Boolean(pendingStatus)}
    onClose={() => { if (!savingStatus) { setPendingStatus(null); setActionReason('') } }}
    onConfirm={finalise}
    title={pendingStatus === 'Cancelled' ? 'Cancel this schedule item?' : pendingStatus === 'Completed' ? 'Mark this schedule item as completed?' : `Set this item to ${pendingStatus?.toLowerCase()}?`}
    description={`${item.id} · ${item.title} · ${item.date} ${item.startTime}`}
    impact={pendingStatus === 'Cancelled' ? 'The item remains in the schedule with a cancelled state and a recorded reason.' : pendingStatus === 'Completed' ? 'The item will close as completed. The actual action date is retained in the activity log.' : 'The new status and action date are recorded in the activity log.'}
    reasonField={(pendingStatus === 'Cancelled' || requiresScheduleActionReason(item.date, item.timeZone)) ? { value:actionReason, onChange:setActionReason, label:pendingStatus === 'Cancelled' ? 'Reason for cancellation' : 'Reason this action happened on a different date', placeholder:'Give a clear operational reason', required:true, minLength:MIN_SCHEDULE_ACTION_REASON_LENGTH, helperText:`Use at least ${MIN_SCHEDULE_ACTION_REASON_LENGTH} characters. This is saved in the audit history.` } : undefined}
    phrase={pendingStatus === 'Cancelled' ? 'CANCEL' : pendingStatus === 'Completed' ? 'DONE' : undefined}
    confirmLabel={savingStatus ? 'Saving…' : pendingStatus === 'Cancelled' ? 'Cancel schedule item' : pendingStatus === 'Completed' ? 'Mark completed' : 'Confirm status'}
  /></>
}

function NewScheduleDrawer({ open, section, onClose }: { open: boolean; section: ScheduleSection; onClose: () => void }) {
  const { createAppointment, suppliers } = useBusinessOperations()
  const { customers, customerShipments, shipments } = useOperations()
  const { user } = useAuth()
  const { notify, branch:appBranch, canSwitchBranch } = useApp()
  const copy = sectionCopy[section]
  const initialBranch = branchName(appBranch === 'all' ? 'manchester' : appBranch) as BusinessAppointment['branch']
  const defaultType = copy.fixedType ?? generalScheduleTypes[0]
  const [title, setTitle] = useState('')
  const [type, setType] = useState<AppointmentType>(defaultType)
  const [date, setDate] = useState(localDateValue)
  const [start, setStart] = useState('10:00')
  const [branch, setBranch] = useState<BusinessAppointment['branch']>(initialBranch)
  const [location, setLocation] = useState('')
  const [attendee, setAttendee] = useState('')
  const [contact, setContact] = useState('')
  const [reminder, setReminder] = useState(30)
  const [linkedType, setLinkedType] = useState<NonNullable<BusinessAppointment['linkedType']> | ''>('')
  const [linkedId, setLinkedId] = useState('')
  const [note, setNote] = useState('')
  const [validationAttempted, setValidationAttempted] = useState(false)
  const [saving, setSaving] = useState(false)
  const zones: Record<BusinessAppointment['branch'], string> = { Manchester:'Europe/London', Lagos:'Africa/Lagos', Guangzhou:'Asia/Shanghai', Online:'Africa/Lagos' }

  useEffect(() => {
    if (!open) return
    setType(defaultType)
    if (appBranch !== 'all') setBranch(branchName(appBranch) as BusinessAppointment['branch'])
  }, [appBranch, defaultType, open])

  const linkOptions = linkedType === 'Customer'
    ? customers.map((item) => ({ id:item.id, label:item.name }))
    : linkedType === 'Customer shipment'
      ? customerShipments.map((item) => ({ id:item.id, label:`${item.customer} · ${item.route}` }))
      : linkedType === 'Shipment'
        ? shipments.map((item) => ({ id:item.id, label:`${item.trackingNumber} · ${item.route}` }))
        : linkedType === 'Supplier'
          ? suppliers.map((item) => ({ id:item.id, label:item.name }))
          : []
  const missing = [
    title.trim().length < 3 && 'Add a clear title',
    !date && 'Choose the date',
    date < localDateValue() && 'The date cannot be in the past',
    !start && 'Choose the time',
    location.trim().length < 2 && `Add the ${copy.placeLabel.toLowerCase()}`,
    section === 'calendar' && linkedType && !linkedId.trim() && 'Choose or enter the linked record',
  ].filter(Boolean) as string[]
  const valid = missing.length === 0

  const close = () => {
    setTitle(''); setType(defaultType); setDate(localDateValue()); setStart('10:00')
    setBranch(branchName(appBranch === 'all' ? 'manchester' : appBranch) as BusinessAppointment['branch'])
    setLocation(''); setAttendee(''); setContact(''); setReminder(30); setLinkedType(''); setLinkedId(''); setNote(''); setValidationAttempted(false)
    onClose()
  }
  const save = async () => {
    setValidationAttempted(true)
    if (!valid || saving) return
    setSaving(true)
    try {
      const result = await createAppointment({
        title:title.trim(), type:copy.fixedType ?? type, date, startTime:start, timeZone:zones[branch], branch,
        location:location.trim(), owner:user?.fullName ?? 'Staff', attendeeName:attendee.trim() || 'Internal team',
        attendeeContact:contact.trim() || undefined,
        linkedType:section === 'calendar' ? linkedType || undefined : undefined,
        linkedId:section === 'calendar' ? linkedId.trim() || undefined : undefined,
        status:'Scheduled', reminderMinutes:reminder, note:note.trim(),
      })
      notify({ title:result.ok ? `${copy.fixedType ?? 'Schedule item'} added` : 'Schedule item not added', detail:result.message, tone:result.ok ? 'success' : 'warning' })
      if (result.ok) close()
    } finally { setSaving(false) }
  }
  const CategoryIcon = section === 'meetings' ? Users : section === 'maintenance' ? Settings : CalendarDays

  return <Drawer open={open} onClose={close} title={copy.drawerTitle} description={copy.drawerDescription} width={section === 'calendar' ? 'xl' : 'lg'} footer={<>
    <Button onClick={close} disabled={saving}>Cancel</Button>
    <Button variant="primary" className={!valid ? 'button-soft-disabled' : ''} data-incomplete={!valid} disabled={saving} onClick={save}><CalendarDays size={15}/>{saving ? 'Saving…' : valid ? copy.action : 'Show what is missing'}</Button>
  </>}>
    {copy.fixedType && <div className={`schedule-category-banner ${section}`}><span><CategoryIcon size={18}/></span><div><strong>{copy.fixedType}</strong><small>{section === 'meetings' ? 'The title below explains what the meeting is about.' : 'Equipment, vehicle and facility work only.'}</small></div></div>}
    <div className="form-section schedule-form-primary"><SectionHeader title={copy.fixedType ? `${copy.fixedType} details` : 'Activity details'} description="Required fields are marked with an asterisk."/><div className="form-grid">
      <div className={copy.fixedType ? 'form-grid-full' : ''}><label className="field-label" htmlFor="schedule-title">{copy.titleLabel} <span className="field-required">*</span></label><input id="schedule-title" className="field-input" value={title} onChange={(event) => setTitle(event.target.value)} placeholder={copy.titlePlaceholder}/></div>
      {!copy.fixedType && <div><label className="field-label" htmlFor="schedule-type">Activity type</label><AppSelect id="schedule-type" className="field-select" value={type} onChange={(event) => setType(event.target.value as AppointmentType)}>{generalScheduleTypes.map((value) => <option key={value}>{value}</option>)}</AppSelect></div>}
      <div><label className="field-label" htmlFor="schedule-date">Date <span className="field-required">*</span></label><input id="schedule-date" className="field-input" type="date" min={localDateValue()} value={date} onChange={(event) => setDate(event.target.value)}/></div>
      <div><label className="field-label" htmlFor="schedule-start">Time <span className="field-required">*</span></label><input id="schedule-start" className="field-input" type="time" value={start} onChange={(event) => setStart(event.target.value)}/></div>
      <div><label className="field-label" htmlFor="schedule-branch">Managing hub</label><AppSelect id="schedule-branch" className="field-select" value={branch} disabled={!canSwitchBranch || appBranch !== 'all'} onChange={(event) => setBranch(event.target.value as BusinessAppointment['branch'])}><option>Manchester</option><option>Lagos</option><option>Guangzhou</option></AppSelect></div>
      <div><label className="field-label" htmlFor="schedule-place">{copy.placeLabel} <span className="field-required">*</span></label><input id="schedule-place" className="field-input" value={location} onChange={(event) => setLocation(event.target.value)} placeholder={section === 'meetings' ? 'Office, meeting room or online' : section === 'maintenance' ? 'Asset, workshop or hub area' : 'Office, hub or online'}/></div>
      <div><label className="field-label" htmlFor="schedule-attendee">{copy.peopleLabel}</label><input id="schedule-attendee" className="field-input" value={attendee} onChange={(event) => setAttendee(event.target.value)} placeholder={section === 'meetings' ? 'Names or team' : 'Person, team or supplier'}/></div>
      <div><label className="field-label" htmlFor="schedule-contact">Contact</label><input id="schedule-contact" className="field-input" value={contact} onChange={(event) => setContact(event.target.value)} placeholder="Email or phone number"/></div>
      <div><label className="field-label" htmlFor="schedule-reminder">Reminder</label><AppSelect id="schedule-reminder" className="field-select" value={reminder} onChange={(event) => setReminder(Number(event.target.value))}><option value="0">No reminder</option><option value="15">15 minutes</option><option value="30">30 minutes</option><option value="60">1 hour</option><option value="1440">1 day</option></AppSelect></div>
      <div className="form-grid-full"><label className="field-label" htmlFor="schedule-note">{copy.noteLabel}</label><textarea id="schedule-note" className="field-textarea" value={note} onChange={(event) => setNote(event.target.value)} placeholder={copy.notePlaceholder}/></div>
    </div></div>
    {section === 'calendar' && <div className="form-section"><SectionHeader title="Linked record" description="Shown only in All schedule when this activity belongs to another record."/><div className="form-grid">
      <div><label className="field-label" htmlFor="schedule-link-type">Record type</label><AppSelect id="schedule-link-type" className="field-select" value={linkedType} onChange={(event) => { setLinkedType(event.target.value as typeof linkedType); setLinkedId('') }}><option value="">No linked record</option><option>Customer</option><option>Customer shipment</option><option value="Shipment">Tracked shipment</option><option>Supplier</option><option>Purchase</option></AppSelect></div>
      <div><label className="field-label" htmlFor="schedule-link">Record</label>{linkOptions.length ? <AppSelect id="schedule-link" className="field-select" value={linkedId} onChange={(event) => setLinkedId(event.target.value)}><option value="">Choose a record</option>{linkOptions.map((item) => <option value={item.id} key={item.id}>{item.label}</option>)}</AppSelect> : <input id="schedule-link" className="field-input" value={linkedId} onChange={(event) => setLinkedId(event.target.value.toUpperCase())} placeholder="Record number"/>}</div>
    </div></div>}
    {validationAttempted && missing.length > 0 && <div className="shipment-validation-panel" role="alert"><CircleAlert size={16}/><div><strong>Complete before scheduling</strong><ul>{missing.map((item) => <li key={item}>{item}</li>)}</ul></div></div>}
    <div className="schedule-form-note"><Clock3 size={16}/><span>{branch} hub · {date ? new Date(`${date}T12:00:00`).toLocaleDateString('en-GB', { day:'numeric', month:'short', year:'numeric' }) : 'Choose a date'} · {start}</span></div>
  </Drawer>
}

export default function SchedulePage() {
  const { appointments } = useBusinessOperations()
  const { pickupBookings } = useOperations()
  const { hasPermission } = useAuth()
  const { branch:appBranch, canSwitchBranch } = useApp()
  const location = useLocation()
  const navigate = useNavigate()
  const { appointmentId } = useParams()
  const raw = location.pathname.split('/')[2] || 'calendar'
  const section: ScheduleSection = raw === 'meetings' || raw === 'maintenance' ? raw : 'calendar'
  const copy = sectionCopy[section]
  const today = localDateValue()
  const [query, setQuery] = useState('')
  const [branch, setBranch] = useState('All')
  const [status, setStatus] = useState('All')
  const [date, setDate] = useState(today)
  const [monthCursor, setMonthCursor] = useState(() => { const now = new Date(); return new Date(now.getFullYear(), now.getMonth(), 1) })
  const [newOpen, setNewOpen] = useState(false)
  const selected = appointments.find((item) => item.id === appointmentId) ?? null
  const combinedAppointments = useMemo(() => [
    ...appointments.filter((item) => item.type !== 'Pickup'),
    ...pickupBookings.map(pickupAsAppointment),
  ], [appointments, pickupBookings])
  const filtered = useMemo(() => combinedAppointments.filter((item) => {
    const matchesBranch = branch === 'All' || item.branch === branch
    const matchesQuery = `${item.id} ${item.title} ${item.type} ${item.owner} ${item.attendeeName} ${item.location} ${item.linkedId ?? ''}`.toLowerCase().includes(query.trim().toLowerCase())
    return matchesBranch && matchesQuery
  }), [branch, combinedAppointments, query])
  const visible = useMemo(() => filtered
    .filter((item) => section === 'meetings' ? item.type === 'Boss meeting' : section === 'maintenance' ? item.type === 'Maintenance' : true)
    .filter((item) => status === 'All' || item.status === status)
    .sort((a, b) => `${a.date}T${a.startTime}`.localeCompare(`${b.date}T${b.startTime}`)), [filtered, section, status])
  const selectedDateItems = visible.filter((item) => item.date === date).sort((a, b) => a.startTime.localeCompare(b.startTime))
  const rows = visible.map((item) => ({ Schedule:item.id, Title:item.title, Type:item.type, Date:item.date, Time:item.startTime, TimeZone:item.timeZone, Branch:item.branch, Place:item.location, Responsible:item.owner, People:item.attendeeName, ...(section === 'calendar' ? { LinkedRecord:item.linkedId ?? '' } : {}), Status:item.status, ReminderMinutes:item.reminderMinutes }))
  const calendarYear = monthCursor.getFullYear()
  const calendarMonth = monthCursor.getMonth()
  const monthDays = new Date(calendarYear, calendarMonth + 1, 0).getDate()
  const leadingDays = (new Date(calendarYear, calendarMonth, 1).getDay() + 6) % 7
  const calendarCells: Array<number | null> = [...Array.from({ length:leadingDays }, () => null), ...Array.from({ length:monthDays }, (_, index) => index + 1)]
  const monthLabel = monthCursor.toLocaleDateString('en-GB', { month:'long', year:'numeric' })
  const moveMonth = (offset: number) => { const next = new Date(calendarYear, calendarMonth + offset, 1); setMonthCursor(next); setDate(localDateValue(next)) }
  const showToday = () => { const now = new Date(); setMonthCursor(new Date(now.getFullYear(), now.getMonth(), 1)); setDate(localDateValue(now)) }
  const pages = usePagination(visible, 10, `${section}-${query}-${branch}-${status}`)
  const focusedOverview = useMemo(() => {
    let open = 0
    let completed = 0
    let cancelled = 0
    for (const item of visible) {
      if (item.status === 'Completed') completed += 1
      else if (item.status === 'Cancelled') cancelled += 1
      else open += 1
    }
    const next = visible.find((item) => item.date >= today && !['Completed', 'Cancelled'].includes(item.status)) ?? null
    return { open, completed, cancelled, next }
  }, [today, visible])
  const stats = [
    { label:'Pickup bookings', value:String(pickupBookings.filter((item) => item.status === 'Booked').length), meta:'Waiting to be collected', icon:Truck },
    { label:'Boss meetings', value:String(combinedAppointments.filter((item) => item.type === 'Boss meeting' && !['Completed', 'Cancelled'].includes(item.status)).length), meta:'Leadership schedule', icon:Users },
    { label:'Maintenance', value:String(combinedAppointments.filter((item) => item.type === 'Maintenance' && !['Completed', 'Cancelled'].includes(item.status)).length), meta:'Equipment and facilities', icon:Settings },
    { label:'Open activities', value:String(combinedAppointments.filter((item) => !['Completed', 'Cancelled'].includes(item.status)).length), meta:'Across the full schedule', icon:CircleAlert },
  ]

  const filters = <FilterBar
    searchValue={query}
    onSearchChange={setQuery}
    searchPlaceholder={section === 'meetings' ? 'Search meeting title, person or place…' : section === 'maintenance' ? 'Search maintenance work, person or place…' : 'Search title, type, person, place or linked record…'}
    selects={[
      { label:'Status', value:status, onChange:setStatus, options:['All','Scheduled','Confirmed','In progress','Completed','Cancelled'] },
      ...(canSwitchBranch && appBranch === 'all' ? [{ label:'Hub', value:branch, onChange:setBranch, options:['All','Manchester','Lagos','Guangzhou'] }] : []),
    ]}
    onClear={() => { setQuery(''); setStatus('All'); setBranch('All') }}
  />

  return <>
    <PageHeader eyebrow={copy.eyebrow} title={copy.title} description={copy.description} actions={<><ExportMenu filename={`schedule-${section}`} rows={rows}/>{hasPermission('schedule:manage') && <Button variant="primary" onClick={() => setNewOpen(true)}><Plus size={15}/>{copy.action}</Button>}</>}/>
    {section === 'calendar' && <div className="schedule-source-strip"><div><CalendarDays size={18}/><span><strong>All schedule is the combined view</strong><small>Book pickups on Pickups; add meetings and maintenance on their own pages. They appear here automatically.</small></span></div><Button size="sm" onClick={() => navigate('/schedule/pickups')}>Open pickups</Button></div>}
    {section === 'calendar' && <><div className="mini-stat-grid schedule-stat-grid calendar">{stats.map((item) => { const Icon = item.icon; return <Card className="mini-stat" key={item.label}><div className="mini-stat-head"><span>{item.label}</span><Icon size={15}/></div><strong>{item.value}</strong><small>{item.meta}</small></Card> })}</div>{filters}</>}
    {section === 'calendar' ? <div className="schedule-grid">
      <Card className="business-calendar"><div className="business-calendar-head"><div><span>Month view</span><h2>{monthLabel}</h2></div><div><Button size="icon" aria-label="Previous month" onClick={() => moveMonth(-1)}><ChevronLeft size={15}/></Button><Button size="sm" onClick={showToday}>Today</Button><Button size="icon" aria-label="Next month" onClick={() => moveMonth(1)}><ChevronRight size={15}/></Button></div></div><div className="business-calendar-weekdays">{weekdays.map((item) => <span key={item}>{item}</span>)}</div><div className="business-calendar-days">{calendarCells.map((day, index) => { if (day === null) return <div key={`empty-${index}`} className="business-calendar-empty"/>; const dayValue = monthDateValue(calendarYear, calendarMonth, day); return <button key={dayValue} className={`${date === dayValue ? 'selected' : ''} ${dayValue === today ? 'today' : ''}`} onClick={() => setDate(dayValue)}><span>{day}</span><div>{filtered.filter((item) => item.date === dayValue).slice(0, 3).map((item) => <i key={item.id} className={`calendar-dot ${item.type === 'Pickup' ? 'sales' : item.type === 'Maintenance' ? 'purchase' : item.type === 'Boss meeting' ? 'shipment' : ''}`} title={item.title}/>)}</div></button> })}</div></Card>
      <Card className="daily-agenda"><SectionHeader title={new Date(`${date}T12:00:00`).toLocaleDateString('en-GB', { weekday:'long', day:'numeric', month:'long', year:'numeric' })} description={`${selectedDateItems.length} scheduled item${selectedDateItems.length === 1 ? '' : 's'}`}/><div className="agenda-list">{selectedDateItems.map((item) => <button key={item.id} onClick={() => item.type === 'Pickup' ? navigate('/schedule/pickups') : navigate(`/schedule/calendar/${item.id}`)}><time>{item.startTime}</time><i/><div><strong>{item.title}</strong><span>{item.type} · {item.owner}</span><small><MapPin size={10}/>{item.location}</small></div><StatusPill tone={tone(item.status)}>{item.status}</StatusPill></button>)}</div>{!selectedDateItems.length && <EmptyState compact tone="calendar" icon={<CalendarDays size={19}/>} eyebrow="Day is clear" title="Nothing scheduled" description="Choose another date or add an activity from its schedule page."/>}</Card>
    </div> : <ScheduleWorkspace
      tone={section}
      icon={section === 'meetings' ? Users : Settings}
      title={section === 'meetings' ? 'Meeting list' : 'Maintenance list'}
      description={section === 'meetings' ? 'Leadership meetings in clear date and time order.' : 'Planned work for equipment, vehicles and facilities.'}
      count={visible.length}
      countLabel={section === 'meetings' ? (visible.length === 1 ? 'meeting' : 'meetings') : (visible.length === 1 ? 'item' : 'items')}
      controls={filters}
      pagination={{ page:pages.page, pageSize:pages.pageSize, total:visible.length, onPageChange:pages.setPage, onPageSizeChange:pages.setPageSize, noun:section === 'meetings' ? 'meetings' : 'maintenance items' }}
      aside={<>
        <section className="schedule-insight-card">
          <header className="schedule-insight-head"><h3>Schedule overview</h3><p>Based on the current filters</p></header>
          <div className="schedule-insight-list">
            <div className="schedule-insight-row"><span className="schedule-insight-icon active"><Clock3 size={16}/></span><span><strong>Open</strong><small>Still scheduled or in progress</small></span><b>{focusedOverview.open}</b></div>
            <div className="schedule-insight-row"><span className="schedule-insight-icon completed"><CheckCircle2 size={16}/></span><span><strong>Completed</strong><small>Finished schedule records</small></span><b>{focusedOverview.completed}</b></div>
            <div className="schedule-insight-row"><span className="schedule-insight-icon cancelled"><CircleAlert size={16}/></span><span><strong>Cancelled</strong><small>Kept for accountability</small></span><b>{focusedOverview.cancelled}</b></div>
          </div>
        </section>
        <section className="schedule-insight-card">
          <header className="schedule-insight-head"><h3>Next scheduled</h3><p>Nearest open item in this view</p></header>
          {focusedOverview.next ? <button type="button" className="schedule-next-event" onClick={() => navigate(`/schedule/${section}/${focusedOverview.next?.id}`)}>
            <span className="schedule-record-date"><strong>{new Date(`${focusedOverview.next.date}T12:00:00`).toLocaleDateString('en-GB', { day:'2-digit' })}</strong><small>{new Date(`${focusedOverview.next.date}T12:00:00`).toLocaleDateString('en-GB', { month:'short' })}</small></span>
            <span><strong>{focusedOverview.next.title}</strong><small><Clock3 size={11}/>{focusedOverview.next.startTime} · {focusedOverview.next.branch}</small><small><MapPin size={11}/>{focusedOverview.next.location}</small></span>
            <ChevronRight size={16}/>
          </button> : <EmptyState compact tone={section} className="schedule-next-empty" icon={<CheckCircle2 size={19}/>} eyebrow="Schedule clear" title="Nothing open ahead" description="New scheduled work will appear here."/>}
        </section>
      </>}
    >
      {visible.length ? <><div className="schedule-record-head" aria-hidden="true"><span>Date</span><span>{section === 'meetings' ? 'Meeting' : 'Maintenance work'}</span><span>{copy.peopleLabel}</span><span>{copy.placeLabel}</span><span>Status</span><span/></div><div className="schedule-record-list">{pages.pageItems.map((item) => <button className="schedule-record-row" key={item.id} onClick={() => navigate(`/schedule/${section}/${item.id}`)}><span className="schedule-record-date"><strong>{new Date(`${item.date}T12:00:00`).toLocaleDateString('en-GB', { day:'2-digit' })}</strong><small>{new Date(`${item.date}T12:00:00`).toLocaleDateString('en-GB', { month:'short' })}</small></span><span className="schedule-record-main"><strong>{item.title}</strong><small><Clock3 size={11}/>{item.startTime} · {item.timeZone}</small></span><span className="schedule-record-meta"><small>{copy.peopleLabel}</small><strong>{item.attendeeName}</strong></span><span className="schedule-record-meta"><small>{copy.placeLabel}</small><strong>{item.branch} · {item.location}</strong></span><StatusPill tone={tone(item.status)}>{item.status}</StatusPill><ChevronRight size={16}/></button>)}</div></> : <ScheduleWorkspaceEmpty
        tone={section}
        icon={section === 'meetings' ? Users : Settings}
        eyebrow={query || status !== 'All' || branch !== 'All' ? 'No filter results' : section === 'meetings' ? 'Meeting schedule ready' : 'Maintenance schedule ready'}
        title={section === 'meetings' ? 'No boss meetings to show' : 'No maintenance work to show'}
        description={query || status !== 'All' || branch !== 'All' ? 'Clear the filters to see every matching schedule item.' : section === 'meetings' ? 'Schedule the first leadership meeting when a date is agreed.' : 'Add the first maintenance task when work needs to be planned.'}
        action={hasPermission('schedule:manage') ? <Button variant="primary" onClick={() => setNewOpen(true)}><Plus size={14}/>{copy.action}</Button> : undefined}
      />}
    </ScheduleWorkspace>}
    <ScheduleDetails item={selected} onClose={() => navigate(`/schedule/${section}`)} showLinkedRecord={section === 'calendar'}/>
    <NewScheduleDrawer open={newOpen} section={section} onClose={() => setNewOpen(false)}/>
  </>
}
