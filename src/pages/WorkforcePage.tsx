import { Building2, Filter, Mail, MapPin, Plus, ShieldCheck, Target, UserRoundCheck, Users } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Avatar, Button, Card, Drawer, EmptyState, ExportMenu, FilterBar, PageHeader, StatusPill } from '../components/ui'
import { useOperations } from '../context/OperationsContext'
import { useAuth } from '../context/AuthContext'
import type { StaffMember } from '../types'

function accountTone(status: StaffMember['accountStatus']) {
  return status === 'Active' ? 'green' : status === 'Pending' ? 'amber' : 'red'
}

function StaffDrawer({ person, onClose }: { person: StaffMember | null; onClose: () => void }) {
  if (!person) return null
  const reference = person.employeeNumber ?? person.id
  return <Drawer open onClose={onClose} title={person.name} description={`${reference} · ${person.branch}`} width="lg" footer={<Button onClick={onClose}>Close</Button>}>
    <div className="contact-detail-shell">
      <section className="contact-detail-hero workforce-profile-hero">
        <Avatar initials={person.initials} size="lg" tone="blue"/>
        <div className="contact-detail-hero-copy">
          <div className="contact-detail-badges"><span className="contact-type-pill">{person.role}</span><span className="contact-hub-pill"><MapPin size={13}/>{person.branch}</span></div>
          <h3>{person.name}</h3><p>{person.jobTitle} · {person.status}</p><strong className="contact-public-reference">{reference}</strong>
        </div>
        <StatusPill tone={accountTone(person.accountStatus)}>{person.accountStatus}</StatusPill>
      </section>
      <div className="contact-quick-grid">
        <div className="contact-info-card"><span className="contact-info-icon"><Mail size={17}/></span><div><small>Work email</small><strong>{person.email}</strong></div></div>
        <div className="contact-info-card"><span className="contact-info-icon"><Building2 size={17}/></span><div><small>Role and hub</small><strong>{person.role} · {person.branch}</strong></div></div>
        <div className="contact-info-card"><span className="contact-info-icon"><UserRoundCheck size={17}/></span><div><small>Last access</small><strong>{person.lastAccess}</strong></div></div>
        <div className="contact-info-card"><span className="contact-info-icon"><Target size={17}/></span><div><small>Joined</small><strong>{person.joinedAt}</strong></div></div>
      </div>
      <div className="detail-list workforce-detail-list">
        <div className="detail-row"><span>Staff reference</span><strong>{reference}</strong></div>
        <div className="detail-row"><span>Role and access group</span><strong>{person.role}</strong></div>
        <div className="detail-row"><span>Work setting</span><strong>{person.status}</strong></div>
        <div className="detail-row"><span>Created by</span><strong>{person.createdBy}</strong></div>
      </div>
      {person.suspensionReason && <div className="issue-caution"><ShieldCheck size={15}/><p><strong>Access note:</strong> {person.suspensionReason}</p></div>}
    </div>
  </Drawer>
}

