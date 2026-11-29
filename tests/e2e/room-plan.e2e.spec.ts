import { expect, test, type Page } from '@playwright/test'
import { decode, defaultConfig, encode } from '../../src/lib/configurator/config'
import { ensureRoom } from '../../src/lib/configurator/workspace'

const showerId = '4cf7f698-5599-4c40-8a3c-94ef90752101'
const toiletId = '4cf7f698-5599-4c40-8a3c-94ef90752102'
function fixture() {
  const c = defaultConfig('banyo')
  Object.assign(ensureRoom(c), {
    width: 200,
    depth: 150,
    height: 270,
    objects: [
      { id: showerId, kind: 'shower', x: -55, z: 79, y: 0, rotation: 0, w: 90, h: 205, d: 90 },
      { id: toiletId, kind: 'toilet', x: 73, z: 55, y: 0, rotation: 270, w: 36, h: 40, d: 54 },
      {
        id: '4cf7f698-5599-4c40-8a3c-94ef90752103',
        kind: 'vent',
        x: 96,
        z: 100,
        y: 210,
        rotation: 270,
        w: 40,
        h: 30,
        d: 8,
      },
      {
        id: '4cf7f698-5599-4c40-8a3c-94ef90752104',
        kind: 'towelRadiator',
        x: -96,
        z: 0,
        y: 50,
        rotation: 90,
        w: 40,
        h: 110,
        d: 8,
      },
    ],
  })
  return c
}
async function open(page: Page, canvas = true) {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript(() => {
    const show = HTMLDialogElement.prototype.showModal
    HTMLDialogElement.prototype.showModal = function () {
      if (!this.classList.contains('dc-guide')) show.call(this)
    }
  })
  await page.goto(`http://localhost:3000/tasarim-olustur#c=${encode(fixture())}`)
  await expect(page.locator('main.design-studio')).toHaveAttribute('data-ready', 'true')
  if (canvas)
    await expect(page.locator('.dc-scene canvas')).toHaveAttribute(
      'aria-label',
      'Etkileşimli dolap önizlemesi',
      { timeout: 45000 },
    )
  await page.getByRole('button', { name: 'Yerleşim planı', exact: true }).click()
  await expect(page.locator('.dc-room-plan-svg')).toBeVisible()
}
const current = (page: Page) => decode(new URL(page.url()).hash)
async function point(page: Page, x: number, z: number) {
  return page.locator('.dc-room-plan-svg').evaluate(
    (svg, p) => {
      if (!(svg instanceof SVGSVGElement)) throw new Error('Missing plan SVG')
      const matrix = svg.getScreenCTM()
      if (!matrix) throw new Error('Missing plan transform')
      const point = new DOMPoint(p.x, p.z).matrixTransform(matrix)
      return { x: point.x, y: point.y }
    },
    { x, z },
  )
}
async function drag(page: Page, from: { x: number; z: number }, to: { x: number; z: number }) {
  const a = await point(page, from.x, from.z),
    b = await point(page, to.x, to.z)
  await page.mouse.move(a.x, a.y)
  await page.mouse.down()
  await page.mouse.move(b.x, b.y, { steps: 8 })
  await page.mouse.up()
}

test('measured plan drag commits once, cancels safely and shares visibility with the 3B scene', async ({
  page,
}) => {
  test.setTimeout(120000)
  await page.setViewportSize({ width: 1440, height: 1000 })
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await open(page)
  const canvas = page.locator('.dc-scene canvas'),
    original = await canvas.elementHandle()
  const plan = page.locator('.dc-room-plan-editor')
  await expect(plan).toContainText('200 cm')
  await expect(plan).toContainText('150 cm')
  await drag(page, { x: 45, z: 105 }, { x: 155, z: 105 })
  await expect.poll(() => current(page).studio?.objects.find((o) => o.id === showerId)?.x).toBe(55)
  await plan.getByRole('button', { name: 'Geri al', exact: true }).click()
  await expect.poll(() => current(page).studio?.objects.find((o) => o.id === showerId)?.x).toBe(-55)
  await plan.getByRole('button', { name: 'İleri al', exact: true }).click()
  await expect.poll(() => current(page).studio?.objects.find((o) => o.id === showerId)?.x).toBe(55)
  const before = current(page)
  const a = await point(page, 155, 105),
    b = await point(page, 45, 105)
  await page.mouse.move(a.x, a.y)
  await page.mouse.down()
  await page.mouse.move(b.x, b.y, { steps: 6 })
  await page.keyboard.press('Escape')
  await page.mouse.up()
  expect(current(page)).toEqual(before)
  await plan.getByRole('checkbox', { name: /Duvara yakala/ }).uncheck()
  await page.locator(`[data-plan-object="${showerId}"]`).focus()
  await page.keyboard.press('ArrowLeft')
  await expect.poll(() => current(page).studio?.objects.find((o) => o.id === showerId)?.x).toBe(50)
  await plan.getByRole('switch', { name: 'Klozet 2 görünürlüğü', exact: true }).click()
  await expect(page.locator(`[data-plan-object="${toiletId}"]`)).toHaveCount(0)
  await expect
    .poll(() => current(page).studio?.objects.find((o) => o.id === toiletId)?.visible)
    .toBe(false)
  await plan.getByRole('switch', { name: 'Klozet 2 görünürlüğü', exact: true }).click()
  await expect(page.locator(`[data-plan-object="${toiletId}"]`)).toHaveCount(1)
  await plan.getByRole('button', { name: /Kaydet ve 3B tasarıma geç/ }).click()
  await expect(canvas).toBeVisible()
  expect(await canvas.evaluate((node, first) => node === first, original)).toBe(true)
  const saved = current(page)
  await page.reload()
  await expect.poll(() => current(page)).toEqual(saved)
  expect(errors).toEqual([])
})

