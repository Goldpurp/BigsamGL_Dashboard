import { Building2, Filter, Plus, Search, ShieldCheck, Target, UserRoundCheck, Users } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Avatar, Button, Card, Drawer, EmptyState, ExportMenu, PageHeader, Pagination, SectionHeader, StatusPill } from '../components/ui'
import { useOperations } from '../context/OperationsContext'
import { usePagination } from '../hooks/usePagination'
import { maskedEmail, safeRecordRef } from '../lib/format'
import type { StaffMember } from '../types'

function accountTone(status: StaffMember['accountStatus']) {
  return status === 'Active' ? 'green' : status === 'Pending' ? 'amber' : 'red'
}

function StaffDrawer({ person, onClose }: { person: StaffMember | null; onClose: () => void }) {
  if (!person) return null
  return (
    <Drawer open onClose={onClose} title={person.name} description={`${safeRecordRef(person.employeeNumber ?? person.id,'Staff')} · ${person.branch}`} width="lg">
      <div className="profile-summary">
        <Avatar initials={person.initials} size="lg" tone="blue"/>
        <h3>{person.name}</h3>
        <p>{maskedEmail(person.email)} · {person.role}</p>
        <div className="mt-3 flex justify-center">
          <StatusPill tone={accountTone(person.accountStatus)}>{person.accountStatus}</StatusPill>
        </div>
      </div>
      <div className="profile-grid">
        <div className="profile-stat"><span>Branch</span><strong>{person.branch}</strong></div>
        <div className="profile-stat"><span>Department</span><strong>{person.department}</strong></div>
      </div>
      <div className="detail-list">
        <div className="detail-row"><span>Staff reference</span><strong>{safeRecordRef(person.employeeNumber ?? person.id,'Staff')}</strong></div>
        <div className="detail-row"><span>Role</span><strong>{person.role}</strong></div>
        <div className="detail-row"><span>Work setting</span><strong>{person.status}</strong></div>
        <div className="detail-row"><span>Joined</span><strong>{person.joinedAt}</strong></div>
        <div className="detail-row"><span>Last access</span><strong>{person.lastAccess}</strong></div>
        <div className="detail-row"><span>Created by</span><strong>{person.createdBy}</strong></div>
      </div>
      {person.suspensionReason && (
        <div className="issue-caution">
          <ShieldCheck size={15}/>
          <p><strong>Access note:</strong> {person.suspensionReason}</p>
        </div>
      )}
    </Drawer>
  )
}

