import { describe, expect, it } from 'vitest'
import { configSchema, decode, defaultConfig, encode, resize } from '@/lib/configurator/config'
import {
  activeKitchenStart,
  applyKitchenStart,
  kitchenStarts,
  setKitchenLayout,
} from '@/lib/configurator/kitchenPlanning'
import { applyReferenceKitchen } from '@/lib/configurator/kitchenReference'
import { kitchenGeometry, setKitchenCount, setKitchenKind } from '@/lib/configurator/kitchen'
import { roomChecks } from '@/lib/configurator/workspace'

function reference() {
  const c = defaultConfig('mutfak')
  applyReferenceKitchen(c)
  return c
}

describe('Kitchen starting designs and layout transitions', () => {
  it.each(kitchenStarts)(
    '$name explicitly restores its advertised plan and appliances from an L room',
    (start) => {
      const c = reference()
      setKitchenLayout(c, 'left')
      applyKitchenStart(c, start.id)
      const g = kitchenGeometry(c)
      expect(c.k?.layout).toBe(start.layout)
      expect(activeKitchenStart(c)).toBe(start.id)
      expect(g.sink).toBeDefined()
      expect(g.hob).toBeDefined()
      expect(g.ovenUnit).toBeDefined()
      if (start.id !== 'compact') expect(g.dishwasher).toBeDefined()
      expect(roomChecks(c)).toEqual([])
      expect(configSchema.safeParse(c).success).toBe(true)
      expect(decode(encode(c))).toEqual(c)
    },
  )
  it('keeps room objects and user materials when switching the three straight starts', () => {
    const c = reference(),
      ids = c.studio?.objects.map((o) => o.id)
    if (!c.studio) throw new Error('Missing room')
    c.studio.floor = 'custom-floor'
    c.studio.partitions = [
      {
        id: '48c89f81-2b30-4e64-a191-3763d123c001',
        ax: 150,
        az: 220,
        bx: 240,
        bz: 220,
        thickness: 10,
        height: 200,
      },
    ]
    for (const start of ['compact', 'balanced', 'reference'] as const) {
      applyKitchenStart(c, start)
      expect(c.studio?.objects.map((o) => o.id)).toEqual(ids)
      expect(c.studio?.floor).toBe('custom-floor')
      expect(c.studio?.partitions).toHaveLength(1)
      expect(roomChecks(c)).toEqual([])
    }
  })
  it('mirrors an L kitchen and its room twice without losing any device or lock', () => {
    const c = reference()
    if (!c.studio) throw new Error('Missing room')
    c.studio.partitions = [
      {
        id: '48c89f81-2b30-4e64-a191-3763d123c002',
        ax: 90,
        az: 220,
        bx: 160,
        bz: 220,
        thickness: 10,
        height: 200,
      },
    ]
    c.r.main.lk[1] = true
    const before = structuredClone(c)
    setKitchenLayout(c, 'left')
    const g = kitchenGeometry(c)
    expect(g.sink?.section).toBe(5)
    expect(g.ovenUnit?.section).toBe(3)
    expect(g.dishwasher?.section).toBe(4)
    expect(g.hob?.section).toBe(3)
    expect(c.r.main.lk[4]).toBe(true)
    expect(roomChecks(c)).toEqual([])
    setKitchenLayout(c, 'right')
    expect(c).toEqual(before)
  })
  it.each(['left', 'right'] as const)(
    'keeps all three appliances out of the %s blind corner',
    (layout) => {
      const c = reference()
      applyKitchenStart(c, 'reference')
      setKitchenLayout(c, layout)
      const g = kitchenGeometry(c)
      expect(g.sink?.width).toBe(80)
      expect(g.ovenUnit?.width).toBe(60)
      expect(g.dishwasher?.width).toBe(60)
      expect(g.hob?.section).toBe(g.ovenUnit?.section)
      expect(configSchema.safeParse(c).success).toBe(true)
      expect(roomChecks(c)).toEqual([])
    },
  )
  it('recognizes a custom plan and the restored preset from configuration, not a stale UI flag', () => {
    const c = reference()
    expect(activeKitchenStart(c)).toBe('room')
    const original = structuredClone(c)
    resize(c, 'w', 380)
    expect(activeKitchenStart(c)).toBeNull()
    expect(activeKitchenStart(original)).toBe('room')
    applyKitchenStart(c, 'compact')
    expect(activeKitchenStart(decode(encode(c)))).toBe('compact')
  })
  it('keeps a straight transition atomic if an appliance still occupies the return', () => {
    const c = reference()
    setKitchenKind(c, 'returnLower', 0, 'sink')
    const before = structuredClone(c)
    expect(() => setKitchenLayout(c, 'straight')).toThrow('dönüşteki cihazları')
    expect(c).toEqual(before)
  })
  it('does not erase the active design when a corner cannot fit', () => {
    const c = defaultConfig('mutfak')
    setKitchenCount(c, 'lower', 2)
    setKitchenCount(c, 'upper', 2)
    resize(c, 'w', 120)
    const before = structuredClone(c)
    expect(() => setKitchenLayout(c, 'left')).toThrow('en az')
    expect(c).toEqual(before)
  })
})