export default function WorkforcePage() {
  const [query, setQuery] = useState('')
  const [branch, setBranch] = useState('All')
  const [accountStatus, setAccountStatus] = useState('All')
  const [visibleCount, setVisibleCount] = useState(18)
  const loadMoreRef = useRef<HTMLDivElement | null>(null)
  const [searchParams, setSearchParams] = useSearchParams()
  const { staffMembers } = useOperations()
  const { hasPermission } = useAuth()
  const canManageStaff = hasPermission('workforce:manage')
  const selected = staffMembers.find((item) => item.id === searchParams.get('staff')) ?? null
  const visibleStaff = staffMembers.filter((item) => item.accountStatus !== 'Archived')
  const normalizedQuery = query.trim().toLowerCase()
  const filtered = visibleStaff.filter((item) =>
    `${item.name} ${item.email} ${item.employeeNumber ?? ''} ${item.role} ${item.jobTitle} ${item.branch}`.toLowerCase().includes(normalizedQuery)
      && (branch === 'All' || item.branch === branch)
      && (accountStatus === 'All' || item.accountStatus === accountStatus),
  )
  const displayedStaff = filtered.slice(0, visibleCount)
  const assignedLocations = Array.from(new Set(visibleStaff.map((item) => item.branch))).sort((left, right) => left.localeCompare(right))
  const roleCount = new Set(visibleStaff.map((item) => item.role)).size

  useEffect(() => { setVisibleCount(18) }, [accountStatus, branch, query])
  useEffect(() => {
    if (visibleCount >= filtered.length) return
    const target = loadMoreRef.current
    if (!target || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver((entries) => {
      if (entries[0]?.isIntersecting) setVisibleCount((current) => Math.min(current + 18, filtered.length))
    }, { rootMargin:'260px 0px' })
    observer.observe(target)
    return () => observer.disconnect()
  }, [filtered.length, visibleCount])

  const exportRows = staffMembers.map((item) => ({
    StaffReference:item.employeeNumber ?? item.id, Name:item.name, Email:item.email, Role:item.role,
    JobTitle:item.jobTitle, Branch:item.branch, WorkSetting:item.status, AccountStatus:item.accountStatus, Joined:item.joinedAt, LastAccess:item.lastAccess,
  }))
  const metrics = [
    { label:'Staff profiles', value:String(visibleStaff.length), meta:'Current team directory', icon:Users },
    { label:'Active accounts', value:String(visibleStaff.filter((item) => item.accountStatus === 'Active').length), meta:'Can use the dashboard', icon:UserRoundCheck },
    { label:'Locations', value:String(assignedLocations.length), meta:'Staff access assignments', icon:Building2 },
    { label:'Company roles', value:String(roleCount), meta:'MD, manager, supervisor, secretary and logistics', icon:Target },
  ]
  const clear = () => { setQuery(''); setBranch('All'); setAccountStatus('All') }

  return <>
    <PageHeader eyebrow="Workforce" title="Staff directory and access" description="A full-width operating directory for staff identity, team placement and dashboard access." actions={<><ExportMenu filename="staff-list" rows={exportRows}/>{canManageStaff && <Link to="/admin"><Button variant="primary"><Plus size={15}/>Manage staff</Button></Link>}</>}/>
    <div className="mini-stat-grid">{metrics.map((item) => { const Icon = item.icon; return <Card className="mini-stat" key={item.label}><div className="mini-stat-head"><span>{item.label}</span><Icon size={15}/></div><strong>{item.value}</strong><small>{item.meta}</small></Card> })}</div>
    <FilterBar searchValue={query} onSearchChange={setQuery} searchPlaceholder="Search staff name, email, role or employee number…" selects={[{label:'Hub',value:branch,onChange:setBranch,options:['All',...assignedLocations]},{label:'Account state',value:accountStatus,onChange:setAccountStatus,options:['All','Active','Pending','Suspended']}]} onClear={clear}/>

    <div className="workforce-support-grid">
      <Card className="workforce-safety-card"><span className="workforce-support-icon"><ShieldCheck size={20}/></span><div><strong>Account safety</strong><p>Review admin access every 90 days, end active sessions after suspension, and retain every access change in the audit log.</p></div></Card>
      <Card className="workforce-branch-card"><div><small>Team by assigned location</small><strong>Current staff profiles</strong></div><div className="workforce-branch-counts">{assignedLocations.map((item) => <span key={item}><Building2 size={13}/><b>{item}</b><em>{visibleStaff.filter((person) => person.branch === item).length}</em></span>)}</div></Card>
    </div>

    {filtered.length ? <>
      <div className="workforce-card-grid">{displayedStaff.map((person, index) => <button type="button" className="workforce-staff-card" key={person.id} onClick={() => setSearchParams({ staff:person.id })}>
        <div className="workforce-staff-head"><Avatar initials={person.initials} tone={index % 3 === 0 ? 'green' : index % 3 === 1 ? 'blue' : 'violet'}/><div><strong>{person.name}</strong><span>{person.role}</span></div><StatusPill tone={accountTone(person.accountStatus)}>{person.accountStatus}</StatusPill></div>
        <div className="workforce-staff-ref">{person.employeeNumber ?? person.id}</div>
        <div className="workforce-staff-details"><span><Building2 size={13}/>{person.jobTitle}</span><span><MapPin size={13}/>{person.branch}</span><span><Mail size={13}/>{person.email}</span></div>
        <div className="workforce-staff-foot"><span>{person.status}</span><strong>View staff profile</strong></div>
      </button>)}</div>
      <div ref={loadMoreRef} className="director-infinite-status" aria-live="polite">{visibleCount < filtered.length ? <><span className="director-loading-dot"/>Loading more staff…</> : `All ${filtered.length} staff profile${filtered.length === 1 ? '' : 's'} shown`}</div>
    </> : <Card><EmptyState icon={<Users size={21}/>} eyebrow={visibleStaff.length ? 'No filter results':'Team directory ready'} title={visibleStaff.length ? 'No staff members match':'No staff profiles yet'} description={visibleStaff.length ? 'Clear the filters or try a different role, branch, email or employee number.':'No staff profiles are available for this hub yet.'} action={visibleStaff.length ? <Button onClick={clear}><Filter size={13}/>Clear filters</Button> : canManageStaff ? <Link className="button button-primary button-sm" to="/admin">Manage staff</Link> : undefined}/></Card>}
    <StaffDrawer person={selected} onClose={() => setSearchParams({})}/>
  </>
}
