import { existsSync, readFileSync } from 'node:fs'
import { isIP } from 'node:net'
import path from 'node:path'
import dotenv from 'dotenv'

const projectRoot = process.cwd()
const requestedFile = process.argv[2]
const files = requestedFile ? [requestedFile] : ['.env', '.env.local']
const parsed: Record<string, string> = {}

for (const file of files) {
  const absolute = path.resolve(projectRoot, file)
  if (!existsSync(absolute)) {
    if (requestedFile) throw new Error(`Env dosyasi bulunamadi: ${file}`)
    continue
  }
  Object.assign(parsed, dotenv.parse(readFileSync(absolute)))
}

const env: Record<string, string | undefined> = { ...parsed, ...process.env }
const errors: string[] = []
const warnings: string[] = []
const placeholder = /(?:replace|change.?me|example\.com|production_(?:user|password|host|database)|<[^>]+>)/i

function value(name: string) {
  return env[name]?.trim() || ''
}

function required(name: string, minimumLength = 1) {
  const current = value(name)
  if (!current) errors.push(`${name} eksik.`)
  else if (current.length < minimumLength)
    errors.push(`${name} en az ${minimumLength} karakter olmali.`)
  else if (placeholder.test(current)) errors.push(`${name} hala ornek/placeholder deger kullaniyor.`)
  return current
}

function productionOrigin(name: string) {
  const current = required(name)
  if (!current) return undefined
  try {
    const url = new URL(current)
    const local = ['localhost', '127.0.0.1', '::1'].includes(url.hostname) || isIP(url.hostname) > 0
    if (url.protocol !== 'https:') errors.push(`${name} HTTPS kullanmali.`)
    if (local) errors.push(`${name} localhost veya IP adresi olamaz.`)
    if (url.username || url.password || url.search || url.hash || (url.pathname && url.pathname !== '/'))
      errors.push(`${name} yalnizca kok origin olmali; path, query veya kimlik bilgisi icermemeli.`)
    return url.origin
  } catch {
    errors.push(`${name} gecerli bir URL degil.`)
    return undefined
  }
}

const databaseUri = required('DATABASE_URI')
if (databaseUri) {
  try {
    const database = new URL(databaseUri)
    if (!['postgres:', 'postgresql:'].includes(database.protocol))
      errors.push('DATABASE_URI PostgreSQL baglanti adresi olmali.')
    if (['localhost', '127.0.0.1', '::1'].includes(database.hostname))
      errors.push('DATABASE_URI production icin localhost kullanamaz.')
    if (database.username === 'rtm_dev' || database.password === 'rtm_dev_password')
      errors.push('DATABASE_URI Compose gelistirme kimlik bilgilerini kullanamaz.')
  } catch {
    errors.push('DATABASE_URI gecerli bir PostgreSQL URL degil.')
  }
}

required('PAYLOAD_SECRET', 32)
const publicOrigin = productionOrigin('NEXT_PUBLIC_SERVER_URL')
const siteOrigin = productionOrigin('SITE_URL')
if (publicOrigin && siteOrigin && publicOrigin !== siteOrigin)
  errors.push('NEXT_PUBLIC_SERVER_URL ve SITE_URL ayni origin olmali.')

required('NEXT_PUBLIC_RECAPTCHA_SITE_KEY', 20)
required('RECAPTCHA_SECRET_KEY', 20)
const score = Number(value('RECAPTCHA_MIN_SCORE') || '0.5')
if (!Number.isFinite(score) || score < 0 || score > 1)
  errors.push('RECAPTCHA_MIN_SCORE 0 ile 1 arasinda olmali.')

required('SMTP_HOST')
const smtpPort = Number(required('SMTP_PORT'))
if (!Number.isInteger(smtpPort) || smtpPort < 1 || smtpPort > 65535)
  errors.push('SMTP_PORT 1-65535 arasinda tam sayi olmali.')
required('SMTP_USER')
required('SMTP_PASSWORD')
const from = required('SMTP_FROM_EMAIL')
if (from && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(from))
  errors.push('SMTP_FROM_EMAIL gecerli bir e-posta olmali.')
const recipients = required('INQUIRY_NOTIFICATION_RECIPIENT_ALLOWLIST')
  .split(',')
  .map((item) => item.trim())
  .filter(Boolean)
if (recipients.some((email) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)))
  errors.push('INQUIRY_NOTIFICATION_RECIPIENT_ALLOWLIST yalnizca gecerli e-postalar icermeli.')

required('CRON_SECRET', 32)
const uploadLimit = Number(value('MEDIA_MAX_UPLOAD_MB') || '32')
if (!Number.isFinite(uploadLimit) || uploadLimit < 1 || uploadLimit > 256)
  errors.push('MEDIA_MAX_UPLOAD_MB 1-256 arasinda olmali.')

const ipHeader = value('INQUIRY_CLIENT_IP_HEADER')
if (ipHeader && !['cf-connecting-ip', 'x-real-ip'].includes(ipHeader))
  errors.push('INQUIRY_CLIENT_IP_HEADER yalnizca cf-connecting-ip veya x-real-ip olabilir.')
if (value('RTM_CMS_E2E') === '1') errors.push('RTM_CMS_E2E production ortaminda 1 olamaz.')
if (value('NODE_ENV') && value('NODE_ENV') !== 'production')
  errors.push('NODE_ENV ayarlandiysa production olmali.')

warnings.push(
  'reCAPTCHA anahtarinin canli hostname icin Google panelinde kayitli oldugunu ayrica dogrulayin.',
  'media/ ve private-inquiry-attachments/ icin kalici disk veya uygun kalici storage saglayin.',
  'NEXT_PUBLIC_RECAPTCHA_SITE_KEY ve NEXT_PUBLIC_SERVER_URL degerlerini pnpm build oncesinde tanimlayin.',
)

if (errors.length) {
  console.error('Production env hazir degil:')
  errors.forEach((error) => console.error(`- ${error}`))
  process.exitCode = 1
} else {
  console.log('Production env kontrolu basarili. Zorunlu degerler bicim ve tutarlilik kontrolunden gecti.')
}

console.log('Harici altyapi kontrolleri:')
warnings.forEach((warning) => console.log(`- ${warning}`))
