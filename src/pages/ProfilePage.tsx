import { KeyRound, Laptop, LogOut, Mail, MapPin, ShieldCheck, UserRound } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { PasswordInput } from '../components/PasswordInput'
import { Avatar, Button, Card, ConfirmDialog, PageHeader, SectionHeader, StatusPill } from '../components/ui'
import { useApp } from '../context/AppContext'
import { useAuth } from '../context/AuthContext'
import { ApiProblem, apiClient } from '../lib/api-client'
import { activeDeviceCount } from '../lib/active-sessions'
import { branchName } from '../lib/branch-scope'

interface AuthSessionItem {
  id: string
  startedAt: string
  lastSeenAt: string
  deviceType: string
  browser: string
  operatingSystem: string
  branchCode: string
  deviceKey: string
  isCurrent: boolean
}

function currentDeviceLabel(session: AuthSessionItem | undefined) {
  if (!session) return 'Current device details unavailable'
  const browser = session.browser && !session.browser.toLowerCase().startsWith('unknown')
    ? session.browser
    : undefined
  const operatingSystem = session.operatingSystem && !session.operatingSystem.toLowerCase().startsWith('unknown')
    ? session.operatingSystem
    : undefined
  if (browser && operatingSystem) return `${browser} on ${operatingSystem}`
  if (browser) return browser
  if (operatingSystem) return `${session.deviceType || 'Device'} on ${operatingSystem}`
  return `${session.deviceType || 'Current device'} session`
}

export default function ProfilePage() {
  const { user, logout } = useAuth()
  const { notify, branch } = useApp()
  const navigate = useNavigate()
  const [confirmLogout, setConfirmLogout] = useState(false)
  const [confirmPassword, setConfirmPassword] = useState(false)
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [changingPassword, setChangingPassword] = useState(false)
  const currentHub = branchName(branch)
  const sessionsQuery = useQuery({
    queryKey:['profile-security-sessions', user?.id],
    queryFn:() => apiClient.request<AuthSessionItem[]>('/api/auth/sessions'),
    enabled:Boolean(user),
    staleTime:Infinity,
    refetchOnWindowFocus:false,
  })
  const sessions = sessionsQuery.data ?? []
  const deviceCount = activeDeviceCount(sessions)
  const deviceSessions = [...sessions]
    .sort((left, right) => Number(right.isCurrent) - Number(left.isCurrent) ||
      new Date(right.lastSeenAt).getTime() - new Date(left.lastSeenAt).getTime())
    .filter((session, index, all) => all.findIndex((candidate) =>
      (candidate.deviceKey || candidate.id) === (session.deviceKey || session.id)) === index)

  if (!user) return null
  return <>
    <PageHeader eyebrow="My account" title="Profile and security" description="Check your account, password and active sign-ins." actions={<Button variant="danger" onClick={() => setConfirmLogout(true)}><LogOut size={15}/>Sign out</Button>}/>
    <div className="settings-grid"><Card><div className="profile-summary"><Avatar initials={user.fullName.split(' ').map((part) => part[0]).join('').slice(0,2)} size="lg" tone="green"/><h3>{user.fullName}</h3><p className="profile-full-identity">{user.email}</p><div className="mt-3 flex justify-center"><StatusPill tone="green">{user.role === 'LogisticsTeam' ? 'LOGISTICS TEAM' : user.role.toUpperCase()}</StatusPill></div></div><div className="detail-list profile-identity-list"><div className="detail-row"><span><Mail size={12} className="inline mr-1"/>Email</span><strong>{user.email}</strong></div><div className="detail-row"><span><UserRound size={12} className="inline mr-1"/>Staff reference</span><strong>{user.employeeNumber || 'Not assigned'}</strong></div><div className="detail-row"><span><MapPin size={12} className="inline mr-1"/>Current hub</span><strong>{currentHub}</strong></div><div className="detail-row"><span><ShieldCheck size={12} className="inline mr-1"/>Email check</span><strong>{user.emailVerified ? 'Verified':'Not verified'}</strong></div></div></Card><aside className="space-y-3.5"><Card><SectionHeader title="Password" description="Use at least 8 characters"/><div className="form-section"><label className="field-label" htmlFor="current-password">Current password</label><PasswordInput id="current-password" className="field-input" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} autoComplete="current-password" visibilityLabel="current password"/><label className="field-label mt-3" htmlFor="new-password">New password</label><PasswordInput id="new-password" className="field-input" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} autoComplete="new-password" visibilityLabel="new password"/><Button className="mt-3" disabled={currentPassword.length < 8 || newPassword.length < 8} onClick={() => setConfirmPassword(true)}><KeyRound size={14}/>Check and change</Button></div></Card><Card><SectionHeader title="Active devices" description={sessionsQuery.isLoading ? 'Checking signed-in devices…' : `${deviceCount} device${deviceCount === 1 ? '' : 's'} currently signed in to this account`}/><div className="profile-device-count"><span><Laptop size={18}/></span><div><strong>{sessionsQuery.isError ? '—' : deviceCount}</strong><small>Signed-in devices</small></div></div><div className="side-list profile-device-list">{sessionsQuery.isError ? <div className="side-item"><div className="side-item-copy"><strong>Device sessions could not be loaded</strong><span>Reload this profile to retry the security check.</span></div><StatusPill tone="amber">Unavailable</StatusPill></div> : deviceSessions.map((session) => <div className="side-item" key={session.deviceKey || session.id}><div className="exception-icon tone-green"><Laptop size={15}/></div><div className="side-item-copy"><strong>{currentDeviceLabel(session)}</strong><span>{session.branchCode || currentHub} · last active {new Date(session.lastSeenAt).toLocaleString()}</span></div><StatusPill tone={session.isCurrent ? 'green':'slate'}>{session.isCurrent ? 'This device':'Signed in'}</StatusPill></div>)}</div></Card></aside></div>
    <ConfirmDialog open={confirmPassword} onClose={() => !changingPassword && setConfirmPassword(false)} title="Change your password?" description="You will use the new password the next time you sign in." impact="The password is changed securely on the server." phrase="CHANGE" confirmLabel={changingPassword ? 'Changing…':'Change password'} onConfirm={async () => {
      setChangingPassword(true)
      try {
        await apiClient.request<void>('/api/auth/change-password', { method:'POST', body:JSON.stringify({ currentPassword, newPassword }) })
        setCurrentPassword(''); setNewPassword(''); setConfirmPassword(false)
        notify({ title:'Password changed', detail:'Use the new password the next time you sign in.', tone:'success' })
      } catch (error) {
        notify({ title:'Password was not changed', detail:error instanceof ApiProblem ? error.problem.detail ?? error.problem.title : error instanceof Error ? error.message:'Please try again.', tone:'danger' })
      } finally { setChangingPassword(false) }
    }}/>
    <ConfirmDialog open={confirmLogout} onClose={() => setConfirmLogout(false)} title="Sign out now?" description="You will need your work email and password to return." impact="Any unsaved changes will be lost." confirmLabel="Sign out" onConfirm={() => { void logout(); navigate('/login',{ replace:true }) }}/>
  </>
}
