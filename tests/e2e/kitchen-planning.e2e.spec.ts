import { expect, test, type Page } from '@playwright/test'
import { decode, defaultConfig, encode } from '../../src/lib/configurator/config'
import { kitchenGeometry, setKitchenKind } from '../../src/lib/configurator/kitchen'
import { applyReferenceKitchen } from '../../src/lib/configurator/kitchenReference'
import { roomChecks } from '../../src/lib/configurator/workspace'

async function open(page: Page, hash = '') {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript(() => {
    const show = HTMLDialogElement.prototype.showModal
    HTMLDialogElement.prototype.showModal = function () {
      if (!this.classList.contains('dc-guide')) show.call(this)
    }
  })
  await page.goto(`http://localhost:3000/tasarim-olustur${hash}`)
  await expect(page.locator('main.design-studio')).toHaveAttribute('data-ready', 'true')
  await expect(page.locator('.dc-scene canvas')).toHaveAttribute(
    'aria-label',
    'Etkileşimli dolap önizlemesi',
    { timeout: 45000 },
  )
  const options = page.getByRole('button', { name: 'Seçenekler paneli', exact: true })
  if ((await options.getAttribute('aria-expanded')) === 'false') await options.click()
  await expect(page.locator('.dc-kitchen-picker')).toBeVisible()
  await expect(page).toHaveURL(/#c=[\w-]+$/)
}
const config = (page: Page) => decode(new URL(page.url()).hash)

test('starts have one truthful selection and never inherit a hidden appliance or the previous L plan', async ({
  page,
}) => {
  test.setTimeout(150000)
  await page.setViewportSize({ width: 1440, height: 1050 })
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await open(page)
  const starts = page.getByRole('group', { name: 'Başlangıç düzenleri', exact: true })
  const original = await page.locator('.dc-scene canvas').elementHandle()
  await expect(starts.locator('button[aria-pressed="true"]')).toHaveCount(1)
  await expect(starts.getByRole('button', { name: /Referans mutfak/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  for (const [name, width] of [
    ['Kompakt 240', 240],
    ['Vitrinli 300', 300],
    ['Dengeli 360', 360],
  ] as const) {
    await starts.getByRole('button', { name: new RegExp(name) }).click()
    await expect.poll(() => config(page).d.w).toBe(width)
    expect(config(page).k?.layout).toBe('straight')
    const geometry = kitchenGeometry(config(page))
    expect(geometry.sink).toBeDefined()
    expect(geometry.hob).toBeDefined()
    expect(geometry.ovenUnit).toBeDefined()
    if (width !== 240) expect(geometry.dishwasher).toBeDefined()
    expect(roomChecks(config(page))).toEqual([])
    await expect(starts.locator('button[aria-pressed="true"]')).toHaveCount(1)
    await expect(starts.getByRole('button', { name: new RegExp(name) })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await expect(starts.getByRole('button', { name: /Referans mutfak/ })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
  }
  await page.getByRole('button', { name: 'Geri al', exact: true }).click()
  await expect(starts.getByRole('button', { name: /Vitrinli 300/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await page.getByRole('button', { name: 'İleri al', exact: true }).click()
  await expect(starts.getByRole('button', { name: /Dengeli 360/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  const before = config(page)
  await page.getByRole('button', { name: 'L · Sola dönüş', exact: true }).click()
  await expect.poll(() => config(page).k?.layout).toBe('left')
  await expect(starts.locator('button[aria-pressed="true"]')).toHaveCount(0)
  await expect(page.locator('.dc-kitchen-picker-heading').first()).toContainText('Özel düzen')
  await page.getByRole('button', { name: 'Geri al', exact: true }).click()
  await expect.poll(() => config(page)).toEqual(before)
  await page.locator('.dc-kitchen-picker').scrollIntoViewIfNeeded()
  await page.screenshot({ path: '.tools/kitchen-planning/desktop.png' })
  expect(
    await page.locator('.dc-scene canvas').evaluate((node, initial) => node === initial, original),
  ).toBe(true)
  await page.reload()
  if (await page.locator('.dc-workspace.dc-panel-hidden').count())
    await page.locator('.dc-options-toggle').click()
  await expect(starts.getByRole('button', { name: /Dengeli 360/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  expect(errors).toEqual([])
})

test('left/right L choices keep the reference devices and restore the same kitchen with undo', async ({
  page,
}) => {
  test.setTimeout(120000)
  await page.setViewportSize({ width: 1440, height: 1000 })
  await open(page)
  const before = config(page)
  await page.getByRole('button', { name: 'L · Sola dönüş', exact: true }).click()
  await expect.poll(() => config(page).k?.layout).toBe('left')
  const geometry = kitchenGeometry(config(page))
  expect(geometry.sink?.section).toBe(5)
  expect(geometry.dishwasher?.section).toBe(4)
  expect(geometry.ovenUnit?.section).toBe(3)
  expect(geometry.hob?.section).toBe(3)
  expect(roomChecks(config(page))).toEqual([])
  await page.getByRole('button', { name: 'L · Sağa dönüş', exact: true }).click()
  await expect.poll(() => config(page)).toEqual(before)
  const c = defaultConfig('mutfak')
  applyReferenceKitchen(c)
  setKitchenKind(c, 'returnLower', 0, 'sink')
  await open(page, `#c=${encode(c)}`)
  await page.getByRole('button', { name: 'Düz mutfak', exact: true }).click()
  await expect(page.locator('.dc-kitchen-picker-error')).toContainText('dönüşteki cihazları')
  expect(config(page)).toEqual(c)
  await expect(page.getByRole('button', { name: 'L · Sağa dönüş', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
})

test('cards and plan controls fit narrow panels and keep selection after a mobile revision', async ({
  page,
}) => {
  test.setTimeout(120000)
  await page.setViewportSize({ width: 390, height: 844 })
  await open(page)
  const starts = page.getByRole('group', { name: 'Başlangıç düzenleri', exact: true })
  await starts.getByRole('button', { name: /Kompakt 240/ }).click()
  await expect.poll(() => config(page).d.w).toBe(240)
  await page.locator('.dc-kitchen-picker').scrollIntoViewIfNeeded()
  await page.screenshot({ path: '.tools/kitchen-planning/mobile-390.png' })
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 })
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      .toBe(true)
    for (const selector of ['.dc-kitchen-preset', '.dc-kitchen-layouts button']) {
      const fit = await page
        .locator(selector)
        .evaluateAll((nodes) => nodes.every((node) => node.scrollWidth <= node.clientWidth + 1))
      expect(fit).toBe(true)
    }
  }
  await page.getByRole('button', { name: 'L · Sağa dönüş', exact: true }).click()
  await expect.poll(() => config(page).k?.layout).toBe('right')
  await expect(starts.locator('button[aria-pressed="true"]')).toHaveCount(0)
  await page.locator('.dc-kitchen-layouts').scrollIntoViewIfNeeded()
  await page.screenshot({ path: '.tools/kitchen-planning/mobile-320.png' })
})
