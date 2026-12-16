const imageCache = new Map<string, Promise<HTMLImageElement>>()
const DEFAULT_IMAGE_LOAD_TIMEOUT_MS = 10_000

/**
 * Loads an HTMLImageElement from a URL or data URL with in-memory caching,
 * optional timeout, CORS support for HTTP(S) URLs, and pre-decoding.
 */
export function loadImageElement(
  src: string,
  timeoutMs = DEFAULT_IMAGE_LOAD_TIMEOUT_MS,
): Promise<HTMLImageElement> {
  const cached = imageCache.get(src)
  if (cached) return cached

  const promise = new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image()
    let settled = false

    const cleanup = () => {
      img.onload = null
      img.onerror = null
      clearTimeout(timer)
    }

    const fail = (err: unknown) => {
      if (settled) return
      settled = true
      cleanup()
      imageCache.delete(src)
      reject(err instanceof Error ? err : new Error('이미지를 불러오지 못했습니다.'))
    }

    const timer = setTimeout(() => {
      fail(new Error('이미지 로드 시간이 초과되었습니다.'))
    }, timeoutMs)

    if (/^https?:\/\//i.test(src)) {
      img.crossOrigin = 'anonymous'
    }

    img.onload = async () => {
      if (settled) return
      try {
        if (typeof img.decode === 'function') {
          await img.decode().catch(() => {})
        }
      } finally {
        if (!settled) {
          settled = true
          cleanup()
          resolve(img)
        }
      }
    }

    img.onerror = (err) => fail(err)
    img.src = src
  })

  imageCache.set(src, promise)
  return promise
}

/**
 * Pre-resizes a user-uploaded image File on the client side to save memory
 * and returns a compact data URL (max dimension <= maxSize).
 */
export async function resizeImageFile(file: File, maxSize = 512): Promise<string> {
  const objectUrl = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = reject
      el.src = objectUrl
    })

    const longestSide = Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height)
    const scale = longestSide > maxSize ? maxSize / longestSide : 1
    const targetW = Math.max(1, Math.round((img.naturalWidth || img.width) * scale))
    const targetH = Math.max(1, Math.round((img.naturalHeight || img.height) * scale))

    const canvas = document.createElement('canvas')
    try {
      canvas.width = targetW
      canvas.height = targetH
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        throw new Error('2D canvas context is unavailable')
      }

      ctx.imageSmoothingEnabled = true
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(img, 0, 0, targetW, targetH)

      // Prefer WebP for smaller memory footprint while preserving alpha
      const webpUrl = canvas.toDataURL('image/webp', 0.9)
      if (webpUrl.startsWith('data:image/webp')) {
        return webpUrl
      }

      // Fallback to JPEG (e.g., iOS Safari where WebP encoding is unsupported) to avoid huge PNG data URLs
      ctx.globalCompositeOperation = 'destination-over'
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, targetW, targetH)
      const jpegUrl = canvas.toDataURL('image/jpeg', 0.85)
      if (jpegUrl.startsWith('data:image/jpeg')) {
        return jpegUrl
      }

      return canvas.toDataURL('image/png')
    } finally {
      canvas.width = 0
      canvas.height = 0
    }
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}
