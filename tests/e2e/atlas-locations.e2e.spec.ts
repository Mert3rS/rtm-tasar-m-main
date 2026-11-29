import { expect as baseExpect, test } from '@playwright/test'
import { getPayload } from 'payload'
import sharp from 'sharp'
import config from '../../src/payload.config'
import { ATLAS_ROTATION_INTERVAL_MS } from '../../src/lib/atlasMotion'

const origin = 'http://localhost:3000'
const expect = baseExpect.configure({ timeout: 15_000 })
test.setTimeout(120_000)

test('automatic project rotation uses three-second steps and keeps tabs contained', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(origin)
  const atlas = page.locator('.featured-atlas')
  await atlas.scrollIntoViewIfNeeded()
  const initial = await atlas.getAttribute('data-active-entry')
  await expect(atlas.locator('.atlas-playback-note')).toHaveText('3 saniyede bir proje')
  await expect
    .poll(() => atlas.getAttribute('data-active-entry'), { timeout: 8_000 })
    .not.toBe(initial)

  const buttons = atlas.locator('.featured-atlas-city-list button')
  const last = buttons.nth((await buttons.count()) - 1)
  await last.click()
  await expect
    .poll(() =>
      last.evaluate((button) => {
        const list = button.parentElement
        if (!list) return false
        const item = button.getBoundingClientRect()
        const viewport = list.getBoundingClientRect()
        return item.left >= viewport.left - 1 && item.right <= viewport.right + 1
      }),
    )
    .toBe(true)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
    true,
  )
})

test('requested countries select real globe points without requiring project content', async ({
  page,
}, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(origin)
  const atlas = page.locator('.featured-atlas')
  await atlas.scrollIntoViewIfNeeded()
  const canvas = atlas.locator('canvas')
  await expect(canvas).toHaveCount(1)
  const originalCanvas = await canvas.elementHandle()
  const marker = atlas.locator('.atlas-globe-location')
  for (const country of ['İstanbul', 'İzmir', 'Hollanda', 'Suudi Arabistan', 'Katar']) {
    const choice = atlas
      .locator('.featured-atlas-city-list')
      .getByRole('button', { name: country, exact: true })
    await choice.focus()
    await choice.press('Enter')
    await expect(choice).toHaveAttribute('aria-pressed', 'true')
    await expect(atlas.locator('.featured-atlas-map-heading p')).toContainText(country)
    await expect(marker).toHaveAttribute('aria-label', new RegExp(`^${country.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`))
    await expect(marker.locator('.atlas-globe-location-label')).toContainText(country)
    const latitude = Number(await marker.getAttribute('data-latitude'))
    const longitude = Number(await marker.getAttribute('data-longitude'))
    expect(latitude).toBeGreaterThanOrEqual(-90)
    expect(latitude).toBeLessThanOrEqual(90)
    expect(longitude).toBeGreaterThanOrEqual(-180)
    expect(longitude).toBeLessThanOrEqual(180)
    // Check the rendered tip and surface target, not only the input coordinates.
    await expect
      .poll(() =>
        marker.evaluate((button) => {
          const target = button.querySelector('.atlas-globe-location-target')
          const icon = button.querySelector('svg')
          const canvas = button.closest('.globe-canvas')?.querySelector('canvas')
          if (!target || !icon || !canvas) return Infinity
          const point = target.getBoundingClientRect()
          const pin = icon.getBoundingClientRect()
          const view = canvas.getBoundingClientRect()
          return Math.max(
            Math.abs(point.x + point.width / 2 - view.x - view.width / 2),
            Math.abs(point.y + point.height / 2 - view.y - view.height / 2),
            Math.abs(pin.bottom - point.y - point.height / 2),
          )
        }),
      )
      .toBeLessThan(2)
  }
  await page.locator('.theme-toggle').click()
  expect(await canvas.evaluate((element, original) => element === original, originalCanvas)).toBe(
    true,
  )
  await expect(atlas.locator('.featured-atlas-city-list button[aria-pressed="true"]')).toHaveText(
    'Katar',
  )
  await page.screenshot({ path: info.outputPath('atlas-countries-desktop.png') })
  await page.setViewportSize({ width: 390, height: 844 })
  await atlas
    .locator('.featured-atlas-city-list')
    .getByRole('button', { name: 'İzmir', exact: true })
    .click()
  await expect(atlas.locator('.featured-atlas-map-heading p')).toContainText('İzmir')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
    true,
  )
  await page.screenshot({ path: info.outputPath('atlas-countries-mobile.png') })
})

