import 'server-only'
import type { Payload } from 'payload'
import type { Inquiry } from '@/payload-types'
import { approvedNotificationRecipient, smtpConfiguration } from './smtp'
import { productionSiteUrl } from './seo'

type NotificationUpdate = {
  collection: 'inquiries'
  id: number
  overrideAccess: true
  depth: 0
  data: { notificationStatus: 'pending' | 'accepted' | 'failed' }
}
type NotificationServices = {
  update: (args: NotificationUpdate) => Promise<unknown>
  sendEmail: (args: Parameters<Payload['sendEmail']>[0]) => Promise<unknown>
  logger: { error: (event: { event: string; inquiryId: number }) => void }
}

function escapeHtml(value: string | number) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

function messageHtml(value: string) {
  return escapeHtml(value).replace(/\r?\n/g, '<br>')
}

function submittedAt(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return undefined
  return new Intl.DateTimeFormat('tr-TR', {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: 'Europe/Istanbul',
  }).format(date)
}

function detailRow(label: string, value: string | number | null | undefined) {
  if (value === null || value === undefined || value === '') return ''
  return `<tr>
    <td style="padding:10px 0;border-bottom:1px solid #d7dcdf;color:#53616d;font-size:12px;line-height:18px;vertical-align:top;width:34%;">${escapeHtml(label)}</td>
    <td style="padding:10px 0;border-bottom:1px solid #d7dcdf;color:#0b1825;font-size:14px;font-weight:600;line-height:20px;vertical-align:top;">${escapeHtml(value)}</td>
  </tr>`
}

function safeLink(value: string | null | undefined) {
  if (!value) return undefined
  try {
    const url = new URL(value)
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password
      ? url.href
      : undefined
  } catch {
    return undefined
  }
}

