import { describe, expect, it } from 'vitest'
import { configSchema, decode, defaultConfig, encode, products } from '@/lib/configurator/config'
import {
  addRoomObject,
  ensureRoom,
  reorderModule,
  roomChecks,
  roomFor,
  snapPosition,
} from '@/lib/configurator/workspace'
import { catalog, applyCatalogMaterial, placeCatalogProduct } from '@/lib/configurator/catalog'
import { cutCsv, cutParts, dxfDocument, outputUnits } from '@/lib/configurator/workspaceOutputs'

describe('Shared design workspace', () => {
  it('does not change old v2 payloads or encoded links until the room is edited', () => {
    const c = defaultConfig(),
      before = encode(c)
    roomFor(c)
    expect(c.studio).toBeUndefined()
    expect(encode(c)).toBe(before)
  })
  it.each(products)('round-trips room placement and materials for %s', (product) => {
    const c = defaultConfig(product),
      tile = catalog.find((p) => p.category === 'ceramic')
    if (!tile) throw new Error('Missing catalog')
    addRoomObject(c, 'table')
    applyCatalogMaterial(c, tile, 'floor')
    expect(configSchema.safeParse(c).success).toBe(true)
    expect(decode('#c=' + encode(c))).toEqual(c)
  })
  it('snaps a rotated object inside all four room boundaries', () => {
    const c = defaultConfig()
    const id = addRoomObject(c, 'table'),
      o = ensureRoom(c).objects.find((o) => o.id === id)
    if (!o) throw new Error('Missing object')
    o.rotation = 90
    const p = snapPosition(c, o, 9999, -9999),
      r = roomFor(c)
    expect(p.x + o.d / 2).toBeLessThanOrEqual(r.width / 2)
    expect(p.z - o.w / 2).toBeGreaterThanOrEqual(-c.d.d / 2)
  })
  it('retains module width, interior and device identity on reordering', () => {
    const c = defaultConfig('mutfak'),
      before = structuredClone(c)
    if (!c.k?.modules) throw new Error('Missing kitchen')
    const hob = c.k.modules.hob,
      kind = c.k.modules.lower[1]
    reorderModule(c, 'lower', 1, 4)
    expect(c.k.modules.lower[4]).toBe(kind)
    expect(c.r.main.g[4]).toEqual(before.r.main.g[1])
    if (hob?.index === 1) expect(c.k.modules.hob?.index).toBe(4)
    expect(configSchema.safeParse(c).success).toBe(true)
  })
  it.each(['gardirop', 'portmanto', 'banyo', 'tv'] as const)(
    'keeps %s parallel arrays valid after movement',
    (product) => {
      const c = defaultConfig(product),
        before = c.r.main.g[0]
      reorderModule(c, 'main', 0, c.r.main.w.length - 1)
      expect(c.r.main.g.at(-1)).toEqual(before)
      expect(configSchema.safeParse(c).success).toBe(true)
    },
  )
  it('rejects excessive objects, duplicate identities and unsafe external references', () => {
    const c = defaultConfig()
    addRoomObject(c, 'table')
    const r = ensureRoom(c)
    r.objects.push({ ...r.objects[0] })
    expect(configSchema.safeParse(c).success).toBe(false)
    r.objects.pop()
    r.objects[0].product = 'https://example.com/model.glb'
    expect(configSchema.safeParse(c).success).toBe(false)
  })
  it('reports geometric overlaps without silently deleting a placement', () => {
    const c = defaultConfig()
    addRoomObject(c, 'table', undefined, { x: 0, z: 140 })
    addRoomObject(c, 'table', undefined, { x: 0, z: 140 })
    expect(roomChecks(c).some((m) => m.includes('çakışıyor'))).toBe(true)
    expect(c.studio?.objects).toHaveLength(2)
  })
  it('preserves imported manufacturer models in the schedule and excludes fabricated panel dimensions', () => {
    const c = defaultConfig(),
      p = catalog.find((p) => p.category === 'cabinet' && p.models?.length)
    if (!p) throw new Error('Missing model')
    placeCatalogProduct(c, p)
    expect(outputUnits(c).find((u) => u.name === p.name)?.imported).toBe(true)
    expect(cutParts(c).some((p2) => p2.module === p.name)).toBe(false)
    expect(cutCsv(c)).toContain('Üretici modeli; panel kesimi dahil değil')
  })
  it('exports millimetre CAD geometry and positive panel dimensions for every product', () => {
    for (const product of products) {
      const c = defaultConfig(product)
      const dxf = dxfDocument(c)
      expect(dxf).toContain('$INSUNITS\n70\n4')
      expect(dxf).not.toMatch(/NaN|Infinity/)
      expect(dxf).toContain('Duvar A')
      expect(cutParts(c).every((p) => p.width > 0 && p.height > 0)).toBe(true)
    }
  })
})