test('manual destinations wait for arrival and stay selected until automatic exploration resumes', async ({
  page,
}, info) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto(origin)
  const atlas = page.locator('.featured-atlas')
  await atlas.scrollIntoViewIfNeeded()
  const globe = atlas.locator('.globe-canvas')
  await expect(atlas.locator('.atlas-globe-location')).toBeVisible()
  await atlas
    .locator('.featured-atlas-city-list')
    .getByRole('button', { name: 'Katar', exact: true })
    .click()
  await expect(globe).toHaveAttribute('data-atlas-travelling', 'true')
  await expect(atlas.locator('.atlas-globe-location')).toHaveCount(0)
  // A second selection must cancel the pending Qatar pin rather than reintroducing it later.
  await atlas
    .locator('.featured-atlas-city-list')
    .getByRole('button', { name: 'İzmir', exact: true })
    .click()
  const izmirId = await atlas
    .locator('.featured-atlas-city-list')
    .getByRole('button', { name: 'İzmir', exact: true })
    .getAttribute('data-location-id')
  await expect(globe).toHaveAttribute('data-atlas-city', izmirId ?? '')
  await expect(globe).toHaveAttribute('data-atlas-travelling', 'false')
  await expect(atlas.locator('.atlas-globe-location-label strong')).toHaveText('İzmir')
  await expect(atlas.locator('.atlas-globe-location-label')).toBeInViewport()
  await expect(
    page.getByRole('button', { name: 'Otomatik geçişi başlat', exact: true }),
  ).toBeVisible()
  await page.screenshot({ path: info.outputPath('atlas-arrival-desktop.png') })
  await page.waitForTimeout(ATLAS_ROTATION_INTERVAL_MS + 500)
  await expect(atlas.locator('.featured-atlas-city-list button[aria-pressed="true"]')).toHaveText(
    'İzmir',
  )
  await page.getByRole('button', { name: 'Otomatik geçişi başlat', exact: true }).click()
  await expect(
    page.getByRole('button', { name: 'Otomatik geçişi durdur', exact: true }),
  ).toBeVisible()
  await page.setViewportSize({ width: 390, height: 844 })
  await atlas
    .locator('.featured-atlas-city-list')
    .getByRole('button', { name: 'Hollanda', exact: true })
    .click()
  await expect(atlas.locator('.atlas-globe-location-label strong')).toHaveText('Hollanda')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
    true,
  )
  await page.screenshot({ path: info.outputPath('atlas-arrival-mobile.png') })
})

test('a published featured CMS project replaces its country placeholder and unpublishing restores it', async ({
  page,
}) => {
  test.skip(process.env.RTM_CMS_E2E !== '1', 'Temporary local DEMO records only')
  if (
    process.env.NODE_ENV === 'production' ||
    !['localhost', '127.0.0.1', '[::1]'].includes(
      new URL(process.env.DATABASE_URI || 'postgresql://localhost').hostname,
    )
  ) {
    throw new Error('Local development database required')
  }
  const payload = await getPayload({ config })
  const prefix = `atlas-qa-${crypto.randomUUID()}`
  const ids: { country?: number; city?: number; project?: number; media?: number } = {}
  try {
    let country = (
      await payload.find({
        collection: 'countries',
        where: { code: { equals: 'NL' } },
        depth: 0,
        limit: 1,
      })
    ).docs[0]
    if (!country) {
      country = await payload.create({
        collection: 'countries',
        data: { name: 'DEMO Hollanda', code: 'NL', slug: prefix },
      })
      ids.country = country.id
    }
    const city = await payload.create({
      collection: 'cities',
      data: {
        name: `DEMO ${prefix}`,
        slug: `${prefix}-city`,
        country: country.id,
        latitude: 52.1,
        longitude: 4.3,
      },
    })
    ids.city = city.id
    const data = await sharp({
      create: { width: 800, height: 600, channels: 3, background: '#34536d' },
    })
      .jpeg()
      .toBuffer()
    const media = await payload.create({
      collection: 'media',
      data: { alt: `DEMO ${prefix} geometric test image`, usage: 'image' },
      file: { data, name: `${prefix}.jpg`, mimetype: 'image/jpeg', size: data.length },
    })
    ids.media = media.id
    const project = await payload.create({
      collection: 'projects',
      draft: true,
      data: {
        title: `DEMO ${prefix} project`,
        slug: `${prefix}-project`,
        shortDescription: 'DEMO temporary publication test; not customer content.',
        city: city.id,
        coverImage: media.id,
        globeLatitude: 52.2,
        globeLongitude: 4.4,
        featured: true,
        displayOrder: -2147483647,
        _status: 'draft',
      },
    })
    ids.project = project.id
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto(origin)
    const atlas = page.locator('.featured-atlas')
    await atlas.scrollIntoViewIfNeeded()
    await expect(
      atlas
        .locator('.featured-atlas-city-list')
        .getByRole('button', { name: 'Hollanda', exact: true }),
    ).toBeVisible()
    await expect(atlas.getByText(project.title, { exact: true })).toHaveCount(0)

    await payload.update({
      collection: 'projects',
      id: project.id,
      draft: false,
      data: { _status: 'published' },
    })
    await page.reload()
    await atlas.scrollIntoViewIfNeeded()
    await atlas
      .locator('.featured-atlas-city-list')
      .getByRole('button', { name: city.name, exact: true })
      .click()
    await expect(atlas.locator('.atlas-project-card h3')).toHaveText(project.title)
    await expect(atlas.locator('.atlas-project-image')).toHaveAttribute(
      'href',
      `/projeler/${project.slug}`,
    )
    await expect(atlas.locator('.atlas-project-image img')).toHaveAttribute('alt', media.alt)
    await expect(atlas.locator('.atlas-globe-location')).toHaveAttribute('data-latitude', '52.2')
    await expect(atlas.locator('.atlas-globe-location')).toHaveAttribute('data-longitude', '4.4')
    await expect(
      atlas
        .locator('.featured-atlas-city-list')
        .getByRole('button', { name: 'Hollanda', exact: true }),
    ).toHaveCount(0)

    await payload.update({ collection: 'projects', id: project.id, data: { _status: 'draft' } })
    await page.reload()
    await atlas.scrollIntoViewIfNeeded()
    await atlas
      .locator('.featured-atlas-city-list')
      .getByRole('button', { name: 'Hollanda', exact: true })
      .click()
    await expect(atlas.locator('.atlas-location-card h3')).toHaveText('Hollanda')
    await expect(atlas.getByText(project.title, { exact: true })).toHaveCount(0)
  } finally {
    if (ids.project) await payload.delete({ collection: 'projects', id: ids.project })
    if (ids.city) await payload.delete({ collection: 'cities', id: ids.city })
    if (ids.media) await payload.delete({ collection: 'media', id: ids.media })
    if (ids.country) await payload.delete({ collection: 'countries', id: ids.country })
  }
})