export function inquiryNotificationContent(inquiry: Inquiry, origin?: string) {
  const kind = inquiry.inquiryType === 'quote' ? 'Teklif' : 'İletişim'
  const reference = `/admin/collections/inquiries/${inquiry.id}`
  const adminUrl = safeLink(origin ? `${origin}${reference}` : undefined)
  const designUrl = safeLink(inquiry.designShareUrl)
  const date = submittedAt(inquiry.submittedAt)
  const subject = `RTM — Yeni ${kind.toLocaleLowerCase('tr-TR')} başvurusu #${inquiry.id}`
  const text = [
    `Başvuru #${inquiry.id}`,
    `Tür: ${kind}`,
    `Ad soyad: ${inquiry.fullName}`,
    `E-posta: ${inquiry.email || 'Belirtilmedi'}`,
    `Telefon: ${inquiry.phone || 'Belirtilmedi'}`,
    `Konu: ${inquiry.subject}`,
    `Şehir: ${inquiry.projectCity || 'Belirtilmedi'}`,
    ...(inquiry.projectCategoryLabel ? [`Proje kategorisi: ${inquiry.projectCategoryLabel}`] : []),
    ...(inquiry.estimatedArea ? [`Tahmini alan: ${inquiry.estimatedArea} m²`] : []),
    ...(inquiry.estimatedBudgetRange ? [`Bütçe aralığı: ${inquiry.estimatedBudgetRange}`] : []),
    ...(date ? [`Gönderim: ${date}`] : []),
    '',
    inquiry.message,
    ...(designUrl ? ['', 'Mobilya ön tasarımı:', designUrl] : []),
    '',
    `Admin kaydı: ${adminUrl || reference}`,
  ].join('\n')
  const details = [
    detailRow('Başvuru türü', kind),
    detailRow('Ad soyad', inquiry.fullName),
    detailRow('E-posta', inquiry.email || 'Belirtilmedi'),
    detailRow('Telefon', inquiry.phone || 'Belirtilmedi'),
    detailRow('Konu', inquiry.subject),
    detailRow('Şehir', inquiry.projectCity),
    detailRow('Proje kategorisi', inquiry.projectCategoryLabel),
    detailRow('Tahmini alan', inquiry.estimatedArea ? `${inquiry.estimatedArea} m²` : undefined),
    detailRow('Bütçe aralığı', inquiry.estimatedBudgetRange),
    detailRow('Tercih edilen iletişim', inquiry.preferredContactMethod),
    detailRow('Gönderim zamanı', date),
  ].join('')
  const adminAction = adminUrl
    ? `<a href="${escapeHtml(adminUrl)}" style="display:inline-block;background:#103761;color:#f7f8f7;text-decoration:none;font-size:13px;font-weight:700;line-height:20px;padding:15px 22px;border-radius:8px;">Başvuruyu yönet &nbsp;↗</a>`
    : `<span style="color:#53616d;font-family:Consolas,monospace;font-size:12px;">${escapeHtml(reference)}</span>`
  const designAction = designUrl
    ? `<tr><td style="padding:0 42px 28px;">
        <a href="${escapeHtml(designUrl)}" style="color:#103761;font-size:13px;font-weight:700;text-decoration:underline;">Mobilya ön tasarımını görüntüle →</a>
      </td></tr>`
    : ''
  const html = `<!doctype html>
<html lang="tr">
  <head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
  <body style="margin:0;padding:0;background:#d7dbdc;color:#0b1825;font-family:Arial,Helvetica,sans-serif;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(kind)} başvurusu #${inquiry.id} — ${escapeHtml(inquiry.fullName)}</div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#d7dbdc;">
      <tr><td align="center" style="padding:32px 14px;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:680px;background:#f7f8f7;border:1px solid #b5bec3;border-radius:14px;overflow:hidden;">
          <tr><td style="height:5px;background:#103761;font-size:0;line-height:0;">&nbsp;</td></tr>
          <tr><td style="padding:30px 42px 24px;">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
              <tr>
                <td style="color:#103761;font-size:22px;font-style:italic;font-weight:900;letter-spacing:-1px;line-height:20px;">RTM<br><span style="font-size:11px;letter-spacing:3px;">TASARIM</span></td>
                <td align="right"><span style="display:inline-block;background:#e6ebee;color:#103761;font-size:10px;font-weight:700;letter-spacing:1.2px;padding:8px 11px;border-radius:999px;text-transform:uppercase;">Yeni ${escapeHtml(kind)}</span></td>
              </tr>
            </table>
          </td></tr>
          <tr><td style="padding:4px 42px 28px;">
            <div style="color:#53616d;font-size:11px;font-weight:700;letter-spacing:1.4px;line-height:18px;text-transform:uppercase;">Fikirden mekâna / Başvuru #${inquiry.id}</div>
            <h1 style="margin:12px 0 0;color:#0b1825;font-size:30px;font-weight:700;letter-spacing:-1px;line-height:37px;">Yeni ${escapeHtml(kind.toLocaleLowerCase('tr-TR'))} başvurusu</h1>
            <p style="margin:10px 0 0;color:#53616d;font-size:14px;line-height:22px;">Web sitesi üzerinden yeni bir başvuru kaydedildi. İletişim bilgileri ve talep özeti aşağıdadır.</p>
          </td></tr>
          <tr><td style="padding:0 42px 28px;">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">${details}</table>
          </td></tr>
          <tr><td style="padding:0 42px 28px;">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#eef0f0;border-left:4px solid #ef7f61;border-radius:8px;">
              <tr><td style="padding:20px 22px;">
                <div style="margin-bottom:8px;color:#103761;font-size:10px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;">Başvuru mesajı</div>
                <div style="color:#1d2935;font-size:15px;line-height:24px;">${messageHtml(inquiry.message)}</div>
              </td></tr>
            </table>
          </td></tr>
          ${designAction}
          <tr><td style="padding:0 42px 34px;">${adminAction}</td></tr>
          <tr><td style="padding:22px 42px;background:#0b1825;color:#a8b5c0;font-size:11px;line-height:18px;">
            <strong style="color:#f7f8f7;">RTM TASARIM</strong><br>
            Bu otomatik bildirim yalnızca onaylı başvuru alıcısına gönderilmiştir. Yanıt vermeden önce başvuruyu yönetim panelinden kontrol edin.
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`
  return { subject, text, html }
}

export async function notifyInquiry(
  payload: NotificationServices,
  inquiry: Inquiry,
  recipient: string | null | undefined,
) {
  const to = approvedNotificationRecipient(recipient)
  if (!to || !smtpConfiguration()) return
  function statusUpdateFailed() {
    payload.logger.error({
      event: 'inquiry-notification-status-update-failed',
      inquiryId: inquiry.id,
    })
  }
  try {
    await payload.update({
      collection: 'inquiries',
      id: inquiry.id,
      overrideAccess: true,
      depth: 0,
      data: { notificationStatus: 'pending' },
    })
  } catch {
    statusUpdateFailed()
    return
  }
  let notificationStatus: 'accepted' | 'failed' = 'failed'
  try {
    const origin = productionSiteUrl()?.origin
    const content = inquiryNotificationContent(inquiry, origin)
    await payload.sendEmail({
      to,
      ...content,
      disableFileAccess: true,
      disableUrlAccess: true,
    })
    // Accepted by transport, not proof of delivery. Duplicate requests never resend notifications.
    notificationStatus = 'accepted'
  } catch {
    notificationStatus = 'failed'
  }
  try {
    await payload.update({
      collection: 'inquiries',
      id: inquiry.id,
      overrideAccess: true,
      depth: 0,
      data: { notificationStatus },
    })
  } catch {
    // Leave 'pending' if recording the outcome fails; acceptance may already have happened.
    statusUpdateFailed()
  }
}
