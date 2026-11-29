import { expect, test, type Page } from '@playwright/test'
import { decode } from '../../src/lib/configurator/config'

async function kitchen(page: Page) {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/api/tasarim-baglanti', (route) =>
    route.fulfill({ status: 503, json: { error: 'offline' } }),
  )
  await page.addInitScript(() => {
    const show = HTMLDialogElement.prototype.showModal
    HTMLDialogElement.prototype.showModal = function () {
      if (!this.classList.contains('dc-guide')) show.call(this)
    }
  })
  await page.goto('http://localhost:3000/tasarim-olustur')
  await expect(page.getByRole('button', { name: 'Mutfağı incele', exact: true })).toBeEnabled({
    timeout: 60000,
  })
  await expect(page).toHaveURL(/#c=[\w-]+$/)
}

test('reference kitchen review keeps the canvas, revisions, history and shared configuration', async ({
  page,
}) => {
  test.setTimeout(120000)
  await page.setViewportSize({ width: 1440, height: 960 })
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await kitchen(page)
  await expect.poll(() => decode(new URL(page.url()).hash).k?.layout).toBe('right')
  const canvas = page.locator('.dc-scene canvas'),
    original = await canvas.elementHandle()
  await page.getByRole('button', { name: 'Mutfağı incele', exact: true }).click()
  await expect(page.locator('main.design-studio')).toHaveAttribute('data-review', 'true')
  await expect(page.getByRole('button', { name: 'Genel', exact: true })).toBeFocused()
  await expect(page.locator('.dc-kitchen-selection-dock')).toBeHidden()
  const controls = page.getByRole('group', { name: 'Mutfak inceleme araçları', exact: true })
  await controls.getByRole('button', { name: 'Gece', exact: true }).click()
  await controls.getByRole('button', { name: '2700 K sıcak ışık', exact: true }).click()
  await expect.poll(() => decode(new URL(page.url()).hash).studio?.environment?.kelvin).toBe(2700)
  await expect(
    controls.getByRole('button', { name: 'Otomatik döndür', exact: true }),
  ).toBeDisabled()
  await controls.getByRole('button', { name: 'Tüm kapakları aç', exact: true }).click()
  await expect(
    controls.getByRole('button', { name: 'Tüm kapakları kapat', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true')
  await controls.getByRole('button', { name: 'Tüm kapakları kapat', exact: true }).click()
  for (const name of ['Üstten', 'Tavan', 'Sol duvar', 'Sağ duvar', 'Genel'])
    await page.getByRole('button', { name, exact: true }).click()
  await page.screenshot({ path: '.tools/kitchen-review/desktop-night.png' })
  const sceneBox = await canvas.boundingBox()
  if (!sceneBox) throw new Error('Kitchen canvas is missing')
  await canvas.click({ position: { x: sceneBox.width * 0.58, y: sceneBox.height * 0.64 } })
  await expect(page.locator('main.design-studio')).toHaveAttribute('data-step', '3')
  await controls.getByRole('button', { name: 'Düzenlemeye dön', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Mutfağı incele', exact: true })).toBeFocused()
  if (await page.locator('.dc-workspace.dc-panel-hidden').count())
    await page.getByRole('button', { name: 'Seçenekler paneli', exact: true }).click()
  await page.locator('.dc-steps button').nth(0).click()
  const width = page.getByRole('spinbutton', { name: 'Ana duvar genişliği', exact: true })
  await width.fill('380')
  await width.press('Enter')
  await expect.poll(() => decode(new URL(page.url()).hash).d.w).toBe(380)
  await page.getByRole('button', { name: 'Geri al', exact: true }).click()
  await expect.poll(() => decode(new URL(page.url()).hash).d.w).toBe(360)
  await page.getByRole('button', { name: 'İleri al', exact: true }).click()
  await expect.poll(() => decode(new URL(page.url()).hash).d.w).toBe(380)
  expect(await canvas.evaluate((node, initial) => node === initial, original)).toBe(true)
  const revised = decode(new URL(page.url()).hash)
  await page.reload()
  await expect.poll(() => decode(new URL(page.url()).hash)).toEqual(revised)
  await page.getByRole('button', { name: 'Mutfağı incele', exact: true }).click()
  await page.keyboard.press('Escape')
  await expect(page.locator('main.design-studio')).toHaveAttribute('data-review', 'false')
  await expect(page.getByRole('button', { name: 'Mutfağı incele', exact: true })).toBeFocused()
  expect(errors).toEqual([])
})

test('review controls fit mobile, trap keyboard focus and stop rotation when changing view', async ({
  page,
}) => {
  test.setTimeout(120000)
  await page.setViewportSize({ width: 390, height: 844 })
  await kitchen(page)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.getByRole('button', { name: 'Mutfağı incele', exact: true }).click()
  const rotate = page.getByRole('button', { name: 'Otomatik döndür', exact: true })
  await rotate.click()
  await expect(rotate).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Üstten', exact: true }).click()
  await expect(rotate).toHaveAttribute('aria-pressed', 'false')
  await page.getByRole('button', { name: 'Genel', exact: true }).click()
  const controls = page.locator('.dc-kitchen-review-controls'),
    box = await controls.boundingBox()
  if (!box) throw new Error('Review controls are not rendered')
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(390)
  expect(box.y + box.height).toBeLessThanOrEqual(844)
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    .toBe(true)
  const exit = page.getByRole('button', { name: 'Düzenlemeye dön', exact: true })
  await exit.focus()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'Genel', exact: true })).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(exit).toBeFocused()
  await page.screenshot({ path: '.tools/kitchen-review/mobile.png' })
  await page.setViewportSize({ width: 320, height: 740 })
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    .toBe(true)
  await expect(exit).toBeInViewport()
  await page.screenshot({ path: '.tools/kitchen-review/mobile-320.png' })
})
