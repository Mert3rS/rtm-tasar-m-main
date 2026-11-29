import { describe, expect, it } from 'vitest'
import { configSchema, decode, defaultConfig, encode } from '@/lib/configurator/config'
import { applyReferenceKitchen } from '@/lib/configurator/kitchenReference'
import { kitchenGeometry, setKitchenKind, setKitchenWidth } from '@/lib/configurator/kitchen'
import { roomChecks } from '@/lib/configurator/workspace'
import { wallOpenings } from '@/lib/configurator/roomEnvironment'
import { designMessage } from '@/lib/configurator/summary'

describe('Reference kitchen starting design', () => {
  it('fits the room without collisions and makes real door/window openings', () => {
    const c = defaultConfig('mutfak')
    applyReferenceKitchen(c)
    expect(configSchema.safeParse(c).success).toBe(true)
    expect(roomChecks(c)).toEqual([])
    expect(wallOpenings(c, 'left')).toHaveLength(1)
    expect(wallOpenings(c, 'right')).toHaveLength(1)
    expect(wallOpenings(c, 'back')).toEqual([])
    const g = kitchenGeometry(c)
    expect(g.modules).toHaveLength(5)
    expect(g.returnModules).toHaveLength(2)
    expect(g.sink?.section).toBe(0)
    expect(g.dishwasher?.section).toBe(1)
    expect(g.ovenUnit?.section).toBe(2)
    expect(g.hob?.section).toBe(2)
    expect(g.height).toBeLessThan(c.studio?.height ?? 0)
  })

  it('keeps a revised appliance, independent widths and room in a shared link and quote', () => {
    const c = defaultConfig('mutfak')
    applyReferenceKitchen(c)
    setKitchenKind(c, 'returnLower', 0, 'sink')
    setKitchenWidth(c, 'upper', 0, 80)
    const restored = decode(`#c=${encode(c)}`)
    expect(restored).toEqual(c)
    expect(kitchenGeometry(restored).sink?.row).toBe('returnLower')
    expect(restored.r.main.w[0]).toBe(60)
    expect(restored.k?.modules?.upper.w[0]).toBe(80)
    expect(designMessage(restored, 'https://rtm.example/t/reference')).toContain('Buzdolabı')
  })

  it('does not change other product types or legacy configurations unless explicitly applied', () => {
    const other = defaultConfig('gardirop'),
      before = structuredClone(other)
    applyReferenceKitchen(other)
    expect(other).toEqual(before)
    const legacy = defaultConfig('mutfak')
    delete legacy.k?.modules
    expect(decode(`#c=${encode(legacy)}`)).toEqual(legacy)
    expect(legacy.studio).toBeUndefined()
  })
})
