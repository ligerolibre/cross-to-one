const IN_APP_UA_PATTERN =
  /KAKAOTALK|NAVER|LINE|Instagram|FBAN|FBAV|FB_IAB|Twitter|Snapchat|DaumApps|BAND|Everytime|; wv\)/i

const IOS_DEVICE_PATTERN = /iPhone|iPad|iPod/i
const IOS_BROWSER_PATTERN = /Safari|CriOS|FxiOS|EdgiOS|OPiOS/i

function resolveUserAgent(userAgent?: string): string {
  if (userAgent !== undefined) return userAgent
  if (typeof navigator === 'undefined') return ''
  return navigator.userAgent ?? ''
}

export function isInAppBrowser(userAgent?: string): boolean {
  const ua = resolveUserAgent(userAgent)
  if (!ua) return false
  if (IN_APP_UA_PATTERN.test(ua)) return true
  return IOS_DEVICE_PATTERN.test(ua) && !IOS_BROWSER_PATTERN.test(ua)
}

export function isIosDevice(userAgent?: string): boolean {
  const ua = resolveUserAgent(userAgent)
  if (IOS_DEVICE_PATTERN.test(ua)) return true
  if (
    userAgent === undefined &&
    typeof navigator !== 'undefined' &&
    navigator.platform === 'MacIntel' &&
    navigator.maxTouchPoints > 1
  ) {
    return true
  }
  return false
}

export function isKakaoTalkBrowser(userAgent?: string): boolean {
  const ua = resolveUserAgent(userAgent)
  return /KAKAOTALK/i.test(ua)
}

export function getExternalBrowserUrl(currentUrl?: string, userAgent?: string): string | null {
  if (!isKakaoTalkBrowser(userAgent)) return null
  const url = currentUrl ?? (typeof window !== 'undefined' ? window.location.href : '')
  if (!/^https?:\/\//i.test(url)) return null
  return `kakaotalk://web/openExternal?url=${encodeURIComponent(url)}`
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      // Fallback to execCommand below
    }
  }

  if (typeof document === 'undefined' || !document.body) return false

  const textarea = document.createElement('textarea')
  textarea.value = text
  textarea.setAttribute('readonly', '')
  textarea.style.position = 'fixed'
  textarea.style.top = '-9999px'
  textarea.style.left = '-9999px'
  document.body.appendChild(textarea)

  try {
    textarea.select()
    textarea.setSelectionRange(0, text.length)
    return document.execCommand('copy')
  } catch {
    return false
  } finally {
    document.body.removeChild(textarea)
  }
}
