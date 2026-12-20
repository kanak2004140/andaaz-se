import { useEffect, useRef, useState } from 'react'
import { AlertCircle, Camera, Film, Loader2, Trash2, Youtube, X } from 'lucide-react'
import { api } from '../api'
import { checkCover, checkVideo, isYouTube, uploadCover, uploadVideo } from '../lib/media'

/** The recipe video: our own upload (HTML5 player) or a YouTube embed. Renders nothing when there is none. */
export function RecipeVideo({ item, className = '' }) {
  if (item.video_url)
    return (
      <div className={`rounded-2xl overflow-hidden bg-ink-900 shadow-soft ${className}`}>
        <video key={item.video_url} controls playsInline preload="metadata" src={item.video_url} className="w-full max-h-[70vh] bg-black" />
      </div>
    )
  if (item.youtube_id)
    return (
      <div className={`rounded-2xl overflow-hidden bg-ink-900 shadow-soft aspect-video ${className}`}>
        <iframe
          className="w-full h-full"
          src={`https://www.youtube-nocookie.com/embed/${item.youtube_id}?rel=0`}
          title="Recipe video"
          loading="lazy"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
        />
      </div>
    )
  return null
}

const pct = (p) => `${Math.round(p * 100)}%`

/** Add / change / remove the optional cover photo and video on a saved recipe. */
export function MediaEditor({ item, onChange }) {
  const [busy, setBusy] = useState('')
  const [progress, setProgress] = useState(0)
  const [error, setError] = useState('')
  const [yt, setYt] = useState('')
  const coverRef = useRef(null)
  const videoRef = useRef(null)
  const hasVideo = !!(item.video_url || item.youtube_id)

  const run = async (label, fn) => {
    setError('')
    setBusy(label)
    setProgress(0)
    try {
      onChange(await fn())
      setYt('')
    } catch (e) {
      setError(e.message || 'Something went wrong. Please try again.')
    } finally {
      setBusy('')
    }
  }

  const pick = (check, upload, label) => (e) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    const msg = check(f)
    if (msg) return setError(msg)
    run(label, () => upload(item.id, f, setProgress))
  }

  return (
    <div className="space-y-3">
      <input ref={coverRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={pick(checkCover, uploadCover, 'cover')} />
      <input ref={videoRef} type="file" accept="video/mp4,video/webm,.mp4,.webm" className="hidden" onChange={pick(checkVideo, uploadVideo, 'video')} />

      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-ghost text-sm px-3 py-2" disabled={!!busy} onClick={() => coverRef.current?.click()}>
          <Camera className="size-4 text-saffron-600" /> {item.cover_url ? 'Change photo' : 'Add a dish photo'}
        </button>
        {item.cover_url && (
          <button type="button" className="btn-ghost text-sm px-3 py-2" disabled={!!busy} onClick={() => run('remove-cover', async () => (await api.mediaRemove(item.id, 'cover')).item)}>
            <Trash2 className="size-4" /> Remove photo
          </button>
        )}
        <button type="button" className="btn-ghost text-sm px-3 py-2" disabled={!!busy} onClick={() => videoRef.current?.click()}>
          <Film className="size-4 text-saffron-600" /> {hasVideo ? 'Replace video' : 'Upload a video'}
        </button>
        {hasVideo && (
          <button type="button" className="btn-ghost text-sm px-3 py-2" disabled={!!busy} onClick={() => run('remove-video', async () => (await api.mediaRemove(item.id, 'video')).item)}>
            <Trash2 className="size-4" /> Remove video
          </button>
        )}
      </div>

      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          if (!isYouTube(yt)) return setError('Paste a youtube.com or youtu.be link.')
          run('youtube', async () => (await api.mediaYouTube(item.id, yt.trim())).item)
        }}
      >
        <label className="relative flex-1">
          <Youtube className="size-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-chili-600" />
          <input className="input py-2 pl-10 text-sm" placeholder="…or paste a YouTube link" value={yt} onChange={(e) => setYt(e.target.value)} disabled={!!busy} />
        </label>
        <button type="submit" className="btn-ghost text-sm px-3 py-2" disabled={!!busy || !yt.trim()}>
          Add
        </button>
      </form>

      <p className="text-xs text-ink-500">Photos: JPG, PNG or WebP (we shrink them for you). Videos: MP4 or WebM up to 100 MB. Both optional.</p>

      {busy && (
        <p className="flex items-center gap-2 text-sm text-ink-700" role="status">
          <Loader2 className="size-4 animate-spin text-saffron-600" />
          {busy === 'cover' && `Uploading photo… ${pct(progress)}`}
          {busy === 'video' && `Uploading video… ${pct(progress)}`}
          {busy === 'youtube' && 'Adding the YouTube video…'}
          {busy.startsWith('remove') && 'Removing…'}
        </p>
      )}
      {error && (
        <p className="flex items-start gap-2 text-sm text-chili-700" role="alert">
          <AlertCircle className="size-4 shrink-0 mt-0.5" /> {error}
        </p>
      )}
    </div>
  )
}

