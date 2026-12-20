import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { Loader2, AlertCircle, CheckCircle2, LogIn, UserPlus, MailCheck, KeyRound, Eye, EyeOff } from 'lucide-react'
import Page from '../components/Page'
import { Rangoli } from '../components/Patterns'
import { useAuth } from '../components/AuthProvider'
import * as cognito from '../lib/auth'

/** Only allow in-app redirects after login. */
const safeNext = (n) => (n && n.startsWith('/') && !n.startsWith('//') ? n : '/')

function Shell({ eyebrow, title, subtitle, icon: Icon, children }) {
  return (
    <Page title={title} className="w-full max-w-md mx-auto px-4 sm:px-6 py-10">
      <div className="card relative overflow-hidden">
        <div className="relative overflow-hidden bg-saffron-700 text-cream-50 px-6 sm:px-8 pt-7 pb-6">
          <Rangoli className="absolute -right-14 -top-14 size-56 text-cream-50/15 animate-spin-slow" petals={16} />
          <p className="relative font-hand text-xl text-saffron-200">{eyebrow}</p>
          <h1 className="relative mt-1 flex items-center gap-2 font-display text-3xl">
            <Icon className="size-7" /> {title}
          </h1>
          {subtitle && <p className="relative mt-1.5 text-cream-100 text-sm">{subtitle}</p>}
        </div>
        <div className="p-6 sm:p-8">{children}</div>
      </div>
      <p className="mt-5 text-center text-sm text-ink-500">
        Browsing, the India map, recipes and Cook Mode work without an account.{' '}
        <Link to="/" className="font-semibold text-saffron-700">
          Continue as guest
        </Link>
      </p>
    </Page>
  )
}

function Field({ label, hint, ...props }) {
  return (
    <label className="block">
      <span className="block text-sm font-semibold text-ink-700 mb-1.5">{label}</span>
      <input className="input" {...props} />
      {hint && <span className="mt-1 block text-xs text-ink-500">{hint}</span>}
    </label>
  )
}

function PasswordField({ label = 'Password', ...props }) {
  const [show, setShow] = useState(false)
  return (
    <label className="block">
      <span className="block text-sm font-semibold text-ink-700 mb-1.5">{label}</span>
      <span className="relative block">
        <input className="input pr-12" type={show ? 'text' : 'password'} minLength={8} {...props} />
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-ink-500 hover:text-saffron-700 cursor-pointer"
          aria-label={show ? 'Hide password' : 'Show password'}
        >
          {show ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
        </button>
      </span>
    </label>
  )
}

function Msg({ error, info }) {
  if (error)
    return (
      <p role="alert" className="flex items-start gap-2 text-sm text-chili-700">
        <AlertCircle className="size-4 mt-0.5 shrink-0" /> {error}
      </p>
    )
  if (info)
    return (
      <p className="flex items-start gap-2 text-sm text-cardamom-500">
        <CheckCircle2 className="size-4 mt-0.5 shrink-0" /> {info}
      </p>
    )
  return null
}

function useForm(initial) {
  const [form, setForm] = useState(initial)
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))
  return [form, set, setForm]
}

