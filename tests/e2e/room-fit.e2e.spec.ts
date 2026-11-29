import { expect, test, type Page } from '@playwright/test'
import {
  decode,
  defaultConfig,
  encode,
  limits,
  products,
  type Config,
} from '../../src/lib/configurator/config'
import {
  addRoomObject,
  ensureRoom,
  roomBounds,
  roomChecks,
} from '../../src/lib/configurator/workspace'
import { objectKinds, objectNames } from '../../src/lib/configurator/workspaceSchema'
import { objectEnvelope } from '../../src/lib/configurator/roomFit'
import { catalog, placeCatalogProduct } from '../../src/lib/configurator/catalog'

test.setTimeout(240000)
const current = (page: Page) => decode(new URL(page.url()).hash)
async function prepare(page: Page, c: Config) {
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript(() => {
    const show = HTMLDialogElement.prototype.showModal
    HTMLDialogElement.prototype.showModal = function () {
      if (!this.classList.contains('dc-guide')) show.call(this)
    }
  })
  await page.goto(`http://localhost:3000/tasarim-olustur#c=${encode(c)}`)
  await expect(page.locator('main.design-studio')).toHaveAttribute('data-ready', 'true')
  await expect(page.locator('.dc-scene canvas')).toHaveAttribute(
    'aria-label',
    'Etkileşimli dolap önizlemesi',
    { timeout: 60000 },
  )
}
async function restore(page: Page, c: Config) {
  await page.evaluate(
    (hash) => {
      location.hash = hash
    },
    'c=' + encode(c),
  )
  await expect(page.locator('main.design-studio')).toHaveAttribute('data-ready', 'true')
}
function assertFits(c: Config) {
  const room = ensureRoom(c),
    b = roomBounds(c)
  for (const o of room.objects) {
    const s = objectEnvelope(o)
    expect(o.x - s.width / 2).toBeGreaterThanOrEqual(b.left - 0.001)
    expect(o.x + s.width / 2).toBeLessThanOrEqual(b.right + 0.001)
    expect(o.z - s.depth / 2).toBeGreaterThanOrEqual(b.back - 0.001)
    expect(o.z + s.depth / 2).toBeLessThanOrEqual(b.front + 0.001)
    expect(s.top).toBeLessThanOrEqual(room.height)
  }
}

test('every room item renders and grows its room through the real measurement controls; undo and reload retain the same scene', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  const first = defaultConfig('ozel')
  addRoomObject(first, 'base')
  await prepare(page, first)
  const canvas = page.locator('.dc-scene canvas'),
    original = await canvas.elementHandle()
  await page.getByRole('button', { name: 'Katalog ve mekân', exact: true }).click()
  const panel = page.locator('.dc-catalog:not(.dc-catalog-embedded)')
  const inspector = panel.locator('.dc-catalog-object')
  for (const kind of objectKinds) {
    const c = defaultConfig('ozel')
    const id = addRoomObject(c, kind)
    await restore(page, c)
    const item = panel.locator('.dc-object-list button')
    await expect(item).toHaveText(`1. ${objectNames[kind]}`)
    await item.click()
    await expect(inspector).toBeVisible()
    await expect(page.locator(`[data-room-object="${id}"]`)).toBeVisible()
    await page.locator('.dc-scene').screenshot({ path: `.tools/room-fit/items/${kind}.png` })
    for (const [label, value, key] of [
      ['Genişlik', 400, 'w'],
      ['Derinlik', 300, 'd'],
      ['Yükseklik', 350, 'h'],
      ['Yerden yükseklik', 350, 'y'],
    ] as const) {
      const input = inspector.getByRole('spinbutton', { name: label, exact: true })
      await input.fill(String(value))
      await input.press('Enter')
      await expect.poll(() => current(page).studio?.objects[0][key]).toBe(value)
      assertFits(current(page))
    }
    expect(current(page).studio?.height).toBeGreaterThanOrEqual(700)
    const beforeRotation = current(page)
    await inspector.getByRole('button', { name: /90° döndür/ }).click()
    await expect
      .poll(() => current(page).studio?.objects[0].rotation)
      .toBe(((beforeRotation.studio?.objects[0].rotation ?? 0) + 90) % 360)
    assertFits(current(page))
    await page.getByRole('button', { name: 'Geri al', exact: true }).click()
    await expect.poll(() => current(page)).toEqual(beforeRotation)
    await expect(canvas).toBeVisible()
  }
  expect(await canvas.evaluate((node, initial) => node === initial, original)).toBe(true)
  const saved = current(page)
  await page.reload()
  await expect.poll(() => current(page)).toEqual(saved)
  await expect(canvas).toHaveAttribute('aria-label', 'Etkileşimli dolap önizlemesi', {
    timeout: 45000,
  })
  expect(errors).toEqual([])
})

