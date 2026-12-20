import { idToken } from './lib/auth'

const API_URL = (import.meta.env.VITE_API_URL || '').trim()

async function call(action, payload = {}) {
  if (!API_URL) throw new Error('The app is not connected to its backend yet (VITE_API_URL is missing).')
  // Logged-in users send their Cognito ID token; the Lambda verifies it (JWKS). Guests send nothing.
  const token = await idToken()
  const headers = { 'content-type': 'application/json' }
  if (token) headers.authorization = `Bearer ${token}`
  let res
  try {
    res = await fetch(API_URL, {
      method: 'POST',
      headers,
      body: JSON.stringify({ action, ...payload }),
    })
  } catch {
    throw new Error("We couldn't reach the kitchen. Check your internet connection and try again.")
  }
  let data = {}
  try {
    data = await res.json()
  } catch {
    /* non-JSON */
  }
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status}). Please try again.`)
  return data
}

// Small in-memory cache for read-only calls (per page load).
const cache = new Map()
const cached = (key, fn) => {
  if (!cache.has(key)) cache.set(key, fn().catch((e) => (cache.delete(key), Promise.reject(e))))
  return cache.get(key)
}

export const api = {
  uploadUrl: (title, cook, ext, contentType) => call('upload_url', { title, cook, ext, contentType }),
  start: (id) => call('start', { id }),
  status: (id) => call('status', { id }),
  list: () => call('list'),
  get: (id) => call('get', { id }),
  dishInfo: (slug, name, state) => cached(`dish:${slug}`, () => call('dish_info', { slug, name, state })),
  speak: (text, lang) => cached(`speak:${lang}:${text}`, () => call('speak', { text, lang })),
  translate: (ref, target) => cached(`tr:${ref.id || ref.slug}:${target}`, () => call('translate', { ...ref, target })),
  listen: (ref, lang) => cached(`listen:${ref.id || ref.slug}:${lang}`, () => call('listen', { ...ref, lang })),
  share: (payload) => call('share', payload),
  feed: (state, following = false) => call('feed', { ...(state ? { state } : {}), ...(following ? { following: true } : {}) }),
  post: (id) => call('post', { id }),
  comment: (post_id, text) => call('comment', { post_id, text }),
  me: () => call('me'),
  profile: (username) => call('profile', { username }),
  profileUpdate: (fields) => call('profile_update', fields),
  avatarUploadUrl: (size) => call('avatar_upload_url', { size }),
  avatarSet: () => call('avatar_set'),
  avatarRemove: () => call('avatar_remove'),
  follow: (username) => call('follow', { username }),
  unfollow: (username) => call('unfollow', { username }),
  follows: (username, kind) => call('follows', { username, kind }),
  react: (post_id) => call('react', { post_id }),
  mediaUploadUrl: (id, kind, ext, size) => call('media_upload_url', { id, kind, ext, size }),
  mediaSet: (id, kind, ext) => call('media_set', { id, kind, ext }),
  mediaYouTube: (id, youtube) => call('media_set', { id, kind: 'video', youtube }),
  mediaRemove: (id, kind) => call('media_remove', { id, kind }),
}

/** PUT the file to S3 with upload progress (fetch has no upload progress). */
export function uploadToS3(url, blob, contentType, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('PUT', url)
    xhr.setRequestHeader('Content-Type', contentType)
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded / e.total)
    xhr.onload = () =>
      xhr.status >= 200 && xhr.status < 300
        ? resolve()
        : reject(new Error(`Upload failed (${xhr.status}). Please try again.`))
    xhr.onerror = () => reject(new Error('Upload failed. Check your connection and try again.'))
    xhr.send(blob)
  })
}

/** Remember the visitor's name for community posts/comments. */
export const myName = {
  get: () => localStorage.getItem('andaaz:name') || '',
  set: (n) => localStorage.setItem('andaaz:name', n),
}
