import { api, uploadToS3 } from '../api'

export const VIDEO_MAX = 100 * 1024 * 1024
export const IMAGE_MAX_INPUT = 25 * 1024 * 1024 // before compression
const COVER_EDGE = 1600
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const VIDEO_TYPES = { 'video/mp4': 'mp4', 'video/webm': 'webm' }

const extOf = (name = '') => name.split('.').pop().toLowerCase()

/** Returns an error message, or '' when the file is fine. */
export function checkCover(file) {
  if (!file) return ''
  if (!IMAGE_TYPES.includes(file.type) && !['jpg', 'jpeg', 'png', 'webp'].includes(extOf(file.name)))
    return 'Please pick a JPG, PNG or WebP photo.'
  if (file.size > IMAGE_MAX_INPUT) return 'That photo is over 25 MB. Please pick a smaller one.'
  return ''
}

export function checkVideo(file) {
  if (!file) return ''
  if (!VIDEO_TYPES[file.type] && !['mp4', 'webm'].includes(extOf(file.name))) return 'Please pick an MP4 or WebM video.'
  if (file.size > VIDEO_MAX) return 'That video is over 100 MB. Please trim it or pick a shorter one.'
  return ''
}

export const isYouTube = (url) =>
  /^(?:https?:\/\/)?(?:www\.|m\.|music\.)?(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/|v\/)|youtube-nocookie\.com\/embed\/|youtu\.be\/)[A-Za-z0-9_-]{11}/.test(
    (url || '').trim(),
  )

/** Resize (longest edge 1600px) and re-encode a photo as JPEG in the browser. */
export async function compressImage(file, edge = COVER_EDGE) {
  let bitmap
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    bitmap = await new Promise((resolve, reject) => {
      const img = new Image()
      img.onload = () => resolve(img)
      img.onerror = () => reject(new Error("We couldn't read that photo. Try a JPG or PNG."))
      img.src = URL.createObjectURL(file)
    })
  }
  const w = bitmap.width || bitmap.naturalWidth
  const h = bitmap.height || bitmap.naturalHeight
  const scale = Math.min(1, edge / Math.max(w, h))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(w * scale)
  canvas.height = Math.round(h * scale)
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#fff' // transparent PNGs get a white plate, not black
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close?.()
  const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.82))
  if (!blob) throw new Error("We couldn't prepare that photo. Try another one.")
  return blob
}

/** Compress (photos), PUT to S3 via a presigned URL, then attach to the recipe. Returns the updated item. */
export async function uploadCover(id, file, onProgress) {
  const blob = await compressImage(file)
  const { url, contentType } = await api.mediaUploadUrl(id, 'cover', 'jpg', blob.size)
  await uploadToS3(url, blob, contentType, onProgress)
  return (await api.mediaSet(id, 'cover', 'jpg')).item
}

/** Profile photo: 512px JPEG, presigned PUT to avatar/{username}.jpg. Returns the updated profile. */
export async function uploadAvatar(file, onProgress) {
  const blob = await compressImage(file, 512)
  const { url, contentType } = await api.avatarUploadUrl(blob.size)
  await uploadToS3(url, blob, contentType, onProgress)
  return (await api.avatarSet()).profile
}

export async function uploadVideo(id, file, onProgress) {
  const ext = VIDEO_TYPES[file.type] || extOf(file.name)
  const { url, contentType } = await api.mediaUploadUrl(id, 'video', ext, file.size)
  await uploadToS3(url, file, contentType, onProgress)
  return (await api.mediaSet(id, 'video', ext)).item
}