test('all six furniture products grow the room from their own width controls without a page or WebGL error', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await prepare(page, defaultConfig('ozel'))
  const options = page.getByRole('button', { name: 'Seçenekler paneli', exact: true })
  if ((await options.getAttribute('aria-expanded')) === 'false') await options.click()
  for (const product of products) {
    const c = defaultConfig(product)
    Object.assign(ensureRoom(c), { width: c.d.w, depth: 140, height: 240 })
    await restore(page, c)
    const label = product === 'mutfak' ? 'Ana duvar genişliği' : 'Genişlik'
    const input = page
      .locator('.dc-panel-scroll')
      .getByRole('spinbutton', { name: label, exact: true })
      .first()
    await expect(input).toHaveValue(String(c.d.w))
    await input.fill(String(limits[product].w[1]))
    await input.press('Enter')
    await expect.poll(() => current(page).d.w).toBe(limits[product].w[1])
    expect(current(page).studio?.width).toBeGreaterThanOrEqual(limits[product].w[1])
    await page.locator('.dc-scene').screenshot({ path: `.tools/room-fit/products/${product}.png` })
    const toolbar = await page
      .locator('.dc-stage-toolbar')
      .evaluate((el) => ({ width: el.clientWidth, scroll: el.scrollWidth }))
    expect(toolbar.scroll).toBeLessThanOrEqual(toolbar.width + 1)
  }
  expect(errors).toEqual([])
})

test('every placeable catalog entry renders individually with local model assets and no browser errors', async ({
  page,
}) => {
  test.setTimeout(360000)
  const errors: string[] = [],
    failedAssets: string[] = [],
    loadedAssets = new Set<string>()
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  page.on('response', (response) => {
    if (!response.url().includes('/material-catalog/')) return
    if (response.status() >= 400) failedAssets.push(response.url())
    else loadedAssets.add(new URL(response.url()).pathname)
  })
  await prepare(page, defaultConfig('ozel'))
  await page.getByRole('button', { name: 'Katalog ve mekân', exact: true }).click()
  const panel = page.locator('.dc-catalog:not(.dc-catalog-embedded)')
  for (const product of catalog.filter((p) =>
    ['module', 'cabinet', 'toilet'].includes(p.category),
  )) {
    const c = defaultConfig('ozel'),
      id = placeCatalogProduct(c, product)
    await restore(page, c)
    const item = panel.locator('.dc-object-list button')
    await expect(item).toHaveText(`1. ${product.name}`)
    await item.click()
    await expect(page.locator(`[data-room-object="${id}"]`)).toBeVisible()
    if (product.models?.length) {
      const object = c.studio?.objects[0]
      if (!object) throw new Error('Missing placed model')
      const model = product.models.reduce((best, next) =>
        Math.abs(next.width - object.w) < Math.abs(best.width - object.w) ? next : best,
      )
      await expect.poll(() => loadedAssets.has(model.url), { timeout: 15000 }).toBe(true)
    }
    assertFits(current(page))
    await page
      .locator('.dc-scene')
      .screenshot({ path: `.tools/room-fit/catalog/${product.id}.png` })
  }
  expect(failedAssets).toEqual([])
  expect(errors).toEqual([])
})

test('plan resizing grows a narrow room on mobile without overflow and preserves the edit in 3B', async ({
  page,
}) => {
  const c = defaultConfig('banyo')
  Object.assign(ensureRoom(c), { width: 200, depth: 150, height: 270 })
  const id = addRoomObject(c, 'shower')
  await prepare(page, c)
  for (const width of [320, 390, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: 1000 })
    await expect
      .poll(() =>
        page.locator('.dc-stage-toolbar').evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      )
      .toBe(true)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
      true,
    )
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('button', { name: 'Yerleşim planı', exact: true }).click()
  const plan = page.locator('.dc-room-plan-editor')
  await plan.locator('.dc-plan-object-list button').filter({ hasText: 'Duşakabin' }).click()
  const input = plan.getByRole('spinbutton', { name: 'Öğe genişliği', exact: true })
  await input.fill('400')
  await input.press('Enter')
  await expect.poll(() => current(page).studio?.objects.find((o) => o.id === id)?.w).toBe(400)
  assertFits(current(page))
  expect(current(page).studio?.width).toBeGreaterThanOrEqual(400)
  expect(roomChecks(current(page))).toEqual([])
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
    true,
  )
  await page.screenshot({ path: '.tools/room-fit/mobile-plan.png' })
  await plan.getByRole('button', { name: /Kaydet ve 3B/ }).click()
  await expect(page.locator('.dc-scene canvas')).toBeVisible()
  await page.screenshot({ path: '.tools/room-fit/mobile-3d.png' })
})

test('material controls remain clickable above the selection dock and catalog images keep their frame at every width', async ({
  page,
}) => {
  const warnings: string[] = []
  page.on('console', (message) => {
    if (
      message.type() === 'warning' &&
      message.text().includes('has either width or height modified')
    )
      warnings.push(message.text())
  })
  await prepare(page, defaultConfig('mutfak'))
  for (const width of [320, 390, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: 1000 })
    const tag = page.locator('.dc-material-tag')
    await expect(tag).toBeVisible()
    await expect
      .poll(() =>
        tag.evaluate((element) => {
          const box = element.getBoundingClientRect(),
            hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)
          return hit === element || (hit !== null && element.contains(hit))
        }),
      )
      .toBe(true)
  }
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.getByRole('button', { name: '4. adım: Kapak ve renk', exact: true }).click()
  const image = page.locator('.dc-catalog-embedded .dc-catalog-card img').first()
  for (const width of [1440, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 1000 })
    const options = page.getByRole('button', { name: 'Seçenekler paneli', exact: true })
    if ((await options.getAttribute('aria-expanded')) === 'false') await options.click()
    await image.scrollIntoViewIfNeeded()
    await expect
      .poll(() =>
        image.evaluate(
          (node) => node instanceof HTMLImageElement && node.complete && node.naturalWidth > 0,
        ),
      )
      .toBe(true)
    expect(await image.evaluate((node) => getComputedStyle(node).objectFit)).toBe('contain')
  }
  expect(warnings).toEqual([])
})
