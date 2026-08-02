import { CalendarDays, FileClock, Filter, Globe2, Search, ShieldCheck, UserRoundSearch } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Avatar, Button, Card, EmptyState, ExportMenu, PageHeader, Pagination, StatusPill } from '../components/ui'
import { useApp } from '../context/AppContext'
import { useOperations } from '../context/OperationsContext'
import { usePagination } from '../hooks/usePagination'
import { branchIdFromText } from '../lib/branch-scope'
import { visibleRecordReference } from '../lib/format'
import type { BranchId } from '../types'

const auditHubs: Array<{ label: string; value: BranchId }> = [
  { label: 'All hubs', value: 'all' },
  { label: 'Manchester', value: 'manchester' },
  { label: 'Lagos', value: 'lagos' },
  { label: 'Guangzhou', value: 'guangzhou' },
]

export default function AuditPage() {
  const { auditEvents } = useOperations()
  const { branch, canSwitchBranch } = useApp()
  const [query, setQuery] = useState('')
  const [entity, setEntity] = useState('All')
  const [action, setAction] = useState('All')
  const [auditHub, setAuditHub] = useState<BranchId>('all')

  const entities = useMemo(
    () => [...new Set(auditEvents.map((item) => item.entity))].sort(),
    [auditEvents],
  )
  const visible = auditEvents.filter((event) => {
    const matchesQuery = `${event.actor} ${event.entityId} ${event.action} ${event.entity} ${event.location}`
      .toLowerCase()
      .includes(query.toLowerCase())
    const matchesEntity = entity === 'All' || event.entity === entity
    const matchesAction = action === 'All' || event.action.toLowerCase().includes(action.toLowerCase())
    const eventHub = branchIdFromText(event.location)
    const matchesHub = auditHub === 'all' || eventHub === auditHub
    return matchesQuery && matchesEntity && matchesAction && matchesHub
  })
  const pages = usePagination(visible, 10, `${query}-${entity}-${action}-${auditHub}`)
  const rows = visible.map((event) => ({
    Time: event.timestamp,
    Actor: event.actor,
    Action: event.action,
    Entity: event.entity,
    RecordNumber: visibleRecordReference(event.entityId, event.entity),
    HubAndSession: event.location,
    Result: event.tone === 'red' ? 'Failed' : 'Success',
  }))
  const financial = auditEvents.filter((item) =>
    ['Invoice', 'Receipt', 'Transaction', 'Service price', 'Expense', 'Purchase'].includes(item.entity),
  ).length

  const clearFilters = () => {
    setQuery('')
    setEntity('All')
    setAction('All')
    setAuditHub('all')
  }

  return (
    <>
      <PageHeader
        eyebrow="Audit and safety"
        title="Every important app and data change"
        description="Each hub keeps a separate trail of created, edited, imported, financial and access records. Secrets are excluded."
        actions={<ExportMenu filename="change-history" rows={rows} />}
      />
      <div className="mini-stat-grid">
        {[
          { label: 'Events loaded', value: String(auditEvents.length), meta: branch === 'all' ? 'All selected hubs' : 'Selected hub only', icon: FileClock },
          { label: 'Financial actions', value: String(financial), meta: 'Invoices, receipts and money records', icon: ShieldCheck },
          { label: 'Unique people', value: String(new Set(auditEvents.map((item) => item.actor)).size), meta: 'System workers included', icon: UserRoundSearch },
          { label: 'Security flags', value: String(auditEvents.filter((item) => item.tone === 'red').length), meta: 'Review failed actions', icon: Globe2 },
        ].map((stat) => {
          const Icon = stat.icon
          return (
            <Card className="mini-stat" key={stat.label}>
              <div className="mini-stat-head"><span>{stat.label}</span><Icon size={15} /></div>
              <strong>{stat.value}</strong>
              <small>{stat.meta}</small>
            </Card>
          )
        })}
      </div>
      <div className="audit-filters">
        <div className="search-field">
          <Search size={15} />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Person, record number, hub or action…" />
        </div>
        {canSwitchBranch && branch === 'all' && (
          <select className="field-select" value={auditHub} onChange={(event) => setAuditHub(event.target.value as BranchId)} aria-label="Audit hub">
            {auditHubs.map((item) => <option value={item.value} key={item.value}>{item.label}</option>)}
          </select>
        )}
        <select className="field-select" value={entity} onChange={(event) => setEntity(event.target.value)} aria-label="Record type">
          <option>All</option>
          {entities.map((item) => <option key={item}>{item}</option>)}
        </select>
        <select className="field-select" value={action} onChange={(event) => setAction(event.target.value)} aria-label="Action">
          <option>All</option>
          <option>Create</option>
          <option>Record</option>
          <option>Update</option>
          <option>Delete</option>
          <option>Import</option>
          <option>Resolve</option>
          <option>Suspend</option>
          <option>Reactivate</option>
          <option>Archive</option>
          <option>Void</option>
        </select>
        <Button size="sm" onClick={clearFilters}><Filter size={13} />Clear</Button>
      </div>
      {visible.length ? <Card className="data-card">
        <div className="table-scroll">
          <table className="data-table">
            <thead><tr><th>Time</th><th>Person</th><th>Action</th><th>Record type</th><th>Record number</th><th>Hub / session</th><th>Result</th></tr></thead>
            <tbody>
              {pages.pageItems.map((event) => (
                <tr key={event.id}>
                  <td><strong className="text-slate-700">{event.timestamp.split(', ')[1] ?? event.timestamp}</strong><span className="block text-[9px] text-slate-400">{event.timestamp.includes('Yesterday') ? '12 Jul 2026' : '13 Jul 2026'}</span></td>
                  <td><div className="entity-cell"><Avatar initials={event.initials} size="sm" tone={event.tone} /><div><strong>{event.actor}</strong><span>{event.actor === 'System' ? 'Background worker' : 'Staff account'}</span></div></div></td>
                  <td><strong className="text-slate-700">{event.action}</strong></td>
                  <td>{event.entity}</td>
                  <td className="table-id">{visibleRecordReference(event.entityId, event.entity)}</td>
                  <td>{event.location}</td>
                  <td><StatusPill tone={event.tone === 'red' ? 'red' : 'green'}>{event.tone === 'red' ? 'Failed' : 'Success'}</StatusPill></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pagination {...pages} itemLabel="events" />
      </Card> : <Card><EmptyState icon={<FileClock size={21}/>} eyebrow={auditEvents.length ? 'No filter results':'Audit workspace ready'} title={auditEvents.length ? 'No audit events match':'No audit events yet'} description={auditEvents.length ? 'Clear the filters or search with fewer words.':'Staff, financial, access and data changes will build this protected history automatically.'} action={auditEvents.length ? <Button onClick={clearFilters}><Filter size={13}/>Clear filters</Button> : undefined}/></Card>}
      <div className="mt-3.5 flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-4 text-slate-600 shadow-sm">
        <CalendarDays size={16} className="mt-0.5 shrink-0 text-emerald-700" />
        <div>
          <strong className="block text-[11px] text-slate-700">Protected change history</strong>
          <p className="mt-1 text-[10px] leading-4">Passwords, access tokens and full payment secrets are never displayed. The backend can store this same hub, person, action, record and result trail for every database change.</p>
        </div>
      </div>
    </>
  )
}