test('walls support drawing, numeric placement, undo, removal and a shared reload', async ({
  page,
}) => {
  test.setTimeout(120000)
  await page.setViewportSize({ width: 1440, height: 1000 })
  await open(page)
  const plan = page.locator('.dc-room-plan-editor')
  await plan.getByRole('button', { name: 'Duvarları çiz', exact: true }).click()
  await drag(page, { x: 110, z: 65 }, { x: 110, z: 140 })
  await expect.poll(() => current(page).studio?.partitions?.length).toBe(1)
  expect(current(page).studio?.partitions?.[0]).toMatchObject({ ax: 110, az: 65, bx: 110, bz: 140 })
  for (const [name, value] of [
    ['Duvar başlangıç X', '110'],
    ['Duvar başlangıç Z', '65'],
    ['Duvar bitiş X', '190'],
    ['Duvar bitiş Z', '65'],
  ]) {
    const input = plan.getByRole('spinbutton', { name, exact: true })
    await input.fill(value)
    await input.press('Enter')
  }
  await plan.getByRole('button', { name: 'Duvar ekle', exact: true }).click()
  await expect.poll(() => current(page).studio?.partitions?.length).toBe(2)
  await plan.getByRole('button', { name: /Bölme duvarı 1/ }).click()
  await plan.getByRole('button', { name: 'Seçili duvarı kaldır', exact: true }).click()
  await expect.poll(() => current(page).studio?.partitions?.length).toBe(1)
  await plan.getByRole('button', { name: 'Geri al', exact: true }).click()
  await expect.poll(() => current(page).studio?.partitions?.length).toBe(2)
  const saved = current(page)
  await page.reload()
  await page.getByRole('button', { name: 'Yerleşim planı', exact: true }).click()
  await expect.poll(() => current(page)).toEqual(saved)
  await expect(page.locator('.dc-plan-partition')).toHaveCount(2)
  await page.screenshot({ path: '.tools/room-plan/desktop-walls.png' })
})

test('mobile plan keeps touch placement and its save action usable at 390 and 320 px', async ({
  page,
}) => {
  test.setTimeout(120000)
  await page.setViewportSize({ width: 390, height: 844 })
  await open(page)
  const a = await point(page, 45, 105),
    b = await point(page, 155, 105)
  const session = await page.context().newCDPSession(page)
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: a.x, y: a.y, id: 1 }],
  })
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [{ x: b.x, y: b.y, id: 1 }],
  })
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await expect.poll(() => current(page).studio?.objects.find((o) => o.id === showerId)?.x).toBe(55)
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: b.x, y: b.y, id: 2 }],
  })
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [{ x: a.x, y: a.y, id: 2 }],
  })
  await session.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] })
  expect(current(page).studio?.objects.find((o) => o.id === showerId)?.x).toBe(55)
  await session.detach()
  const save = page.getByRole('button', { name: /Kaydet ve 3B tasarıma geç/ })
  await expect(save).toBeInViewport({ ratio: 1 })
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    .toBe(true)
  await page.screenshot({ path: '.tools/room-plan/mobile-390.png' })
  await page.setViewportSize({ width: 320, height: 740 })
  await expect(save).toBeInViewport({ ratio: 1 })
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    .toBe(true)
  await page.screenshot({ path: '.tools/room-plan/mobile-320.png' })
})

test.describe('without WebGL', () => {
  test('plan editing stays available with the 3B fallback', async ({ playwright }) => {
    test.setTimeout(90000)
    const browser = await playwright.chromium.launch({
      args: ['--disable-webgl', '--disable-webgl2'],
    })
    try {
      const context = await browser.newContext({ storageState: 'tests/e2e/consent-state.json' })
      const page = await context.newPage()
      await page.setViewportSize({ width: 1280, height: 900 })
      await open(page, false)
      await expect(page.locator('.dc-room-plan-svg')).toBeVisible()
      await page.getByRole('switch', { name: 'Klozet 2 görünürlüğü', exact: true }).click()
      await expect
        .poll(() => current(page).studio?.objects.find((o) => o.id === toiletId)?.visible)
        .toBe(false)
      await page.screenshot({ path: '.tools/room-plan/without-webgl.png' })
    } finally {
      await browser.close()
    }
  })
})
