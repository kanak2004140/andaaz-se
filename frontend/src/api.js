const API_URL = (import.meta.env.VITE_API_URL || '').trim()

export const apiConfigured = Boolean(API_URL)

async function call(action, payload = {}) {
  if (!API_URL) throw new Error('The app is not connected to its backend yet (VITE_API_URL is missing).')
  let res
  try {
    res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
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

export const api = {
  uploadUrl: (title, cook, ext, contentType) => call('upload_url', { title, cook, ext, contentType }),
  start: (id) => call('start', { id }),
  status: (id) => call('status', { id }),
  list: () => call('list'),
  get: (id) => call('get', { id }),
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
