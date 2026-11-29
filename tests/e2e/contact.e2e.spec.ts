import { expect, test } from '@playwright/test'
import { getPayload } from 'payload'
import config from '../../src/payload.config'
import { cleanupTestUser, seedTestUser, testUser } from '../helpers/seedUser'
import { login } from '../helpers/login'

const origin = 'http://localhost:3000'

test('native quote copy updates the contact application section and desktop/mobile navigation', async ({
  page,
}, testInfo) => {
  test.skip(process.env.RTM_CMS_E2E !== '1', 'Opt-in local DEMO fixtures only')
  test.setTimeout(180_000)
  page.setDefaultTimeout(20_000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const payload = await getPayload({ config })
  const original = await payload.findGlobal({ slug: 'site-settings', depth: 0 })
  const marker = `DEMO ${crypto.randomUUID().slice(0, 8)}`
  const values = {
    navQuote: `${marker} bağlantı`,
    quoteEyebrow: `${marker} üst başlık`,
    quoteTitle: `${marker} ilk satır`,
    quoteTitleSecond: `${marker} ikinci satır`,
    quoteDescription: `${marker} açıklama`,
  }
  const keys = [
    'navQuote',
    'quoteEyebrow',
    'quoteTitle',
    'quoteTitleSecond',
    'quoteDescription',
  ] as const
  try {
    await seedTestUser()
    await login({ page, user: testUser })
    await page.goto(`${origin}/admin/globals/site-settings`)
    await page.getByRole('button', { name: 'Sayfa ve menü metinleri', exact: true }).click()
    const closedSections = page.locator('.collapsible__toggle:not(.collapsible__toggle--open)')
    await expect(page.locator('.collapsible__toggle').first()).toBeVisible()
    while (await closedSections.count()) await closedSections.first().click()
    for (const key of keys) await page.locator(`#field-siteCopy__${key}`).fill(values[key])
    await page.locator('#action-save').click()
    await expect
      .poll(
        async () =>
          (await payload.findGlobal({ slug: 'site-settings', depth: 0 })).siteCopy
            ?.quoteDescription,
      )
      .toBe(values.quoteDescription)

    await page.setViewportSize({ width: 1440, height: 1000 })
    await page.goto(`${origin}/iletisim`)
    const application = page.locator('#proje-basvurusu')
    await expect(application.locator('.eyebrow')).toHaveText(values.quoteEyebrow)
    await expect(application.getByRole('heading', { level: 2 })).toContainText(values.quoteTitle)
    await expect(application.getByRole('heading', { level: 2 })).toContainText(
      values.quoteTitleSecond,
    )
    await expect(application.locator('.section-intro')).toHaveText(values.quoteDescription)
    const current = await payload.findGlobal({ slug: 'site-settings', depth: 0 })
    expect(current.siteCopy?.contactTitle).toBe(original.siteCopy?.contactTitle)
    expect(current.contactFormEnabled).toBe(original.contactFormEnabled)
    expect(current.quoteFormEnabled).toBe(original.quoteFormEnabled)
    expect(current.privacyNoticeContent).toEqual(original.privacyNoticeContent)
    await expect(page.locator('.header-actions .header-project-link')).toContainText(
      values.navQuote,
    )
    await page.locator('.header-actions .header-project-link').click()
    await expect(page).toHaveURL(`${origin}/iletisim#proje-basvurusu`)
    await page.screenshot({ path: testInfo.outputPath('quote-copy-desktop.png') })
    await page.goto(`${origin}/teklif-al`)
    await expect(page).toHaveURL(`${origin}/iletisim`)
    await expect(application.locator('.section-intro')).toHaveText(values.quoteDescription)

    await page.goto(`${origin}/admin?page=contact`)
    const preview = page.frameLocator('iframe[title="İletişim gerçek site önizlemesi"]')
    await expect(preview.locator('html')).toHaveAttribute('data-rtm-edit-mode', 'true', {
      timeout: 30_000,
    })
    await preview.locator('#proje-basvurusu .inquiry-section-heading').click()
    const editor = page.frameLocator('iframe[title="İçerik düzenleme formu"]')
    const quoteTitle = editor.getByLabel('Teklif başlık ilk satır', { exact: true })
    await expect(quoteTitle).toBeVisible({ timeout: 30_000 })
    await expect(quoteTitle).toBeFocused({ timeout: 15_000 })
    await page.getByRole('button', { name: 'Düzenleyiciyi kapat', exact: true }).click()

    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(`${origin}/tasarim-olustur`)
    await page.getByRole('button', { name: 'Rehberi kapat', exact: true }).click()
    await page.getByRole('button', { name: 'Menüyü aç', exact: true }).click()
    const mobileLink = page.locator('.mobile-studio-actions .header-project-link')
    await expect(mobileLink).toContainText(values.navQuote)
    await mobileLink.click()
    await expect(page).toHaveURL(`${origin}/iletisim#proje-basvurusu`)
    await expect(application.locator('.section-intro')).toHaveText(values.quoteDescription)
    await page.screenshot({ path: testInfo.outputPath('quote-copy-mobile.png') })
  } finally {
    const current = await payload.findGlobal({ slug: 'site-settings', depth: 0 })
    const restore: Partial<Record<(typeof keys)[number], string | null>> = {}
    for (const key of keys) {
      if (current.siteCopy?.[key] === values[key]) restore[key] = original.siteCopy?.[key] ?? null
    }
    if (Object.keys(restore).length)
      await payload.updateGlobal({ slug: 'site-settings', data: { siteCopy: restore }, depth: 0 })
    await page.context().close()
    await cleanupTestUser()
  }
})

test('communication pages and navigation work with existing settings', async ({ page }) => {
  await page.goto(`${origin}/iletisim`)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Birliktetasarlayalım.')
  await expect(page.getByRole('banner').getByRole('link', { name: 'Teklif Al' })).toHaveAttribute(
    'href',
    '/iletisim#proje-basvurusu',
  )
  const form = page.locator('form')
  await expect(form.getByLabel('Ad soyad', { exact: false })).toBeVisible()
  await expect(form.getByLabel('E-posta', { exact: false })).toBeVisible()
  await expect(form.getByLabel('Telefon', { exact: false })).toBeVisible()
  await expect(form.getByLabel('Projeniz hakkında', { exact: false })).toHaveAttribute(
    'maxlength',
    '500',
  )
  await expect(form.locator('#inquiry-subject')).toHaveCount(0)
  await expect(form.locator('#inquiry-projectCategory')).toHaveCount(0)
  await expect(form.locator('#inquiry-projectCity')).toHaveCount(0)
  await page.goto(`${origin}/teklif-al`)
  await expect(page).toHaveURL(`${origin}/iletisim`)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Birliktetasarlayalım.')
})

test('secure inquiries, idempotency, site settings and native admin management', async ({
  page,
  browser,
}, testInfo) => {
  test.skip(process.env.RTM_CMS_E2E !== '1', 'Opt-in local DEMO fixtures only')
  if (
    process.env.NODE_ENV === 'production' ||
    !['localhost', '127.0.0.1', '[::1]'].includes(
      new URL(process.env.DATABASE_URI || 'postgresql://localhost').hostname,
    )
  )
    throw new Error('Local development database required')
  test.setTimeout(180000)
  page.setDefaultTimeout(15000)
  const payload = await getPayload({ config, key: 'phase6-contact-e2e' })
  const prefix = `phase6-qa-${crypto.randomUUID()}`
  const name = `DEMO ${prefix}`
  const email = `${prefix}@example.invalid`
  const original = await payload.findGlobal({
    slug: 'site-settings',
    overrideAccess: true,
    depth: 0,
  })
  let lastSettingsUpdate: string | null | undefined
  let categoryId: number | undefined
  let userId: number | undefined
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  try {
    const configured = await payload.updateGlobal({
      slug: 'site-settings',
      overrideAccess: true,
      depth: 0,
      data: {
        companyName: name,
        companyDescription: 'DEMO geçici iletişim ayarları.',
        contactEmail: 'demo-contact@example.invalid',
        phone: '+90 555 000 00 00',
        whatsappNumber: '+90 555 000 00 00',
        address: 'DEMO adres; gerçek müşteri bilgisi değildir.',
        city: 'DEMO şehir',
        country: 'DEMO ülke',
        googleMapsUrl: 'https://example.com/demo-map',
        instagramUrl: 'https://example.com/demo-social',
        notificationRecipientEmail: 'phase6-private-recipient@example.invalid',
        contactFormEnabled: true,
        quoteFormEnabled: true,
        defaultSeoTitle: 'DEMO Site Ayarları SEO',
        defaultSeoDescription: 'DEMO geçici metadata.',
        privacyNoticeContent:
          'DEMO QA metni; yasal aydınlatma metni değildir. Yalnızca yerel otomasyon içindir.',
        privacyNoticeUrl: null,
      },
    })
    lastSettingsUpdate = configured.updatedAt
    await page.goto(`${origin}/iletisim`)
    await expect(page).toHaveTitle(`İletişim | ${name}`)
    await expect(
      page.locator('main').getByRole('link', { name: 'demo-contact@example.invalid' }),
    ).toHaveAttribute('href', 'mailto:demo-contact@example.invalid')
    await expect(
      page.locator('main').getByRole('link', { name: /WhatsApp üzerinden görüşelim/ }),
    ).toHaveAttribute('href', /^https:\/\/wa\.me\/905550000000\?text=/)
    expect(await page.content()).not.toContain('phase6-private-recipient@example.invalid')
    await page
      .getByText('Kişisel verilerin işlenmesine ilişkin aydınlatma metni', { exact: true })
      .click()
    await expect(page.getByText('DEMO QA metni;', { exact: false })).toBeVisible()
    const form = page.locator('form')
    await page.getByRole('button', { name: 'Mesajı Gönder' }).click()
    await expect(page.locator('form').getByRole('status')).toContainText(
      'İşaretli alanları kontrol edin.',
    )
    await expect(page.locator('#inquiry-fullName')).toHaveAttribute('aria-invalid', 'true')
    await expect(page.locator('#inquiry-phone')).toHaveAttribute('aria-invalid', 'true')
    await form.getByLabel('Ad soyad', { exact: false }).fill(name)
    await form.getByLabel('E-posta', { exact: false }).fill(`${prefix}-project@example.invalid`)
    await form.getByLabel('Telefon', { exact: false }).fill('+90 555 000 00 01')
    await form
      .getByLabel('Projeniz hakkında', { exact: false })
      .fill('DEMO projenin ihtiyaçlarını anlatan test açıklaması.')
    await page.screenshot({ path: testInfo.outputPath('contact-light.png'), fullPage: true })
    const tokenResponse = await page.request.get(`${origin}/api/inquiry-token`)
    const { token } = await tokenResponse.json()
    const contact = {
      inquiryType: 'contact',
      fullName: name,
      email,
      phone: '',
      subject: 'DEMO tekrar güvenliği',
      message: 'DEMO kayıt ve tekrar gönderim testi.',
      website: '',
      token,
      idempotencyKey: crypto.randomUUID(),
    }
    const post = (data: object, extraHeaders: Record<string, string> = {}) =>
      page.request.post(`${origin}/api/inquiry-submit`, {
        headers: { Origin: origin, ...extraHeaders },
        data,
      })
    for (const invalid of [
      { ...contact, email: 'bad' },
      { ...contact, status: 'completed' },
      { ...contact, website: 'spam' },
      { ...contact, token: 'tampered' },
    ])
      expect([400, 422]).toContain((await post(invalid)).status())
    expect((await post(contact, { Origin: 'https://evil.example' })).status()).toBe(403)
    expect((await post({ ...contact, message: 'x'.repeat(25000) })).status()).toBe(400)
    const results = await Promise.all([post(contact), post(contact)])
    expect(results.map((result) => result.status()).sort()).toEqual([200, 201])
    expect(
      (
        await post({ ...contact, message: 'DEMO aynı anahtarla farklı veri gönderilemez.' })
      ).status(),
    ).toBe(409)
    let records = await payload.find({
      collection: 'inquiries',
      overrideAccess: true,
      depth: 0,
      where: { email: { equals: email } },
    })
    expect(records.docs).toHaveLength(1)
    expect(records.docs[0]).toMatchObject({
      status: 'new',
      priority: 'normal',
      notificationStatus: 'disabled',
      fullName: name,
    })
    const id = records.docs[0].id
    const saved = page.waitForResponse(
      (response) => response.url().endsWith('/api/inquiry-submit') && response.status() === 201,
    )
    await page.getByRole('button', { name: 'Mesajı Gönder' }).click()
    await saved
    await expect(page.locator('.inquiry-success[role="status"]')).toContainText(
      'Başvurunuz kaydedildi.',
    )
    await expect(page.locator('.inquiry-success[role="status"] h2')).toBeFocused()
    expect(await page.content()).not.toContain('<img src="x"')
    for (const url of [
      '/api/inquiries',
      `/api/inquiries/${id}`,
      '/api/globals/site-settings',
      '/api/form-rate-limits',
    ])
      expect([401, 403]).toContain((await page.request.get(origin + url)).status())
    for (const method of ['post', 'patch', 'delete'] as const) {
      const url = method === 'post' ? `${origin}/api/inquiries` : `${origin}/api/inquiries/${id}`
      const response = await page.request[method](url, {
        data: { status: 'completed', internalNotes: 'forged' },
      })
      expect([400, 401, 403]).toContain(response.status())
    }

    const category = await payload.create({
      collection: 'project-categories',
      depth: 0,
      data: { name: `DEMO ${prefix} kategori`, slug: `${prefix}-category`, active: true },
    })
    categoryId = category.id
    const quoteResponse = await post({
      ...contact,
      inquiryType: 'quote',
      email: `${prefix}-quote@example.invalid`,
      phone: '+90 555 000 00 01',
      projectCategory: String(category.id),
      projectCity: 'DEMO Şehir',
      estimatedArea: '125,5',
      idempotencyKey: crypto.randomUUID(),
    })
    expect(quoteResponse.status()).toBe(201)
    records = await payload.find({
      collection: 'inquiries',
      overrideAccess: true,
      depth: 0,
      where: { email: { equals: `${prefix}-quote@example.invalid` } },
    })
    expect(records.docs[0]).toMatchObject({
      inquiryType: 'quote',
      projectCategory: category.id,
      estimatedArea: 125.5,
      projectCity: 'DEMO şehir',
    })
    const invalidCategory = {
      ...contact,
      inquiryType: 'quote',
      email: `${prefix}-invalid@example.invalid`,
      phone: '+90 555 000 00 00',
      projectCity: 'DEMO şehir',
      projectCategory: '999999999',
      idempotencyKey: crypto.randomUUID(),
    }
    expect((await post(invalidCategory)).status()).toBe(422)

    // Anonymous clients cannot bypass the shared database counters with simultaneous requests.
    const limited = await browser.newPage()
    try {
      const tokenReply = await limited.request.get(`${origin}/api/inquiry-token`)
      const { token: limitToken } = await tokenReply.json()
      const responses = await Promise.all(
        Array.from({ length: 6 }, (_, index) =>
          limited.request.post(`${origin}/api/inquiry-submit`, {
            headers: { Origin: origin },
            data: {
              ...contact,
              email: `${prefix}-limit@example.invalid`,
              token: limitToken,
              idempotencyKey: crypto.randomUUID(),
              subject: `DEMO sınır ${index}`,
            },
          }),
        ),
      )
      expect(responses.filter((response) => response.status() === 201)).toHaveLength(3)
      expect(responses.filter((response) => response.status() === 429)).toHaveLength(3)
    } finally {
      await limited.close()
    }

    // Native admin login and update: no separate dashboard, protected fields remain private.
    const password = crypto.randomUUID()
    const user = await payload.create({
      collection: 'users',
      depth: 0,
      data: { email: `${prefix}-admin@example.invalid`, password },
    })
    userId = user.id
    const admin = await browser.newPage()
    try {
      const login = await admin.request.post(`${origin}/api/users/login`, {
        data: { email: user.email, password },
      })
      expect(login.ok()).toBe(true)
      await admin.goto(`${origin}/admin/collections/inquiries/${id}`)
      await expect(admin.locator('textarea[name="internalNotes"]')).toBeVisible()
      const update = await admin.request.patch(`${origin}/api/inquiries/${id}`, {
        data: {
          status: 'reviewing',
          priority: 'high',
          internalNotes: 'DEMO yalnızca yöneticinin göreceği not.',
        },
      })
      expect(update.ok()).toBe(true)
      const managed = await payload.findByID({
        collection: 'inquiries',
        id,
        depth: 0,
        overrideAccess: true,
      })
      expect(managed).toMatchObject({
        status: 'reviewing',
        priority: 'high',
        internalNotes: 'DEMO yalnızca yöneticinin göreceği not.',
      })
      await admin.goto(`${origin}/admin/globals/site-settings`)
      await expect(admin.getByRole('heading', { name: 'Site ayarları' })).toBeVisible()
    } finally {
      await admin.close()
    }

    const disabled = await payload.updateGlobal({
      slug: 'site-settings',
      depth: 0,
      data: { contactFormEnabled: false },
    })
    lastSettingsUpdate = disabled.updatedAt
    await page.goto(`${origin}/iletisim`)
    await expect(
      page.getByText('Form yönetim panelinden etkinleştirildiğinde gönderime açılacak.'),
    ).toBeVisible()
    await expect(page.getByRole('button', { name: 'Gönderim henüz açık değil' })).toBeDisabled()
    expect(
      (
        await post({
          ...contact,
          email: `${prefix}-disabled@example.invalid`,
          idempotencyKey: crypto.randomUUID(),
        })
      ).status(),
    ).toBe(503)
    const noPrivacy = await payload.updateGlobal({
      slug: 'site-settings',
      depth: 0,
      data: { contactFormEnabled: true, privacyNoticeContent: null, privacyNoticeUrl: null },
    })
    lastSettingsUpdate = noPrivacy.updatedAt
    await page.goto(`${origin}/iletisim`)
    await expect(
      page.getByText(/Onaylı aydınlatma metni yayınlandığında gönderime açılacak/),
    ).toBeVisible()
    await page.goto(origin)
    await expect(page).toHaveTitle('DEMO Site Ayarları SEO')
    await expect(page.getByRole('link', { name: 'İletişime geçin', exact: true })).toHaveAttribute(
      'href',
      '/iletisim',
    )
    expect(errors).toEqual([])
  } finally {
    const own = await payload.find({
      collection: 'inquiries',
      overrideAccess: true,
      depth: 0,
      limit: 100,
      where: { fullName: { equals: name } },
    })
    for (const record of own.docs)
      await payload.delete({
        collection: 'inquiries',
        id: record.id,
        overrideAccess: true,
        depth: 0,
      })
    if (categoryId)
      await payload.delete({ collection: 'project-categories', id: categoryId, depth: 0 })
    if (userId) await payload.delete({ collection: 'users', id: userId, depth: 0 })
    const current = await payload.findGlobal({ slug: 'site-settings', depth: 0 })
    if (current.companyName === name && current.updatedAt === lastSettingsUpdate) {
      const { id: _id, createdAt: _createdAt, updatedAt: _updatedAt, ...backup } = original
      await payload.updateGlobal({
        slug: 'site-settings',
        depth: 0,
        data: {
          companyName: null,
          companyDescription: null,
          logo: null,
          contactEmail: null,
          phone: null,
          whatsappNumber: null,
          address: null,
          city: null,
          country: null,
          googleMapsUrl: null,
          instagramUrl: null,
          facebookUrl: null,
          linkedinUrl: null,
          youtubeUrl: null,
          defaultSeoTitle: null,
          defaultSeoDescription: null,
          notificationRecipientEmail: null,
          contactFormEnabled: true,
          quoteFormEnabled: true,
          privacyNoticeContent: null,
          privacyNoticeUrl: null,
          ...backup,
        },
      })
    }
    await payload.destroy()
  }
})
