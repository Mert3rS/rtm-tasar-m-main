import { expect, test } from '@playwright/test'
import { defaultConfig, encode, decode } from '../../src/lib/configurator/config'

test.use({
  hasTouch: true,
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

for (const width of [320, 390, 1440]) {
  test(`dimensions, work triangle and placement operate at ${width}px`, async ({
    page,
  }, testInfo) => {
    const c = defaultConfig('mutfak')
    if (!c.k) throw new Error('Missing kitchen')
    c.k.layout = 'left'
    await page.setViewportSize({ width, height: 900 })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto(`http://localhost:3000/tasarim-olustur?urun=mutfak#c=${encode(c)}`)
    await page.getByRole('button', { name: 'Rehberi kapat', exact: true }).click()
    await expect(page.locator('.dc-scene canvas')).toBeVisible()
    const canvas = await page.locator('.dc-scene canvas').elementHandle()
    const tools = page.getByRole('toolbar', { name: 'Ölçüm ve yerleşim araçları', exact: true })
    for (const name of ['Çalışma üçgeni', 'Ölçüler', 'Nesne taşı', 'Mesafe ölç'])
      await expect(tools.getByRole('button', { name, exact: true })).toBeInViewport({ ratio: 1 })
    await tools.getByRole('button', { name: 'Ölçüler', exact: true }).click()
    await expect(page.locator('[data-dimension="main-total"]')).toContainText('360 cm')
    await expect(page.locator('[data-dimension="return-total"]')).toContainText('240 cm')
    if (width === 1440) {
      await tools.getByRole('button', { name: 'Nesne taşı', exact: true }).click()
      const moduleDock = page.getByRole('group', { name: 'Yerleşim kontrolleri', exact: true })
      const original = decode(await page.evaluate(() => location.hash)).k?.modules?.lower[1]
      await moduleDock.getByRole('button', { name: 'Seçili modülü sağa taşı', exact: true }).click()
      await expect
        .poll(async () => decode(await page.evaluate(() => location.hash)).k?.modules?.lower[2])
        .toBe(original)
      await moduleDock.getByRole('button', { name: 'Seçili modülü sola taşı', exact: true }).click()
      await expect
        .poll(async () => decode(await page.evaluate(() => location.hash)).k?.modules?.lower[1])
        .toBe(original)
      await tools.getByRole('button', { name: 'Nesne taşı', exact: true }).click()
    }
    await tools.getByRole('button', { name: 'Çalışma üçgeni', exact: true }).click()
    if (width < 768) await page.locator('.dc-analysis-readout > summary').click()
    await expect(page.locator('[data-work-edge]')).toHaveCount(1)
    await page.getByRole('button', { name: 'Buzdolabı ekle', exact: true }).click()
    await expect(page.locator('[data-work-edge]')).toHaveCount(3)
    if (width < 768) await page.locator('.dc-analysis-readout > summary').click()
    const dock = page.getByRole('group', { name: 'Yerleşim kontrolleri', exact: true })
    await expect(dock).toBeVisible()
    const state = async () => decode(await page.evaluate(() => location.hash))
    await expect.poll(async () => (await state()).studio?.objects.length).toBe(1)
    const before = (await state()).studio?.objects[0]
    if (!before) throw new Error('Missing refrigerator')
    await dock.getByRole('button', { name: 'Nesneyi sağa kaydır', exact: true }).click()
    await expect.poll(async () => (await state()).studio?.objects[0].x).toBe(before.x + 5)
    await dock.focus()
    await page.keyboard.press('ArrowLeft')
    await expect.poll(async () => (await state()).studio?.objects[0].x).toBe(before.x)
    await dock.getByRole('button', { name: 'Nesneyi 90 derece döndür', exact: true }).click()
    await expect.poll(async () => (await state()).studio?.objects[0].rotation).toBe(90)
    await page.screenshot({
      path: testInfo.outputPath(`tools-${width}.png`),
      animations: 'disabled',
    })
    if (width === 1440) {
      await page.getByRole('button', { name: 'Koyu temaya geç', exact: true }).click()
      await page.screenshot({
        path: testInfo.outputPath('tools-dark-desktop.png'),
        animations: 'disabled',
      })
      await page.setViewportSize({ width: 390, height: 900 })
      await page.screenshot({
        path: testInfo.outputPath('tools-dark-mobile.png'),
        animations: 'disabled',
      })
      await page.setViewportSize({ width: 1440, height: 900 })
    }
    await tools.getByRole('button', { name: 'Mesafe ölç', exact: true }).click()
    await expect(dock).toHaveCount(0)
    const box = await page.locator('.dc-scene canvas').boundingBox()
    if (!box) throw new Error('Missing canvas')
    if (width < 768) {
      await page.touchscreen.tap(box.x + box.width * 0.4, box.y + box.height * 0.55)
      await page.touchscreen.tap(box.x + box.width * 0.6, box.y + box.height * 0.55)
    } else {
      await page.mouse.click(box.x + box.width * 0.4, box.y + box.height * 0.55)
      await page.mouse.click(box.x + box.width * 0.6, box.y + box.height * 0.55)
    }
    await expect(page.locator('.dc-scene .dc-triangle-chip:not([data-work-edge])')).toHaveCount(1)
    await page.keyboard.press('Escape')
    await expect(tools.getByRole('button', { name: 'Mesafe ölç', exact: true })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
    expect(
      await canvas?.evaluate((node) => node === document.querySelector('.dc-scene canvas')),
    ).toBe(true)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    expect(errors).toEqual([])
  })
}
