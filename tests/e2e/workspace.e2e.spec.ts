import { test, expect, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { decode, defaultConfig, encode, type Config } from '../../src/lib/configurator/config'
import { ensureRoom } from '../../src/lib/configurator/workspace'
import { defaultRoomEnvironment } from '../../src/lib/configurator/roomEnvironment'
import sharp from 'sharp'

const base = process.env.RTM_STUDIO_URL || 'http://localhost:3000'
test.use({
  launchOptions: {
    args: [
      '--enable-webgl',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
    ],
  },
})
test.setTimeout(120000)
async function openStudio(page: Page, openCatalog = true, config?: Config) {
  await page.goto(`${base}/tasarim-olustur?urun=mutfak${config ? '#c=' + encode(config) : ''}`)
  await page.locator('.dc-guide[open]').waitFor()
  await page.getByRole('button', { name: 'Rehberi kapat', exact: true }).click()
  await page.locator('canvas').waitFor()
  if (openCatalog) {
    await page.getByRole('button', { name: 'Katalog ve mekân', exact: true }).click()
    await page.locator('.dc-catalog').waitFor()
  }
}
async function currentDesign(page: Page) {
  return decode(await page.evaluate(() => location.hash))
}

test('L kitchen room environment changes the actual scene and survives navigation, undo and reload', async ({
  page,
}, testInfo) => {
  const c = defaultConfig('mutfak')
  if (!c.k) throw new Error('Missing kitchen')
  c.k.layout = 'left'
  ensureRoom(c).environment = structuredClone(defaultRoomEnvironment)
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await openStudio(page, false, c)
  await page.getByRole('button', { name: '4. adım: Kapak ve renk', exact: true }).click()
  const panel = page.locator('.dc-catalog-embedded')
  await panel.getByRole('button', { name: 'Ortam', exact: true }).click()
  await panel.getByRole('button', { name: 'Işık ve stil', exact: true }).click()
  const environment = panel.getByRole('region', { name: 'Ortam tasarımı', exact: true })
  await expect(environment.getByRole('button', { name: 'Gündüz', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await environment
    .getByRole('button', { name: 'Duvar boyası: RAL 6028 Çam yeşili', exact: true })
    .click()
  await environment.getByRole('button', { name: 'Asma tavan + gizli LED', exact: true }).click()
  await environment.getByRole('button', { name: 'Tavana kadar kapalı', exact: true }).click()
  await environment.getByRole('button', { name: 'Sağ duvar', exact: true }).click()
  await environment
    .getByRole('button', { name: 'Vurgu duvarı rengi: RAL 9002 Gri beyaz', exact: true })
    .click()
  await environment.getByRole('button', { name: 'Sıcak beyaz · 2700 K', exact: true }).click()
  await environment.getByRole('button', { name: /Sarkıt lamba/ }).click()
  await environment.getByRole('button', { name: /Üst dolap altı LED/ }).click()
  await environment.getByText('Kapı: kanat ve kasa', { exact: true }).click()
  await environment.getByRole('button', { name: 'Ceviz', exact: true }).click()
  await environment.getByRole('button', { name: 'Tül perde', exact: true }).click()
  await panel.getByRole('button', { name: 'Öğeler', exact: true }).click()
  await panel
    .locator('.dc-catalog-card')
    .filter({ hasText: /^Pencere/ })
    .click()
  await panel.locator('.dc-catalog-card').filter({ hasText: /^Kapı/ }).click()
  await panel.getByRole('button', { name: 'Işık ve stil', exact: true }).click()
  await environment
    .getByRole('button', { name: 'Tezgâh üstünde dekor eşyaları', exact: true })
    .click()
  await expect.poll(async () => (await currentDesign(page)).studio?.environment?.decor).toBe(true)
  const canvas = page.locator('canvas')
  async function brightness() {
    const pixels = await sharp(await canvas.screenshot())
      .resize(1, 1)
      .removeAlpha()
      .raw()
      .toBuffer()
    return (pixels[0] + pixels[1] + pixels[2]) / 3
  }
  const day = await brightness()
  await environment.getByRole('button', { name: 'Gece (lambalar yanık)', exact: true }).click()
  await expect.poll(brightness).toBeLessThan(day * 0.9)
  await page.screenshot({
    path: testInfo.outputPath('environment-night.png'),
    animations: 'disabled',
  })
  const state = (await currentDesign(page)).studio
  expect(state?.environment?.wallPaint).toBe('#2d5546')
  expect(state?.objects).toHaveLength(2)
  await page.getByRole('button', { name: 'Geri al', exact: true }).first().click()
  await expect.poll(async () => (await currentDesign(page)).studio?.environment?.light).toBe('day')
  await page.getByRole('button', { name: 'İleri al', exact: true }).first().click()
  await expect
    .poll(async () => (await currentDesign(page)).studio?.environment?.light)
    .toBe('night')
  await page.getByRole('button', { name: 'Tavan', exact: true }).click()
  await page.screenshot({ path: testInfo.outputPath('ceiling-night.png'), animations: 'disabled' })
  await page.reload()
  await expect.poll(async () => (await currentDesign(page)).studio).toEqual(state)
  await page.getByRole('button', { name: 'Rehberi kapat', exact: true }).click()
  await page.getByRole('button', { name: '4. adım: Kapak ve renk', exact: true }).click()
  await panel.getByRole('button', { name: 'Ortam', exact: true }).click()
  await panel.getByRole('button', { name: 'Işık ve stil', exact: true }).click()
  await expect(
    environment.getByRole('button', { name: 'Gece (lambalar yanık)', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true')
  await expect(environment.getByRole('button', { name: 'Tül perde', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await page.getByRole('button', { name: 'Mekân', exact: true }).click()
  await expect(
    page
      .getByRole('region', { name: 'Ortam tasarımı', exact: true })
      .getByRole('button', { name: 'Gece (lambalar yanık)', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true')
  expect(errors).toEqual([])
})

for (const mobile of [false, true]) {
  test(`finish step directly displays the catalog in place of the old panel (${mobile ? 'mobile' : 'desktop'})`, async ({
    page,
  }, testInfo) => {
    if (mobile) await page.setViewportSize({ width: 390, height: 844 })
    await openStudio(page, false)
    await page.getByRole('button', { name: '4. adım: Kapak ve renk', exact: true }).click()
    const panel = page.locator('.dc-catalog-embedded')
    await expect(panel).toBeVisible()
    await panel.locator('.dc-library-paint > summary').click()
    const palette = panel.getByRole('group', { name: 'Kapak rengi', exact: true })
    await expect(palette.getByRole('button')).toHaveCount(53)
    await expect(page.getByText(/^Hazır .*kombinasyonları$/)).toHaveCount(0)
    const beforeColor = (await currentDesign(page)).o.ral
    await palette
      .getByRole('button', { name: 'Kapak rengi: RAL 6028 Çam yeşili', exact: true })
      .click()
    await expect.poll(async () => (await currentDesign(page)).o.ral).toBe('#2d5546')
    await expect(page.locator('.dc-material-tag')).toContainText('RAL 6028 Çam yeşili')
    if (mobile) await page.locator('.dc-more > summary').click()
    const history = mobile
      ? page.locator('.dc-more')
      : page.getByRole('toolbar', { name: 'Tasarım araçları', exact: true })
    await history.getByRole('button', { name: 'Geri al', exact: true }).click()
    await expect.poll(async () => (await currentDesign(page)).o.ral).toBe(beforeColor)
    await history.getByRole('button', { name: 'İleri al', exact: true }).click()
    await expect.poll(async () => (await currentDesign(page)).o.ral).toBe('#2d5546')
    if (mobile) await page.locator('.dc-more > summary').click()
    await expect(panel.locator('.dc-catalog-count')).toContainText('228 kayıt')
    await expect(page.getByText('Hazır renk kombinasyonları', { exact: true })).not.toBeVisible()
    await expect(page.getByText('Malzeme ve yüzey', { exact: true })).not.toBeVisible()
    await expect(page.getByRole('button', { name: 'Tasarım adımına dön' })).toHaveCount(0)
    await page.screenshot({
      path: testInfo.outputPath('finish-step-catalog.png'),
      animations: 'disabled',
    })
    const canvas = await page.locator('canvas').elementHandle()
    for (const [tab, count, target] of [
      ['Kapak', '228 kayıt', 'front'],
      ['Tezgâh', '44 kayıt', 'countertop'],
      ['Seramik', '327 kayıt', 'floor'],
    ]) {
      await panel
        .locator('.dc-catalog-tabs')
        .getByRole('button', { name: tab, exact: true })
        .click()
      await expect(
        panel.locator('.dc-catalog-tabs').getByRole('button', { name: tab, exact: true }),
      ).toHaveAttribute('aria-pressed', 'true')
      await expect(page.locator('.dc-catalog-count')).toContainText(count)
      if (target === 'floor')
        await expect(
          page.getByRole('combobox', { name: 'Uygulanacak yüzey', exact: true }),
        ).toHaveValue(target)
      if (target === 'front') {
        await page.locator('.dc-catalog-card').first().click()
        await page.getByRole('button', { name: 'Seçili yüzeye uygula', exact: true }).click()
        await expect.poll(async () => (await currentDesign(page)).studio?.front).toBeTruthy()
      }
      await expect(page.locator('.design-studio')).toHaveAttribute('data-step', '4')
    }
    await panel
      .locator('.dc-catalog-tabs')
      .getByRole('button', { name: 'Ortam', exact: true })
      .click()
    await expect(panel.getByRole('heading', { name: 'Oda ölçüleri', exact: true })).toBeVisible()
    await page.getByRole('button', { name: '5. adım: Kulp ve detaylar', exact: true }).click()
    await page.getByRole('button', { name: '4. adım: Kapak ve renk', exact: true }).click()
    await expect(panel.locator('.dc-catalog-count')).toContainText('228 kayıt')
    if (mobile) await panel.getByRole('button', { name: '3B önizlemeyi gör', exact: true }).click()
    await page.getByRole('button', { name: /^Malzeme ve rengi değiştir:/ }).click()
    await expect(page.locator('.dc-finish-details')).toHaveAttribute('open', '')
    await expect(page.locator('#design-color-palette')).toBeVisible()
    await expect(
      palette.getByRole('button', { name: 'Kapak rengi: RAL 6028 Çam yeşili', exact: true }),
    ).toBeFocused()
    await expect(
      palette.getByRole('button', { name: 'Kapak rengi: RAL 6028 Çam yeşili', exact: true }),
    ).toBeInViewport()
    expect(await canvas?.evaluate((node) => node === document.querySelector('canvas'))).toBe(true)
    expect((await currentDesign(page)).studio?.front).toBeTruthy()
    if (mobile)
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        390,
      )
  })
}

test('catalog filters never silently show all results and material selection survives reload', async ({
  page,
}) => {
  await openStudio(page)
  await page.getByRole('button', { name: 'Seramik', exact: true }).click()
  await expect(page.locator('.dc-catalog-count')).toContainText('327 kayıt')
  await page.getByRole('searchbox').fill('UNKNOWN-DEMO-PRODUCT')
  await expect(page.locator('.dc-catalog-empty')).toBeVisible()
  await page.getByRole('searchbox').fill('')
  await page.locator('.dc-catalog-card').first().click()
  await page.getByRole('button', { name: 'Seçili yüzeye uygula', exact: true }).click()
  await expect.poll(async () => (await currentDesign(page)).studio?.floor).toBe('55026090R')
  const before = await currentDesign(page)
  await page.reload()
  await expect
    .poll(async () => (await currentDesign(page)).studio?.floor)
    .toBe(before.studio?.floor)
})

test('left-button placement commits one undoable edit and native outputs download', async ({
  page,
}, testInfo) => {
  await openStudio(page, true, defaultConfig('mutfak'))
  await page.getByRole('button', { name: 'Ortam', exact: true }).click()
  await page.getByRole('button', { name: 'Öğeler', exact: true }).click()
  await page.locator('.dc-catalog-card').filter({ hasText: 'Yemek masası' }).click()
  await expect.poll(async () => (await currentDesign(page)).studio?.objects.length).toBe(1)
  const before = (await currentDesign(page)).studio?.objects[0]
  if (!before) throw new Error('Missing object')
  await page.getByRole('button', { name: 'Üstten', exact: true }).click()
  await page.getByRole('button', { name: 'Nesne taşı', exact: true }).click()
  // Camera replacement and Drei's projected HTML label update on subsequent rendered frames.
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
      ),
  )
  const marker = page.locator(`[data-room-object="${before.id}"]`)
  await marker.waitFor()
  await page.screenshot({ path: testInfo.outputPath('before-placement.png') })
  const box = await marker.boundingBox()
  if (!box) throw new Error('Missing marker')
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  const beforeDragHash = await page.evaluate(() => location.hash)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2 + 65, box.y + box.height / 2 + 15, { steps: 10 })
  expect(await page.evaluate(() => location.hash)).toBe(beforeDragHash)
  await page.mouse.up()
  await page.screenshot({ path: testInfo.outputPath('after-placement.png') })
  await expect.poll(async () => (await currentDesign(page)).studio?.objects[0].x).not.toBe(before.x)
  await page.getByRole('button', { name: 'Geri al', exact: true }).first().click()
  await expect.poll(async () => (await currentDesign(page)).studio?.objects[0].x).toBe(before.x)
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  )
  const restored = await marker.boundingBox()
  if (!restored) throw new Error('Missing restored object')
  await page.mouse.move(restored.x + restored.width / 2, restored.y + restored.height / 2)
  await page.mouse.down()
  await page.mouse.move(restored.x + restored.width / 2 + 35, restored.y + restored.height / 2, {
    steps: 5,
  })
  await page.keyboard.press('Escape')
  await page.mouse.up()
  expect((await currentDesign(page)).studio?.objects[0].x).toBe(before.x)
  await page.getByRole('button', { name: 'İleri al', exact: true }).first().click()
  await expect.poll(async () => (await currentDesign(page)).studio?.objects[0].x).not.toBe(before.x)
  await page.getByRole('button', { name: 'Çıktılar', exact: true }).click()
  await page.locator('.dc-outputs[open]').waitFor()
  const next = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Ölçülü plan ve duvar görünüşleri' }).click()
  const file = await next,
    path = testInfo.outputPath('plan.dxf')
  await file.saveAs(path)
  expect(await readFile(path, 'utf8')).toContain('$INSUNITS\n70\n4')
  await page.getByRole('button', { name: 'Çıktıları kapat', exact: true }).click()
  await expect(page.locator('.dc-outputs[open]')).toHaveCount(0)
})

test('mobile catalog and output dialog stay within the viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openStudio(page)
  await expect(page.locator('.dc-catalog')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await page.getByRole('button', { name: 'Çıktılar', exact: true }).first().click()
  await page.locator('.dc-outputs[open]').waitFor()
  const box = await page.locator('.dc-outputs').boundingBox()
  expect(box?.width).toBeLessThanOrEqual(390)
  await page.getByRole('button', { name: 'Çıktıları kapat', exact: true }).click()
})
