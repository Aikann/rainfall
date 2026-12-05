/**
 * The setup code carries the backup address and secret in one string the
 * maintainer sends by text message: `RAIN1-` + base64url(JSON { url, secret }).
 * It is entered on the device and never stored in the repository.
 */
export type BackupConfig = { url: string; secret: string }

const PREFIX = 'RAIN1-'

function toBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text)
  let binary = ''
  for (const b of bytes) binary += String.fromCharCode(b)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromBase64Url(text: string): string {
  const base64 = text.replace(/-/g, '+').replace(/_/g, '/')
  const binary = atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4))
  return new TextDecoder().decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)))
}

/** Only Google Apps Script web apps are accepted as backup addresses. */
export function isBackupUrl(url: string): boolean {
  try {
    const u = new URL(url)
    return (
      u.protocol === 'https:' && u.hostname === 'script.google.com' && u.pathname.endsWith('/exec')
    )
  } catch {
    return false
  }
}

export function encodeSetupCode(config: BackupConfig): string {
  return PREFIX + toBase64Url(JSON.stringify({ url: config.url, secret: config.secret }))
}

/** The configuration in a setup code, or `null` if the code is not valid. */
export function decodeSetupCode(code: string): BackupConfig | null {
  // Text messages and copy-paste may add spaces or line breaks.
  const compact = code.replace(/\s+/g, '')
  if (!compact.startsWith(PREFIX)) return null
  try {
    const value: unknown = JSON.parse(fromBase64Url(compact.slice(PREFIX.length)))
    if (typeof value !== 'object' || value === null) return null
    const { url, secret } = value as Record<string, unknown>
    if (typeof url !== 'string' || typeof secret !== 'string' || secret.length < 8) return null
    return isBackupUrl(url) ? { url, secret } : null
  } catch {
    return null
  }
}
