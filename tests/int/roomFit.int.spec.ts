import { describe, expect, it } from 'vitest'
import {
  configSchema,
  decode,
  defaultConfig,
  encode,
  limits,
  products,
  resize,
  type Config,
} from '@/lib/configurator/config'
import {
  addRoomObject,
  ensureRoom,
  roomBounds,
  roomChecks,
  roomObjectBlocked,
  rotateRoomObject,
} from '@/lib/configurator/workspace'
import { objectKinds } from '@/lib/configurator/workspaceSchema'
import { fitRoomToDesign, objectEnvelope, resizeRoomObject } from '@/lib/configurator/roomFit'
import { catalog, placeCatalogProduct } from '@/lib/configurator/catalog'
import { outputUnits } from '@/lib/configurator/workspaceOutputs'
import { applyReferenceKitchen } from '@/lib/configurator/kitchenReference'
import { defaultRoomEnvironment, wallOpenings } from '@/lib/configurator/roomEnvironment'

function containsEveryObject(c: Config) {
  const room = ensureRoom(c),
    bounds = roomBounds(c)
  expect(configSchema.safeParse(c).error?.issues).toBeUndefined()
  for (const object of room.objects) {
    const size = objectEnvelope(object, c)
    expect(object.x - size.width / 2).toBeGreaterThanOrEqual(bounds.left - 0.001)
    expect(object.x + size.width / 2).toBeLessThanOrEqual(bounds.right + 0.001)
    expect(object.z - size.depth / 2).toBeGreaterThanOrEqual(bounds.back - 0.001)
    expect(object.z + size.depth / 2).toBeLessThanOrEqual(bounds.front + 0.001)
    expect(size.top).toBeLessThanOrEqual(room.height)
  }
  expect(decode('#c=' + encode(c))).toEqual(c)
}

