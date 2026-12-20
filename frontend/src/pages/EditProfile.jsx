import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Loader2, AlertCircle, Camera, Trash2, Save, ArrowLeft } from 'lucide-react'
import Page from '../components/Page'
import { Avatar } from '../components/UserMenu'
import { useAuth, useRequireLogin } from '../components/AuthProvider'
import { STATE_NAMES } from '../lib/dishes'
import { checkCover, uploadAvatar } from '../lib/media'
import { api } from '../api'

export default function EditProfile() {
  const { user, ready, profile, setProfile } = useAuth()
  const requireLogin = useRequireLogin()
  const navigate = useNavigate()
  const fileRef = useRef(null)
  const [form, setForm] = useState(null)
  const [busy, setBusy] = useState(false)
  const [photoBusy, setPhotoBusy] = useState(0) // 0 idle, else progress 0.01..1
  const [error, setError] = useState('')

  useEffect(() => {
    if (ready && !user) requireLogin()
  }, [ready, user, requireLogin])

  useEffect(() => {
    if (!user || form) return
    api
      .me()
      .then((r) => {
        setProfile(r.profile)
        const p = r.profile
        setForm({ display_name: p.display_name || user.username, bio: p.bio || '', state: p.state || '', city: p.city || '' })
      })
      .catch((e) => setError(e.message))
  }, [user, form, setProfile])

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  const save = async (e) => {
    e.preventDefault()
    setError('')
    if (!form.display_name.trim()) return setError('Please add a display name.')
    setBusy(true)
    try {
      const r = await api.profileUpdate(form)
      setProfile(r.profile)
      navigate(`/u/${user.username}`)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const pickPhoto = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    const bad = checkCover(file)
    if (bad) return setError(bad)
    setError('')
    setPhotoBusy(0.01)
    try {
      setProfile(await uploadAvatar(file, (p) => setPhotoBusy(Math.max(0.01, p))))
    } catch (err) {
      setError(err.message)
    } finally {
      setPhotoBusy(0)
    }
  }

  const removePhoto = async () => {
    setError('')
    setPhotoBusy(0.01)
    try {
      setProfile((await api.avatarRemove()).profile)
    } catch (err) {
      setError(err.message)
    } finally {
      setPhotoBusy(0)
    }
  }

  if (!user || !form)
    return (
      <Page className="grid place-items-center py-32">
        {error ? <p className="text-chili-700">{error}</p> : <Loader2 className="size-8 animate-spin text-saffron-500" />}
      </Page>
    )

  return (
    <Page title="Edit profile" className="max-w-2xl w-full mx-auto px-4 sm:px-6 py-8">
      <Link to={`/u/${user.username}`} className="inline-flex items-center gap-1.5 text-sm font-semibold text-saffron-700 hover:gap-2.5 transition-all">
        <ArrowLeft className="size-4" /> Back to my profile
      </Link>
      <form onSubmit={save} className="card mt-4 p-6 sm:p-8 space-y-5">
        <div>
          <p className="eyebrow">Apne baare mein</p>
          <h1 className="mt-1 font-display text-3xl">Edit profile</h1>
        </div>

        <div className="flex items-center gap-4">
          <div className="relative">
            <Avatar name={form.display_name} url={profile?.avatar_url} size="size-24" className="text-4xl" />
            {photoBusy > 0 && (
              <span className="absolute inset-0 grid place-items-center rounded-full bg-ink-900/40 text-cream-50 text-sm font-semibold">
                {Math.round(photoBusy * 100)}%
              </span>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-ghost" onClick={() => fileRef.current?.click()} disabled={photoBusy > 0}>
              <Camera className="size-4" /> {profile?.avatar_url ? 'Change photo' : 'Add photo'}
            </button>
            {profile?.avatar_url && (
              <button type="button" className="btn-ghost" onClick={removePhoto} disabled={photoBusy > 0}>
                <Trash2 className="size-4" /> Remove
              </button>
            )}
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={pickPhoto} />
            <p className="w-full text-xs text-ink-500">Optional. JPG, PNG or WebP; resized in your browser.</p>
          </div>
        </div>

        <label className="block">
          <span className="block text-sm font-semibold text-ink-700 mb-1.5">Display name</span>
          <input className="input" value={form.display_name} onChange={set('display_name')} maxLength={60} />
        </label>
        <label className="block">
          <span className="block text-sm font-semibold text-ink-700 mb-1.5">Bio</span>
          <textarea className="input min-h-24" value={form.bio} onChange={set('bio')} maxLength={300} placeholder="Nani ke haath ka khana, ab mere haath se…" />
          <span className="mt-1 block text-right text-xs text-ink-500">{form.bio.length}/300</span>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="block text-sm font-semibold text-ink-700 mb-1.5">Home state</span>
            <select className="input" value={form.state} onChange={set('state')}>
              <option value="">Select</option>
              {STATE_NAMES.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="block text-sm font-semibold text-ink-700 mb-1.5">City</span>
            <input className="input" value={form.city} onChange={set('city')} maxLength={60} placeholder="e.g. Patna" />
          </label>
        </div>

        {error && (
          <p className="flex items-center gap-2 text-sm text-chili-700">
            <AlertCircle className="size-4" /> {error}
          </p>
        )}
        <button className="btn-primary" disabled={busy}>
          {busy ? <Loader2 className="size-5 animate-spin" /> : <Save className="size-5" />} Save profile
        </button>
      </form>
    </Page>
  )
}
