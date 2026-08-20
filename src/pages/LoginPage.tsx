import { motion } from 'motion/react'
import { ArrowRight, LockKeyhole, ShieldCheck, UserRoundCheck } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { BrandArtwork, BrandMark } from '../components/BrandLogo'
import { PasswordInput } from '../components/PasswordInput'
import { Button } from '../components/ui'
import { useAuth } from '../context/AuthContext'

export default function LoginPage() {
  const { user, login, defaultPath } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  if (user) return <Navigate to={defaultPath} replace />

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError('')
    setLoading(true)
    try {
      await login(email, password)
      const requested = (location.state as { from?: string } | null)?.from
      navigate(requested ?? '/overview', { replace:true })
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Sign-in failed. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return <main className="auth-page">
    <section className="auth-story">
      <BrandArtwork className="auth-logo-watermark" decorative />
      <div className="auth-brand"><BrandMark /><div><strong>BiGSAM</strong><span>Global Logistics · Staff dashboard</span></div></div>
      <div className="auth-story-copy">
        <p className="eyebrow">One secure workspace</p>
        <h1>Move goods.<br/>Keep everyone informed.</h1>
        <p>Track sales, customers, warehouse goods, shipments, money and staff work from one clear place.</p>
        <div className="auth-proof">
          <div><ShieldCheck size={17} /><span><strong>Role-based access</strong>People only see the work their role allows.</span></div>
          <div><LockKeyhole size={17} /><span><strong>Safe sessions</strong>Tokens stay in memory and sessions close after inactivity.</span></div>
          <div><UserRoundCheck size={17} /><span><strong>Full action history</strong>Important changes keep the user, time and reason.</span></div>
        </div>
      </div>
      <div className="auth-branches"><span>Manchester</span><span>Lagos</span><span>Guangzhou</span></div>
    </section>
    <section className="auth-panel">
      <motion.div className="auth-card" initial={{ opacity:0, y:14 }} animate={{ opacity:1, y:0 }}>
        <div className="auth-mobile-brand"><BrandMark /><div><strong>BiGSAM</strong><span>Global Logistics</span></div></div>
        <p className="eyebrow">Staff sign in</p>
        <h2>Welcome back</h2>
        <p className="auth-help">Your login decides which pages and actions you can use.</p>
        <form onSubmit={submit} noValidate>
          <label className="field-label" htmlFor="login-email">Work email</label>
          <input id="login-email" className="field-input auth-input" type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="username" spellCheck={false} />
          <label className="field-label mt-4" htmlFor="login-password">Password</label>
          <PasswordInput id="login-password" className="field-input auth-input" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" visibilityLabel="sign-in password" />
          {error && <div className="auth-error" role="alert">{error}</div>}
          <Button type="submit" variant="primary" className="mt-5 w-full" loading={loading}>Sign in <ArrowRight size={15} /></Button>
        </form>
        <p className="auth-foot">Never share your password. BiGSAM staff will never ask for it.</p>
      </motion.div>
    </section>
  </main>
}
