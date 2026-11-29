'use client'

import Script from 'next/script'
import { useCallback, useState } from 'react'

type RecaptchaApi = {
  ready: (callback: () => void) => void
  execute: (siteKey: string, options: { action: string }) => Promise<string>
}

declare global {
  interface Window {
    grecaptcha?: RecaptchaApi
  }
}

export const inquiryRecaptchaAction = 'inquiry_submit'

export async function createRecaptchaToken(siteKey: string) {
  const api = window.grecaptcha
  if (!api) throw new Error('reCAPTCHA unavailable')
  const token = await api.execute(siteKey, { action: inquiryRecaptchaAction })
  if (!token) throw new Error('reCAPTCHA token unavailable')
  return token
}

export function RecaptchaV3({
  siteKey,
  onReady,
}: {
  siteKey: string
  onReady: (ready: boolean) => void
}) {
  const [failed, setFailed] = useState(false)
  const ready = useCallback(() => {
    const api = window.grecaptcha
    if (!api) {
      setFailed(true)
      onReady(false)
      return
    }
    api.ready(() => {
      setFailed(false)
      onReady(true)
    })
  }, [onReady])

  return (
    <div className="inquiry-captcha-status" aria-live="polite">
      <Script
        id="google-recaptcha-v3"
        src={`https://www.google.com/recaptcha/api.js?render=${encodeURIComponent(siteKey)}&trustedtypes=true`}
        strategy="afterInteractive"
        onReady={ready}
        onError={() => {
          setFailed(true)
          onReady(false)
        }}
      />
      {failed ? (
        <p className="field-error" role="status">
          Güvenlik doğrulaması yüklenemedi. Bağlantınızı kontrol edip tekrar deneyin.
        </p>
      ) : null}
    </div>
  )
}