export function Login() {
  const { signIn } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const next = safeNext(params.get('next'))
  const [form, set] = useForm({ login: params.get('u') || '', password: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    if (!form.login.trim() || !form.password) return setError('Enter your username (or email) and password.')
    setBusy(true)
    try {
      await signIn(form.login.trim(), form.password)
      navigate(next, { replace: true })
    } catch (err) {
      if (err.code === 'UserNotConfirmedException') {
        navigate(`/verify?u=${encodeURIComponent(form.login.trim().toLowerCase())}&next=${encodeURIComponent(next)}`)
        return
      }
      setError(cognito.friendly(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Shell eyebrow="Phir se swagat hai" title="Log in" subtitle="Share recipes, like, comment and follow other home cooks." icon={LogIn}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Username or email" value={form.login} onChange={set('login')} autoComplete="username" autoCapitalize="none" autoFocus />
        <PasswordField value={form.password} onChange={set('password')} autoComplete="current-password" />
        <div className="text-right -mt-1">
          <Link to={`/forgot?u=${encodeURIComponent(form.login)}`} className="text-sm font-semibold text-saffron-700">
            Forgot password?
          </Link>
        </div>
        <Msg error={error} />
        <button className="btn-primary w-full" disabled={busy}>
          {busy ? <Loader2 className="size-5 animate-spin" /> : <LogIn className="size-5" />} Log in
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-ink-700">
        New here?{' '}
        <Link to={`/signup?next=${encodeURIComponent(next)}`} className="font-semibold text-saffron-700">
          Create an account
        </Link>
      </p>
    </Shell>
  )
}

export function Signup() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const next = safeNext(params.get('next'))
  const [form, set] = useForm({ username: '', email: '', password: '', confirm: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    const username = form.username.trim().toLowerCase()
    if (!cognito.USERNAME_RE.test(username)) return setError('Username: 3–20 characters, using a–z, 0–9 or _.')
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) return setError('Please enter a valid email.')
    if (form.password.length < 8) return setError('Password must be at least 8 characters.')
    if (form.password !== form.confirm) return setError('The two passwords do not match.')
    setBusy(true)
    try {
      await cognito.signUp({ username, email: form.email, password: form.password })
      navigate(`/verify?u=${encodeURIComponent(username)}&sent=1&next=${encodeURIComponent(next)}`)
    } catch (err) {
      setError(cognito.friendly(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Shell eyebrow="Rasoi parivaar mein aaiye" title="Sign up" subtitle="We'll email you a code to verify your account." icon={UserPlus}>
      <form onSubmit={submit} className="space-y-4">
        <Field
          label="Username"
          hint="This is your public name in the link: /u/username"
          value={form.username}
          onChange={set('username')}
          autoComplete="username"
          autoCapitalize="none"
          maxLength={20}
          placeholder="e.g. priya_patna"
          autoFocus
        />
        <Field label="Email" type="email" value={form.email} onChange={set('email')} autoComplete="email" placeholder="you@example.com" />
        <PasswordField value={form.password} onChange={set('password')} autoComplete="new-password" />
        <PasswordField label="Confirm password" value={form.confirm} onChange={set('confirm')} autoComplete="new-password" />
        <p className="text-xs text-ink-500 -mt-1">At least 8 characters.</p>
        <Msg error={error} />
        <button className="btn-primary w-full" disabled={busy}>
          {busy ? <Loader2 className="size-5 animate-spin" /> : <UserPlus className="size-5" />} Create account
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-ink-700">
        Already have an account?{' '}
        <Link to={`/login?next=${encodeURIComponent(next)}`} className="font-semibold text-saffron-700">
          Log in
        </Link>
      </p>
    </Shell>
  )
}

export function Verify() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const next = safeNext(params.get('next'))
  const [form, set] = useForm({ username: params.get('u') || '', code: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [info, setInfo] = useState(params.get('sent') ? 'We sent a 6-digit code to your email.' : '')

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    if (!form.username.trim() || !form.code.trim()) return setError('Enter your username and the code from the email.')
    setBusy(true)
    try {
      await cognito.confirmSignUp(form.username.trim().toLowerCase(), form.code)
      navigate(`/login?u=${encodeURIComponent(form.username.trim().toLowerCase())}&next=${encodeURIComponent(next)}`, { replace: true })
    } catch (err) {
      setError(cognito.friendly(err))
    } finally {
      setBusy(false)
    }
  }

  const resend = async () => {
    setError('')
    setInfo('')
    if (!form.username.trim()) return setError('Enter your username first.')
    try {
      await cognito.resendCode(form.username.trim().toLowerCase())
      setInfo('A new code is on its way. Check your inbox (and spam).')
    } catch (err) {
      setError(cognito.friendly(err))
    }
  }

  return (
    <Shell eyebrow="Bas ek kadam aur" title="Verify email" subtitle="Enter the code we emailed you." icon={MailCheck}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Username" value={form.username} onChange={set('username')} autoCapitalize="none" autoComplete="username" />
        <Field
          label="Verification code"
          value={form.code}
          onChange={set('code')}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={8}
          placeholder="123456"
          autoFocus
        />
        <Msg error={error} info={info} />
        <button className="btn-primary w-full" disabled={busy}>
          {busy ? <Loader2 className="size-5 animate-spin" /> : <MailCheck className="size-5" />} Verify
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-ink-700">
        No email?{' '}
        <button type="button" onClick={resend} className="font-semibold text-saffron-700 cursor-pointer">
          Send a new code
        </button>
      </p>
    </Shell>
  )
}

export function Forgot() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [form, set] = useForm({ login: params.get('u') || '', code: '', password: '' })
  const [step, setStep] = useState('ask') // ask -> reset
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')

  const ask = async (e) => {
    e.preventDefault()
    setError('')
    if (!form.login.trim()) return setError('Enter your username or email.')
    setBusy(true)
    try {
      await cognito.forgotPassword(form.login.trim())
      setStep('reset')
      setInfo('If that account exists, we emailed it a reset code.')
    } catch (err) {
      setError(cognito.friendly(err))
    } finally {
      setBusy(false)
    }
  }

  const reset = async (e) => {
    e.preventDefault()
    setError('')
    if (!form.code.trim()) return setError('Enter the code from the email.')
    if (form.password.length < 8) return setError('Password must be at least 8 characters.')
    setBusy(true)
    try {
      await cognito.confirmPassword(form.login.trim(), form.code, form.password)
      navigate(`/login?u=${encodeURIComponent(form.login.trim())}`, { replace: true })
    } catch (err) {
      setError(cognito.friendly(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Shell eyebrow="Koi baat nahi" title="Reset password" subtitle="We'll email you a code to set a new password." icon={KeyRound}>
      {step === 'ask' ? (
        <form onSubmit={ask} className="space-y-4">
          <Field label="Username or email" value={form.login} onChange={set('login')} autoCapitalize="none" autoComplete="username" autoFocus />
          <Msg error={error} />
          <button className="btn-primary w-full" disabled={busy}>
            {busy ? <Loader2 className="size-5 animate-spin" /> : <KeyRound className="size-5" />} Email me a code
          </button>
        </form>
      ) : (
        <form onSubmit={reset} className="space-y-4">
          <Field label="Code" value={form.code} onChange={set('code')} inputMode="numeric" autoComplete="one-time-code" maxLength={8} autoFocus />
          <PasswordField label="New password" value={form.password} onChange={set('password')} autoComplete="new-password" />
          <Msg error={error} info={info} />
          <button className="btn-primary w-full" disabled={busy}>
            {busy ? <Loader2 className="size-5 animate-spin" /> : <KeyRound className="size-5" />} Set new password
          </button>
        </form>
      )}
      <p className="mt-6 text-center text-sm text-ink-700">
        <Link to="/login" className="font-semibold text-saffron-700">
          Back to log in
        </Link>
      </p>
    </Shell>
  )
}
