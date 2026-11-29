import 'server-only'

const verifyEndpoint = 'https://www.google.com/recaptcha/api/siteverify'

type RecaptchaResponse = {
  success?: unknown
  hostname?: unknown
  action?: unknown
  score?: unknown
  'error-codes'?: unknown
}

export type RecaptchaVerification =
  | { status: 'verified' }
  | { status: 'rejected' }
  | { status: 'retryable' }

const verified: RecaptchaVerification = { status: 'verified' }
const rejected: RecaptchaVerification = { status: 'rejected' }
const retryable: RecaptchaVerification = { status: 'retryable' }

function configuredKeys() {
  const siteKey = process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY?.trim()
  const secret = process.env.RECAPTCHA_SECRET_KEY?.trim()
  return { siteKey, secret }
}

export function recaptchaEnabled() {
  const { siteKey, secret } = configuredKeys()
  return Boolean(siteKey && secret)
}

/** Local development already has signed tokens, exact-origin checks, a honeypot and DB limits.
 * Production continues to fail closed whenever either configured reCAPTCHA key is missing.
 */
export function recaptchaRequired() {
  if (process.env.NODE_ENV === 'development') return false
  const { siteKey, secret } = configuredKeys()
  return Boolean(siteKey || secret)
}

function minimumScore() {
  const configured = Number(process.env.RECAPTCHA_MIN_SCORE || 0.5)
  return Number.isFinite(configured) && configured >= 0 && configured <= 1 ? configured : 0.5
}

export async function verifyRecaptcha(
  token: unknown,
  expectedHostname: string,
  expectedAction: string,
): Promise<RecaptchaVerification> {
  const { siteKey, secret } = configuredKeys()
  if (!recaptchaRequired()) return verified
  if (!siteKey || !secret || typeof token !== 'string' || token.length < 20 || token.length > 4096)
    return rejected

  try {
    const response = await fetch(verifyEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ secret, response: token }),
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    })
    if (!response.ok) return response.status >= 500 ? retryable : rejected
    const result: unknown = await response.json()
    if (!result || typeof result !== 'object') return retryable
    const verification = result as RecaptchaResponse
    const errorCodes = Array.isArray(verification['error-codes'])
      ? verification['error-codes'].filter((code): code is string => typeof code === 'string')
      : []
    if (errorCodes.includes('browser-error') || errorCodes.includes('timeout-or-duplicate'))
      return retryable
    return (
      verification.success === true &&
      typeof verification.hostname === 'string' &&
      verification.hostname.toLowerCase() === expectedHostname.toLowerCase() &&
      verification.action === expectedAction &&
      typeof verification.score === 'number' &&
      verification.score >= minimumScore()
    )
      ? verified
      : rejected
  } catch {
    return retryable
  }
}