export default function WorkforcePage() {
  const [query, setQuery] = useState('')
  const [searchParams, setSearchParams] = useSearchParams()
  const { staffMembers } = useOperations()
  const selected = staffMembers.find((item) => item.id === searchParams.get('staff')) ?? null
  const visibleStaff = staffMembers.filter((item) => item.accountStatus !== 'Archived')
  const filtered = visibleStaff.filter((item) =>
    `${item.name} ${item.email} ${item.id} ${item.role} ${item.department} ${item.branch}`
      .toLowerCase()
      .includes(query.toLowerCase()),
  )
  const pages = usePagination(filtered, 10, query)
  const branches = new Set(visibleStaff.map((item) => item.branch)).size
  const departments = new Set(visibleStaff.map((item) => item.department)).size
  const exportRows = staffMembers.map((item) => ({
    StaffReference: safeRecordRef(item.employeeNumber ?? item.id, 'Staff'),
    Name: item.name,
    Email: maskedEmail(item.email),
    Role: item.role,
    Department: item.department,
    Branch: item.branch,
    WorkSetting: item.status,
    AccountStatus: item.accountStatus,
    Joined: item.joinedAt,
    LastAccess: item.lastAccess,
  }))

  const metrics = [
    { label:'Staff profiles', value:String(visibleStaff.length), meta:'Current team directory', icon:Users },
    { label:'Active accounts', value:String(visibleStaff.filter((item) => item.accountStatus === 'Active').length), meta:'Can use the dashboard', icon:UserRoundCheck },
    { label:'Branches', value:String(branches), meta:'Manchester, Lagos and Guangzhou', icon:Building2 },
    { label:'Departments', value:String(departments), meta:'Clear team ownership', icon:Target },
  ]

  return (
    <>
      <PageHeader
        eyebrow="Workforce"
        title="Staff directory and access"
        description="Find staff details, roles, branches and account access in one clear list."
        actions={
          <>
            <ExportMenu filename="staff-list" rows={exportRows}/>
            <Link to="/admin"><Button variant="primary"><Plus size={15}/>Manage staff</Button></Link>
          </>
        }
      />
      <div className="mini-stat-grid">
        {metrics.map((item) => {
          const Icon = item.icon
          return (
            <Card className="mini-stat" key={item.label}>
              <div className="mini-stat-head"><span>{item.label}</span><Icon size={15}/></div>
              <strong>{item.value}</strong>
              <small>{item.meta}</small>
            </Card>
          )
        })}
      </div>
      <div className="toolbar">
        <div className="search-field">
          <Search size={15}/>
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Staff name, email, role or employee number…"/>
        </div>
        <button className="filter-button" onClick={() => setQuery('')}><Filter size={14}/>Clear</button>
      </div>
      <div className="workspace-grid">
        <div>
          {filtered.length ? <><div className="staff-grid">
            {pages.pageItems.map((person, index) => (
              <Card className="staff-card" key={person.id} onClick={() => setSearchParams({ staff:person.id })}>
                <div className="staff-card-top">
                  <Avatar initials={person.initials} tone={index % 3 === 0 ? 'green' : index % 3 === 1 ? 'blue' : 'violet'}/>
                  <div className="staff-card-copy"><strong>{person.name}</strong><span>{person.role}</span></div>
                </div>
                <div className="staff-meta">
                  <span>{person.branch} · {safeRecordRef(person.employeeNumber ?? person.id,'Staff')}</span>
                  <StatusPill tone={accountTone(person.accountStatus)}>{person.accountStatus}</StatusPill>
                </div>
                <div className="mt-2 text-[9.5px] text-slate-400">
                  <span className="block">{maskedEmail(person.email)}</span>
                  <span className="mt-1 block">{person.department} · {person.status}</span>
                </div>
              </Card>
            ))}
          </div><Pagination {...pages} itemLabel="staff"/></> : <Card><EmptyState icon={<Users size={21}/>} eyebrow={visibleStaff.length ? 'No search results':'Team directory ready'} title={visibleStaff.length ? 'No staff members match':'No staff profiles yet'} description={visibleStaff.length ? 'Clear the search or try a role, branch, email or employee number.':'Create the first staff account from Admin tools to build this directory.'} action={visibleStaff.length ? <Button onClick={() => setQuery('')}><Filter size={13}/>Clear search</Button> : <Link className="button button-primary button-sm" to="/admin">Manage staff</Link>}/></Card>}
        </div>
        <aside className="space-y-3.5">
          <Card>
            <SectionHeader title="Account safety" description="Simple staff-access checks"/>
            <div className="access-security-list">
              <span><ShieldCheck size={13}/>Review admin access every 90 days</span>
              <span><ShieldCheck size={13}/>End all sessions after suspension</span>
              <span><ShieldCheck size={13}/>Keep staff access changes in the audit log</span>
            </div>
          </Card>
          <Card>
            <SectionHeader title="Team by branch" description="Current staff profiles"/>
            <div className="side-list">
              {['Manchester','Lagos','Guangzhou'].map((branch) => (
                <div className="side-item" key={branch}>
                  <div className="exception-icon tone-blue"><Building2 size={15}/></div>
                  <div className="side-item-copy">
                    <strong>{branch}</strong>
                    <span>{visibleStaff.filter((item) => item.branch === branch).length} staff profiles</span>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </aside>
      </div>
      <StaffDrawer person={selected} onClose={() => setSearchParams({})}/>
    </>
  )
}