describe('Automatic room fitting', () => {
  it.each(['roller', 'sheer'] as const)(
    'fits %s curtain hardware below the ceiling and retains wall openings after rotation',
    (curtain) => {
      const c = defaultConfig('ozel'),
        id = addRoomObject(c, 'window')
      ensureRoom(c).environment = { ...defaultRoomEnvironment, curtain }
      resizeRoomObject(c, id, { w: 400, h: 350, y: 350 })
      expect(ensureRoom(c).height).toBe(709)
      for (let turn = 0; turn < 4; turn++) {
        rotateRoomObject(c, id)
        const count = (['back', 'left', 'right', 'front'] as const).reduce(
          (total, wall) => total + wallOpenings(c, wall).length,
          0,
        )
        expect(count).toBe(1)
        containsEveryObject(c)
        expect(objectEnvelope(ensureRoom(c).objects[0], c).top).toBeLessThanOrEqual(
          ensureRoom(c).height,
        )
      }
    },
  )
  it.each(products)(
    'fits the complete %s product, including upper/side units, after a width edit',
    (product) => {
      const c = defaultConfig(product)
      Object.assign(ensureRoom(c), { width: c.d.w, depth: 120, height: 240 })
      const previous = structuredClone(c)
      resize(c, 'w', limits[product].w[1])
      fitRoomToDesign(c, previous)
      containsEveryObject(c)
      const room = ensureRoom(c),
        bounds = roomBounds(c)
      for (const unit of outputUnits(c)) {
        expect(unit.x - unit.width / 2).toBeGreaterThanOrEqual(bounds.left - 0.001)
        expect(unit.x + unit.width / 2).toBeLessThanOrEqual(bounds.right + 0.001)
        expect(unit.y + unit.height).toBeLessThanOrEqual(room.height)
      }
    },
  )

  for (const product of products) {
    it.each(objectKinds)(
      `${product}: resizes, elevates and rotates %s without losing its dimensions`,
      (kind) => {
        const c = defaultConfig(product)
        const id = addRoomObject(c, kind)
        const oldCount = c.studio?.objects.length
        resizeRoomObject(c, id, { w: 400, h: 350, d: 300, y: 350, rotation: 45 })
        containsEveryObject(c)
        const object = c.studio?.objects.find((item) => item.id === id)
        expect(object).toMatchObject({ w: 400, h: 350, d: 300, y: 350, rotation: 45 })
        expect(c.studio?.objects).toHaveLength(oldCount ?? 0)
        rotateRoomObject(c, id)
        containsEveryObject(c)
        const large = structuredClone(c.studio)
        resizeRoomObject(c, id, { w: 60, h: 100, d: 30, y: 0 })
        expect(c.studio?.width).toBe(large?.width)
        expect(c.studio?.depth).toBe(large?.depth)
        expect(c.studio?.height).toBe(large?.height)
        containsEveryObject(c)
      },
    )
  }

  it.each(catalog.filter((p) => ['cabinet', 'module', 'toilet'].includes(p.category)))(
    'places catalog $id at its actual dimensions with a reversible share link',
    (product) => {
      const c = defaultConfig('ozel')
      placeCatalogProduct(c, product)
      fitRoomToDesign(c)
      containsEveryObject(c)
      expect(roomChecks(c)).toEqual([])
    },
  )

  it('grows a full room to find an empty location instead of stacking new furniture', () => {
    const c = defaultConfig('ozel')
    Object.assign(ensureRoom(c), { width: 240, depth: 180 })
    const depth = ensureRoom(c).depth
    for (let i = 0; i < 8; i++) addRoomObject(c, 'table')
    fitRoomToDesign(c)
    containsEveryObject(c)
    expect(ensureRoom(c).depth).toBeGreaterThan(depth)
    expect(roomChecks(c)).toEqual([])
  })

  it.each(objectKinds)(
    'adds two %s items without stacking them, preserving wall attachment for openings',
    (kind) => {
      const c = defaultConfig('ozel')
      addRoomObject(c, kind)
      addRoomObject(c, kind)
      const room = ensureRoom(c)
      expect(roomObjectBlocked(c, room.objects[1])).toBe(false)
      containsEveryObject(c)
      if (['door', 'window', 'vent', 'towelRadiator'].includes(kind)) {
        const b = roomBounds(c),
          item = room.objects[1],
          size = objectEnvelope(item)
        expect(
          Math.min(
            Math.abs(item.x - size.width / 2 - b.left),
            Math.abs(item.x + size.width / 2 - b.right),
            Math.abs(item.z - size.depth / 2 - b.back),
            Math.abs(item.z + size.depth / 2 - b.front),
          ),
        ).toBeLessThan(0.001)
      }
    },
  )

  it('moves an enlarged shower into clear space instead of intersecting the vanity', () => {
    const c = defaultConfig('banyo'),
      id = addRoomObject(c, 'shower')
    const before = structuredClone(c)
    resizeRoomObject(c, id, { w: 400, d: 300 })
    const object = ensureRoom(c).objects[0]
    expect(roomObjectBlocked(c, object)).toBe(false)
    expect(object).toMatchObject({ w: 400, d: 300 })
    expect(ensureRoom(c).depth).toBeGreaterThanOrEqual(ensureRoom(before).depth)
    containsEveryObject(c)
    // The plan's wall attachment can propose the occupied back wall; the central
    // transaction still resolves the newly introduced overlap before committing.
    object.z = -c.d.d / 2 + object.d / 2
    fitRoomToDesign(c, before)
    expect(roomObjectBlocked(c, object)).toBe(false)
  })

  it('retains deliberately overlapping placements during an unrelated material edit', () => {
    const c = defaultConfig('ozel')
    addRoomObject(c, 'table', undefined, { x: 0, z: 100 })
    addRoomObject(c, 'table', undefined, { x: 0, z: 100 })
    const before = structuredClone(c)
    c.o.renk = 'beyaz'
    fitRoomToDesign(c, before)
    expect(c.studio?.objects).toEqual(before.studio?.objects)
    expect(roomChecks(c).some((message) => message.includes('çakışıyor'))).toBe(true)
  })

  it('preserves side appliances and wall openings when the main reference kitchen grows', () => {
    const c = defaultConfig('mutfak')
    applyReferenceKitchen(c)
    const before = structuredClone(c)
    resize(c, 'w', 600)
    fitRoomToDesign(c, before)
    containsEveryObject(c)
    expect(roomChecks(c)).toEqual([])
    const fridge = c.studio?.objects.find((o) => o.kind === 'fridge')
    expect(fridge && fridge.x + fridge.w / 2).toBeLessThanOrEqual(-300 + 3)
    const fitted = structuredClone(c)
    fitRoomToDesign(c, before)
    expect(c).toEqual(fitted)
  })

  it('retains hidden items and walls and accounts for their full height on re-enable', () => {
    const c = defaultConfig('ozel'),
      id = addRoomObject(c, 'base')
    const room = ensureRoom(c)
    room.objects[0].visible = false
    room.partitions = [
      { id: crypto.randomUUID(), ax: 10, az: 20, bx: 100, bz: 20, height: 500, thickness: 10 },
    ]
    resizeRoomObject(c, id, { h: 350, y: 350 })
    expect(room.height).toBe(704)
    room.objects[0].visible = true
    containsEveryObject(c)
    expect(room.partitions).toHaveLength(1)
  })

  it('does not mutate the original design when an impossible edit is rejected', () => {
    const original = defaultConfig('ozel')
    addRoomObject(original, 'table')
    const snapshot = encode(original),
      draft = structuredClone(original)
    ensureRoom(draft).objects[0].h = 1000
    expect(() => fitRoomToDesign(draft, original)).toThrow('sığmıyor')
    expect(encode(original)).toBe(snapshot)
  })

  it('rejects an explicit room shrink that cannot contain its existing objects', () => {
    const c = defaultConfig('ozel'),
      id = addRoomObject(c, 'table')
    resizeRoomObject(c, id, { w: 400 })
    const previous = structuredClone(c)
    ensureRoom(c).width = 200
    expect(() => fitRoomToDesign(c, previous)).toThrow('küçültülemiyor')
  })
})
