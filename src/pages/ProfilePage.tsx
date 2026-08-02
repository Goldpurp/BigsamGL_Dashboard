import { KeyRound, Laptop, LogOut, Mail, MapPin, ShieldCheck, UserRound } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Avatar, Button, Card, ConfirmDialog, PageHeader, SectionHeader, StatusPill } from '../components/ui'
import { useApp } from '../context/AppContext'
import { useAuth } from '../context/AuthContext'
import { ApiProblem, apiClient } from '../lib/api-client'

export default function ProfilePage() {
  const { user, logout } = useAuth()
  const { notify } = useApp()
  const navigate = useNavigate()
  const [confirmLogout, setConfirmLogout] = useState(false)
  const [confirmPassword, setConfirmPassword] = useState(false)
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [changingPassword, setChangingPassword] = useState(false)
  if (!user) return null
  return <>
    <PageHeader eyebrow="My account" title="Profile and security" description="Check your account, password and active sign-ins." actions={<Button variant="danger" onClick={() => setConfirmLogout(true)}><LogOut size={15}/>Sign out</Button>}/>
    <div className="settings-grid"><Card><div className="profile-summary"><Avatar initials={user.fullName.split(' ').map((part) => part[0]).join('').slice(0,2)} size="lg" tone="green"/><h3>{user.fullName}</h3><p className="profile-full-identity">{user.email}</p><div className="mt-3 flex justify-center"><StatusPill tone="green">{user.role}</StatusPill></div></div><div className="detail-list profile-identity-list"><div className="detail-row"><span><Mail size={12} className="inline mr-1"/>Email</span><strong>{user.email}</strong></div><div className="detail-row"><span><UserRound size={12} className="inline mr-1"/>Staff reference</span><strong>{user.employeeNumber || 'Not assigned'}</strong></div><div className="detail-row"><span><MapPin size={12} className="inline mr-1"/>Branch</span><strong>{user.branch}</strong></div><div className="detail-row"><span><ShieldCheck size={12} className="inline mr-1"/>Email check</span><strong>{user.emailVerified ? 'Verified':'Not verified'}</strong></div></div></Card><aside className="space-y-3.5"><Card><SectionHeader title="Password" description="Use at least 12 characters"/><div className="form-section"><label className="field-label" htmlFor="current-password">Current password</label><input id="current-password" className="field-input" type="password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} autoComplete="current-password"/><label className="field-label mt-3" htmlFor="new-password">New password</label><input id="new-password" className="field-input" type="password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} autoComplete="new-password"/><Button className="mt-3" disabled={currentPassword.length < 8 || newPassword.length < 12} onClick={() => setConfirmPassword(true)}><KeyRound size={14}/>Check and change</Button></div></Card><Card><SectionHeader title="Active sign-in" description="Current device only"/><div className="side-list"><div className="side-item"><div className="exception-icon tone-green"><Laptop size={15}/></div><div className="side-item-copy"><strong>Safari on macOS</strong><span>{user.branch} · active now</span></div><StatusPill tone="green">This device</StatusPill></div></div></Card></aside></div>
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
