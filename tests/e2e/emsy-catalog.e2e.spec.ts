import { test, expect } from '@playwright/test'
import { decode } from '../../src/lib/configurator/config'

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
test.setTimeout(90000)

for (const width of [320, 390, 768, 1440]) {
  test(`EMSY selection and library navigation work at ${width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 900 })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const errors: string[] = []
    const external: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('request', (request) => {
      if (new URL(request.url()).hostname.includes('emsykapak')) external.push(request.url())
    })
    await page.goto('http://localhost:3000/tasarim-olustur?urun=mutfak')
    await page.getByRole('button', { name: 'Rehberi kapat', exact: true }).click()
    await page.getByRole('button', { name: '4. adım: Kapak ve renk', exact: true }).click()
    const panel = page.locator('.dc-catalog-embedded')
    await expect(panel.locator('.dc-catalog-count')).toContainText('228 kayıt')
    for (const button of await panel.locator('.dc-catalog-tabs button').all()) {
      const box = await button.boundingBox()
      expect(box?.height).toBeGreaterThanOrEqual(44)
    }
    expect(await panel.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true)
    await panel.getByRole('combobox', { name: 'Seri', exact: true }).selectOption('4000 Serisi')
    await expect(panel.locator('.dc-catalog-count')).toContainText('19 kayıt')
    await panel.getByRole('searchbox').fill('EMSY 4507')
    await expect(panel.locator('.dc-catalog-card')).toHaveCount(1)
    await panel.locator('.dc-catalog-card').click()
    const dialog = page.locator('.dc-catalog-detail[open]')
    await expect(dialog.getByRole('heading')).toHaveText('EMSY 4507')
    await expect(dialog.getByRole('img')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(panel.locator('.dc-catalog-card')).toBeFocused()
    await panel.locator('.dc-catalog-card').click()
    await dialog.getByRole('button', { name: 'Seçili yüzeye uygula', exact: true }).click()
    await expect
      .poll(async () => decode(await page.evaluate(() => location.hash)).studio?.front)
      .toMatch(/^emsy-4507-/)
    await expect(panel.locator('[data-selected="true"]')).toHaveCount(1)
    await panel.getByRole('button', { name: 'Temizle', exact: true }).click()
    await panel.locator('.dc-library-paint > summary').click()
    await panel
      .getByRole('button', { name: 'Kapak rengi: RAL 6028 Çam yeşili', exact: true })
      .click()
    await expect
      .poll(async () => decode(await page.evaluate(() => location.hash)).o.ral)
      .toBe('#2d5546')
    await panel.locator('.dc-library-paint > summary').click()
    if (width < 768) {
      await panel.getByRole('button', { name: '3B önizlemeyi gör', exact: true }).click()
      await expect(page.locator('.dc-workspace')).toHaveAttribute('data-snap', 'closed')
      await page.getByRole('button', { name: 'Seçenekler paneli', exact: true }).click()
    }
    await panel.getByRole('button', { name: 'Ortam', exact: true }).click()
    await expect(
      panel.getByRole('spinbutton', { name: 'Oda genişliği', exact: true }),
    ).toBeVisible()
    await panel.getByRole('button', { name: 'Işık ve stil', exact: true }).click()
    await panel.getByRole('button', { name: 'Gece (lambalar yanık)', exact: true }).click()
    await expect
      .poll(async () => decode(await page.evaluate(() => location.hash)).studio?.environment?.light)
      .toBe('night')
    await panel.getByRole('button', { name: 'Öğeler', exact: true }).click()
    await expect(panel.locator('.dc-catalog-card').filter({ hasText: /^Pencere/ })).toBeVisible()
    await page.screenshot({
      path: testInfo.outputPath(`library-${width}.png`),
      animations: 'disabled',
    })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await page.getByRole('button', { name: '1. adım: Ürün ve ölçü', exact: true }).click()
    const opener = page.getByRole('button', { name: /^Mekânı düzenle:/ })
    await opener.click()
    const library = page.locator('.dc-catalog:not(.dc-catalog-embedded)')
    expect(await library.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(
      true,
    )
    await library.getByRole('button', { name: 'Tasarım adımına dön', exact: true }).click()
    await expect(opener).toBeFocused()
    await page.reload()
    await expect
      .poll(async () => decode(await page.evaluate(() => location.hash)).studio?.front)
      .toMatch(/^emsy-4507-/)
    expect(errors).toEqual([])
    expect(external).toEqual([])
  })
}
