import { getPayload, Payload } from 'payload'

import { describe, it, beforeAll, afterAll, expect } from 'vitest'

let payload: Payload

// Real CMS access is opt-in and local only. Ordinary unit checks must never trigger DB push.
const enabled = process.env.RTM_CMS_E2E === '1'
const originalMigrationFlag = process.env.PAYLOAD_MIGRATING
describe.skipIf(!enabled)('API', () => {
  beforeAll(async () => {
    const host = new URL(process.env.DATABASE_URI || '').hostname
    if (!['localhost', '127.0.0.1', '[::1]'].includes(host))
      throw new Error('CMS tests require a local database.')
    process.env.PAYLOAD_MIGRATING = 'true'
    const { default: config } = await import('@/payload.config')
    const payloadConfig = await config
    payload = await getPayload({ config: payloadConfig })
  })
  afterAll(async () => {
    if (payload) await payload.destroy()
    if (originalMigrationFlag === undefined) delete process.env.PAYLOAD_MIGRATING
    else process.env.PAYLOAD_MIGRATING = originalMigrationFlag
  })

  it('fetches users', async () => {
    const users = await payload.find({
      collection: 'users',
    })
    expect(users).toBeDefined()
  })
})
