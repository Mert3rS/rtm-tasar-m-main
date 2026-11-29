import type { PublicSiteSettings } from '@/lib/siteSettings'
import Link from 'next/link'
import { InquiryForm } from './InquiryForm'
import { EditableRegion } from '@/components/site/EditableRegion'

export function InquirySection({
  settings,
  type,
  projectContact = false,
  categories = [],
}: {
  settings: PublicSiteSettings
  type: 'contact' | 'quote'
  projectContact?: boolean
  categories?: { id: number; name: string }[]
}) {
  const enabled = type === 'quote' ? settings.quoteFormEnabled : settings.contactFormEnabled
  const privacyReady = Boolean(settings.privacyNoticeContent || settings.privacyNoticeUrl)
  const projectInquiry = projectContact || type === 'quote'
  return (
    <div className="inquiry-section" id={projectInquiry ? 'proje-basvurusu' : undefined}>
      <EditableRegion
        as="div"
        className="inquiry-section-heading"
        data-rtm-edit={projectInquiry ? 'site-settings' : undefined}
        data-rtm-field={projectInquiry ? 'siteCopy__quoteTitle' : undefined}
        data-rtm-label={projectInquiry ? 'Proje başvurusu başlığı ve açıklaması' : undefined}
      >
        <p className="eyebrow">
          {projectInquiry ? settings.siteCopy.quoteEyebrow : 'Bir mesajla başlayalım'}
        </p>
        <h2>
          {projectInquiry ? (
            <>
              {settings.siteCopy.quoteTitle}
              <br />
              {settings.siteCopy.quoteTitleSecond}
            </>
          ) : (
            'Fikrinize yer açalım.'
          )}
        </h2>
        {projectInquiry ? (
          <p className="section-intro">{settings.siteCopy.quoteDescription}</p>
        ) : null}
      </EditableRegion>
      {privacyReady ? (
        <details className="privacy-notice" id="aydinlatma-metni">
          <summary>Kişisel verilerin işlenmesine ilişkin aydınlatma metni</summary>
          {settings.privacyNoticeContent ? <p>{settings.privacyNoticeContent}</p> : null}
          {settings.privacyNoticeContent ? (
            <Link className="text-link" href="/kvkk-aydinlatma-metni">
              Aydınlatma metninin tamamını okuyun →
            </Link>
          ) : null}
          {settings.privacyNoticeUrl ? (
            <a
              className="text-link"
              href={settings.privacyNoticeUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              Aydınlatma metnini okuyun ↗
            </a>
          ) : null}
        </details>
      ) : null}
      {enabled && privacyReady ? (
        <InquiryForm type={type} categories={categories} projectContact={projectContact} />
      ) : (
        <>
          <div className="inquiry-preview-notice" role="status">
            <h3>Form önizlemesi</h3>
            <p>
              {privacyReady
                ? 'Form yönetim panelinden etkinleştirildiğinde gönderime açılacak.'
                : 'Formu aşağıda inceleyebilirsiniz. Onaylı aydınlatma metni yayınlandığında gönderime açılacak.'}
            </p>
          </div>
          <InquiryForm
            categories={categories}
            previewOnly
            projectContact={projectContact}
            type={type}
          />
        </>
      )}
    </div>
  )
}
