import {
  Banknote, Box, CheckCircle2, ChevronRight, FileClock, Filter, KeyRound,
  LogIn, MapPin, MonitorSmartphone, ShieldCheck,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import {
  Avatar, Button, Card, EmptyState, ExportMenu, FilterBar, Modal, PageHeader,
  Pagination, SectionHeader, StatusPill,
} from '../components/ui'
import { useOperations } from '../context/OperationsContext'
import { usePagination } from '../hooks/usePagination'
import { auditTimeParts } from '../lib/audit-display'
import type { AuditEvent } from '../types'

const categories = ['All', 'Login', 'Shipments', 'Finance', 'Access', 'Sales', 'Clients', 'Operations'] as const

function amountLabel(event: AuditEvent) {
  if (event.amount === undefined) return undefined
  try {
    return new Intl.NumberFormat('en-GB', {
      style:'currency', currency:event.currency || 'GBP', maximumFractionDigits:2,
    }).format(event.amount)
  } catch {
    return `${event.currency || ''} ${event.amount.toLocaleString('en-GB')}`.trim()
  }
}

function ActivityDetailModal({ event, onClose }: { event: AuditEvent | null; onClose: () => void }) {
  if (!event) return null
  const when = auditTimeParts(event)
  const amount = amountLabel(event)
  const detailEntries = Object.entries(event.details ?? {})
  return <Modal open onClose={onClose} title={event.action} description={event.description ?? event.summary} width="lg" footer={<Button variant="primary" onClick={onClose}>Done</Button>}>
    <div className="audit-detail-hero">
      <div className="audit-detail-person"><Avatar initials={event.initials} size="lg" tone={event.tone}/><div><span>Responsible person</span><strong>{event.actor}</strong><small>{event.actorRole ?? 'Staff'} · {event.location}</small></div></div>
      <div className="audit-detail-status"><StatusPill tone={event.result === 'Failed' ? 'red' : 'green'}><CheckCircle2 size={12}/>{event.result ?? 'Success'}</StatusPill><span>{when.date} · {when.time}</span></div>
    </div>

    <div className="audit-detail-grid">
      <div><span>Activity type</span><strong>{event.category ?? 'Operations'}</strong></div>
      <div><span>Business record</span><strong>{event.recordName ?? event.recordType ?? event.entity}</strong></div>
      {amount && <div><span>Financial impact</span><strong>{amount}</strong></div>}
      <div><span>Audit integrity</span><strong className={event.integrityValid === false ? 'audit-integrity-failed' : 'audit-integrity-ok'}>{event.integrityValid === false ? 'Needs review' : 'Verified'}</strong></div>
    </div>

    {(event.clientName || event.clientNumber) && <section className="audit-detail-section">
      <SectionHeader title="Client details" description="The person or business record connected to this activity"/>
      <div className="audit-client-card">
        <div><span>Client</span><strong>{event.clientName ?? 'Client record'}</strong><small>{event.clientNumber ?? 'No public client number'}</small></div>
        <dl>
          {event.clientEmail && <div><dt>Email</dt><dd>{event.clientEmail}</dd></div>}
          {event.clientPhone && <div><dt>Phone</dt><dd>{event.clientPhone}</dd></div>}
        </dl>
      </div>
    </section>}

    {detailEntries.length > 0 && <section className="audit-detail-section">
      <SectionHeader title="What was done" description="Business fields recorded in the protected activity log"/>
      <dl className="audit-change-list">{detailEntries.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    </section>}

    <section className="audit-detail-section">
      <SectionHeader title="Session and device" description="Security context captured for this action"/>
      <div className="audit-security-grid">
        <div><MonitorSmartphone size={17}/><span>Device</span><strong>{event.device ?? 'Device not identified'}</strong></div>
        <div><MapPin size={17}/><span>Network / location</span><strong>{[event.ipAddress, event.location].filter(Boolean).join(' · ') || 'Not supplied'}</strong></div>
        <div><ShieldCheck size={17}/><span>Security</span><strong>{event.isNewDevice ? 'New device sign-in' : 'Authenticated staff session'}</strong></div>
      </div>
    </section>
  </Modal>
}

export default function AuditPage() {
  const { auditEvents } = useOperations()
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('All')
  const [selected, setSelected] = useState<AuditEvent | null>(null)

  const visible = useMemo(() => auditEvents.filter((event) => {
    const searchText = `${event.actor} ${event.actorRole} ${event.action} ${event.description} ${event.recordName} ${event.clientName} ${event.clientNumber} ${event.category}`.toLowerCase()
    return searchText.includes(query.trim().toLowerCase()) &&
      (category === 'All' || event.category === category)
  }), [auditEvents, category, query])
  const pages = usePagination(visible, 10, `${query}-${category}`)
  const rows = visible.map((event) => ({
    Time:event.timestamp, Person:event.actor, Role:event.actorRole ?? 'Staff',
    Activity:event.action, Category:event.category ?? 'Operations',
    Client:event.clientName ?? '', Record:event.recordName ?? event.entity,
    Amount:amountLabel(event) ?? '', Result:event.result ?? 'Success',
  }))
  const count = (name: AuditEvent['category']) => auditEvents.filter((event) => event.category === name).length
  const clearFilters = () => { setQuery(''); setCategory('All') }

  return <>
    <PageHeader eyebrow="Log" title="Company activity log" description="Login times, shipments, financial changes and sensitive staff actions—grouped into clear business events instead of technical database noise." actions={<ExportMenu filename="company-activity-log" rows={rows}/>}/>
    <div className="mini-stat-grid">
      {[
        {label:'Successful logins',value:String(count('Login')),meta:'One entry per sign-in session',icon:LogIn},
        {label:'Shipment activity',value:String(count('Shipments')),meta:'Shipments, manifests and pickups',icon:Box},
        {label:'Financial changes',value:String(count('Finance')),meta:'Payments, invoices and purchases',icon:Banknote},
        {label:'Sensitive access',value:String(count('Access')),meta:'Staff and permission changes',icon:KeyRound},
      ].map((stat) => { const Icon=stat.icon; return <Card className="mini-stat" key={stat.label}><div className="mini-stat-head"><span>{stat.label}</span><Icon size={15}/></div><strong>{stat.value}</strong><small>{stat.meta}</small></Card> })}
    </div>
    <FilterBar searchValue={query} onSearchChange={setQuery} searchPlaceholder="Search person, client, reference or activity…" selects={[{label:'Activity type',value:category,onChange:setCategory,options:categories}]} onClear={clearFilters}/>
    <Card className="data-card audit-activity-card">
      {visible.length ? <div className="table-scroll"><table className="data-table audit-activity-table">
        <thead><tr><th>When</th><th>Responsible person</th><th>Activity</th><th>Client / record</th><th>Impact</th><th><span className="sr-only">Open details</span></th></tr></thead>
        <tbody>{pages.pageItems.map((event) => {
          const when = auditTimeParts(event)
          return <tr key={event.id} className="audit-activity-row" role="button" tabIndex={0} aria-label={`Open details for ${event.action}`} onClick={() => setSelected(event)} onKeyDown={(keyboardEvent) => { if (keyboardEvent.key === 'Enter' || keyboardEvent.key === ' ') { keyboardEvent.preventDefault(); setSelected(event) } }}>
            <td><strong>{when.time}</strong><span>{when.date}</span></td>
            <td><div className="entity-cell"><Avatar initials={event.initials} size="sm" tone={event.tone}/><div><strong>{event.actor}</strong><span>{event.actorRole ?? 'Staff'}</span></div></div></td>
            <td><strong>{event.action}</strong><span>{event.description ?? event.summary}</span></td>
            <td><strong>{event.clientName ?? event.recordName ?? event.entity}</strong><span>{event.clientNumber ?? event.recordType ?? event.category}</span></td>
            <td>{amountLabel(event) ? <strong>{amountLabel(event)}</strong> : <StatusPill tone={event.category === 'Login' ? 'blue' : 'green'}>{event.category ?? 'Operations'}</StatusPill>}</td>
            <td><ChevronRight size={17} aria-hidden="true"/></td>
          </tr>
        })}</tbody>
      </table></div> : <EmptyState icon={<FileClock size={21}/>} eyebrow={auditEvents.length ? 'No filter results':'Activity workspace ready'} title={auditEvents.length ? 'No activities match':'No meaningful activity yet'} description={auditEvents.length ? 'Clear the filter or search with fewer words.':'Successful logins and important company transactions will appear here automatically.'} action={auditEvents.length ? <Button onClick={clearFilters}><Filter size={13}/>Clear filters</Button> : undefined}/>}
      <Pagination {...pages} itemLabel="activities"/>
    </Card>
    <div className="audit-protection-note"><ShieldCheck size={17}/><div><strong>Protected, concise and audit-ready</strong><p>Technical child rows remain tamper-evident in the database, while this screen groups them into one business activity. Passwords, tokens and complete payment secrets are never displayed.</p></div></div>
    <ActivityDetailModal event={selected} onClose={() => setSelected(null)}/>
  </>
}