/** Optional photo + video fields on the Record page (nothing is uploaded until the recipe exists). */
export function MediaPicker({ value, onChange, disabled }) {
  const { cover, video, youtube } = value
  const [error, setError] = useState('')
  const [preview, setPreview] = useState('')
  const coverRef = useRef(null)
  const videoRef = useRef(null)

  useEffect(() => {
    if (!cover) return setPreview('')
    const u = URL.createObjectURL(cover)
    setPreview(u)
    return () => URL.revokeObjectURL(u)
  }, [cover])

  const pick = (check, field) => (e) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    const msg = check(f)
    setError(msg)
    if (!msg) onChange({ ...value, [field]: f, ...(field === 'video' ? { youtube: '' } : {}) })
  }

  return (
    <div className="space-y-3">
      <input ref={coverRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={pick(checkCover, 'cover')} />
      <input ref={videoRef} type="file" accept="video/mp4,video/webm,.mp4,.webm" className="hidden" onChange={pick(checkVideo, 'video')} />
      <div className="grid sm:grid-cols-2 gap-3">
        <div className="rounded-2xl bg-white/70 border border-cream-300 p-3 flex items-center gap-3 min-h-20">
          {preview ? (
            <img src={preview} alt="Dish photo preview" className="size-14 rounded-xl object-cover shrink-0" />
          ) : (
            <span className="grid place-items-center size-14 rounded-xl bg-cream-200 shrink-0">
              <Camera className="size-6 text-saffron-600" />
            </span>
          )}
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-ink-700">Dish photo</p>
            <p className="text-xs text-ink-500 truncate">{cover ? cover.name : 'JPG, PNG or WebP'}</p>
          </div>
          {cover ? (
            <button type="button" className="btn-ghost px-2.5 py-2" aria-label="Remove photo" disabled={disabled} onClick={() => onChange({ ...value, cover: null })}>
              <X className="size-4" />
            </button>
          ) : (
            <button type="button" className="btn-ghost text-sm px-3 py-2" disabled={disabled} onClick={() => coverRef.current?.click()}>
              Choose
            </button>
          )}
        </div>
        <div className="rounded-2xl bg-white/70 border border-cream-300 p-3 flex items-center gap-3 min-h-20">
          <span className="grid place-items-center size-14 rounded-xl bg-cream-200 shrink-0">
            <Film className="size-6 text-saffron-600" />
          </span>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-ink-700">Short video</p>
            <p className="text-xs text-ink-500 truncate">{video ? `${video.name} · ${(video.size / 1048576).toFixed(1)} MB` : 'MP4 or WebM, up to 100 MB'}</p>
          </div>
          {video ? (
            <button type="button" className="btn-ghost px-2.5 py-2" aria-label="Remove video" disabled={disabled} onClick={() => onChange({ ...value, video: null })}>
              <X className="size-4" />
            </button>
          ) : (
            <button type="button" className="btn-ghost text-sm px-3 py-2" disabled={disabled} onClick={() => videoRef.current?.click()}>
              Choose
            </button>
          )}
        </div>
      </div>
      {!video && (
        <label className="relative block">
          <Youtube className="size-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-chili-600" />
          <input
            className="input py-2.5 pl-10 text-sm"
            placeholder="…or paste a YouTube link (optional)"
            value={youtube}
            disabled={disabled}
            onChange={(e) => onChange({ ...value, youtube: e.target.value })}
          />
        </label>
      )}
      {youtube.trim() && !isYouTube(youtube) && <p className="text-xs text-chili-700">That doesn't look like a YouTube link.</p>}
      {error && (
        <p className="flex items-start gap-2 text-sm text-chili-700" role="alert">
          <AlertCircle className="size-4 shrink-0 mt-0.5" /> {error}
        </p>
      )}
    </div>
  )
}
