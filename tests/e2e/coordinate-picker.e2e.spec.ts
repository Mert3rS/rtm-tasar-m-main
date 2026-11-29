import { expect, test } from '@playwright/test'

import { cleanupTestUser, seedTestUser, testUser } from '../helpers/seedUser'

const origin = 'http://localhost:3000'

test.describe('admin coordinate globe picker', () => {
  test.beforeAll(seedTestUser)
  test.afterAll(cleanupTestUser)

  test.beforeEach(async ({ page }) => {
    const response = await page.request.post(`${origin}/api/users/login`, {
      data: testUser,
    })
    expect(response.ok()).toBe(true)
  })

  test('sets city and project coordinates while keeping native number inputs', async ({ page }) => {
    await page.goto(`${origin}/admin/collections/cities/create`)
    const cityPicker = page.locator('.rtm-coordinate-picker')
    await expect(cityPicker).toBeVisible()
    await expect(cityPicker.locator('canvas')).toBeVisible()
    await expect(cityPicker.locator('.rtm-coordinate-globe')).toHaveAttribute('data-ready', 'true')
    await cityPicker.locator('canvas').click()
    await expect(page.locator('input[name="latitude"]')).not.toHaveValue('')
    await expect(page.locator('input[name="longitude"]')).not.toHaveValue('')

    await page.goto(`${origin}/admin/collections/projects/create`)
    const projectPicker = page.locator('.rtm-coordinate-picker')
    await expect(projectPicker).toBeVisible()
    await expect(projectPicker.locator('.rtm-coordinate-globe')).toHaveAttribute(
      'data-ready',
      'true',
    )
    await projectPicker.locator('canvas').click()
    await expect(page.locator('input[name="globeLatitude"]')).not.toHaveValue('')
    await expect(page.locator('input[name="globeLongitude"]')).not.toHaveValue('')
    await expect(projectPicker.getByRole('button', { name: 'Özel konumu temizle' })).toBeVisible()
  })
})
