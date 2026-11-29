import { describe, expect, it } from 'vitest'
import { configSchema, decode, defaultConfig, encode, type Config } from '@/lib/configurator/config'
import {
  addPlanWall,
  orthogonalWall,
  planCabinets,
  planObjectPosition,
  planWarnings,
  resizePlanRoom,
} from '@/lib/configurator/roomPlan'
import {
  addRoomObject,
  ensureRoom,
  objectFootprint,
  roomBounds,
} from '@/lib/configurator/workspace'
import { wallOpenings } from '@/lib/configurator/roomEnvironment'
import { workspaceSchema } from '@/lib/configurator/workspaceSchema'
import { cutParts, dxfDocument, outputUnits } from '@/lib/configurator/workspaceOutputs'
import { workspaceDetails } from '@/lib/configurator/workspaceDetails'
import { applyReferenceKitchen } from '@/lib/configurator/kitchenReference'

function bathroom() {
  const c = defaultConfig('banyo')
  Object.assign(ensureRoom(c), { width: 200, depth: 150, height: 270 })
  return c
}
function item(c: Config, kind: Parameters<typeof addRoomObject>[1]) {
  const id = addRoomObject(c, kind),
    object = c.studio?.objects.find((o) => o.id === id)
  if (!object) throw new Error('Fixture was not created')
  return object
}

describe('Measured room placement plan', () => {
  it('accepts a real 200 × 150 cm bathroom without rewriting older links', () => {
    const c = bathroom()
    expect(configSchema.safeParse(c).success).toBe(true)
    expect(decode(`#c=${encode(c)}`)).toEqual(c)
    const old = defaultConfig('mutfak'),
      before = encode(old)
    planCabinets(old)
    expect(old.studio).toBeUndefined()
    expect(encode(old)).toBe(before)
  })
  it('projects every lower kitchen unit and the blind corner using the actual 3B coordinates', () => {
    const c = defaultConfig('mutfak')
    applyReferenceKitchen(c)
    const units = planCabinets(c)
    expect(units.filter((u) => u.kind === 'corner')).toHaveLength(1)
    expect(units.some((u) => u.upper)).toBe(false)
    expect(units.find((u) => u.kind === 'hob')?.id).toBe('cabinet:lower:2')
    const turn = units.find((u) => u.id === 'cabinet:returnLower:0')
    expect(turn).toMatchObject({ x: 150, z: 60, rotation: -90 })
  })
  it('snaps mounted fixtures to each wall with the correct inward rotation', () => {
    const c = bathroom(),
      object = item(c, 'window'),
      b = roomBounds(c)
    for (const [point, rotation] of [
      [{ x: b.centerX, z: b.back }, 0],
      [{ x: b.centerX, z: b.front }, 180],
      [{ x: b.left, z: b.centerZ }, 90],
      [{ x: b.right, z: b.centerZ }, 270],
    ] as const) {
      const next = planObjectPosition(c, object, point, false)
      expect(next.rotation).toBe(rotation)
      Object.assign(object, next)
      const size = objectFootprint(object)
      expect(object.x - size.width / 2).toBeGreaterThanOrEqual(b.left - 0.001)
      expect(object.x + size.width / 2).toBeLessThanOrEqual(b.right + 0.001)
      expect(object.z - size.depth / 2).toBeGreaterThanOrEqual(b.back - 0.001)
      expect(object.z + size.depth / 2).toBeLessThanOrEqual(b.front + 0.001)
    }
    expect(wallOpenings(c, 'right')).toHaveLength(1)
  })
  it('snaps a shower to a corner and allows explicit free placement', () => {
    const c = bathroom(),
      shower = item(c, 'shower')
    expect(planObjectPosition(c, shower, { x: 95, z: 110 }, true)).toEqual({
      x: 55,
      z: 79,
      rotation: 0,
    })
    expect(planObjectPosition(c, shower, { x: 10, z: 55 }, false)).toEqual({
      x: 10,
      z: 55,
      rotation: 0,
    })
    expect(planObjectPosition(c, shower, { x: 50, z: 79 }, false).x).toBe(50)
  })
  it('hides a fixture everywhere while retaining its position and configuration', () => {
    const c = bathroom(),
      window = item(c, 'window'),
      before = structuredClone(window)
    window.visible = false
    expect(wallOpenings(c, 'left')).toEqual([])
    expect(wallOpenings(c, 'right')).toEqual([])
    expect(outputUnits(c).some((unit) => unit.id === window.id)).toBe(false)
    expect(workspaceDetails(c).some((row) => row[1].includes('Pencere'))).toBe(false)
    window.visible = true
    expect(outputUnits(c).some((unit) => unit.id === window.id)).toBe(true)
    expect(window).toMatchObject(before)
  })
  it('keeps room fixtures out of furniture panel calculations', () => {
    const c = bathroom(),
      baseline = cutParts(c)
    for (const kind of ['shower', 'bath', 'towelRadiator', 'vent'] as const) item(c, kind)
    expect(cutParts(c)).toEqual(baseline)
  })
  it('counts rotated footprints when validating a narrow room', () => {
    const c = bathroom(),
      object = item(c, 'base'),
      room = ensureRoom(c)
    room.depth = 400
    Object.assign(object, { w: 300, d: 20, rotation: 90 })
    expect(workspaceSchema.safeParse(room).success).toBe(true)
    object.rotation = 0
    expect(workspaceSchema.safeParse(room).success).toBe(false)
  })
  it('creates orthogonal, snapped walls and includes their real outline in DXF and details', () => {
    const c = bathroom()
    expect(orthogonalWall(c, { x: 32, z: 47 }, { x: 174, z: 126 })).toEqual({
      ax: 30,
      az: 45,
      bx: 175,
      bz: 45,
    })
    addPlanWall(c, { x: 110, z: 65 }, { x: 110, z: 140 })
    expect(configSchema.safeParse(c).success).toBe(true)
    expect(dxfDocument(c)).toContain('BOLME')
    expect(workspaceDetails(c).find((row) => row[0] === 'Bölme duvarları')?.[1]).toContain(
      '75 × 270 × 10',
    )
    expect(decode(`#c=${encode(c)}`)).toEqual(c)
    expect(() => addPlanWall(c, { x: 0, z: 0 }, { x: 1, z: 1 })).toThrow()
    expect(() => orthogonalWall(c, { x: NaN, z: 0 }, { x: 10, z: 10 })).toThrow()
  })
  it('rejects diagonal, oversized and duplicate wall input at the strict schema boundary', () => {
    const c = bathroom()
    addPlanWall(c, { x: 10, z: 10 }, { x: 100, z: 10 })
    const room = ensureRoom(c),
      wall = room.partitions?.[0]
    if (!wall) throw new Error('Missing wall')
    wall.bz = 50
    expect(configSchema.safeParse(c).success).toBe(false)
    wall.bz = 10
    wall.bx = 250
    expect(configSchema.safeParse(c).success).toBe(false)
    wall.bx = 100
    room.partitions?.push(structuredClone(wall))
    expect(configSchema.safeParse(c).success).toBe(false)
  })
  it('bounds wall counts and keeps partitions attached when resizing the room', () => {
    const c = bathroom(),
      window = item(c, 'window'),
      b = roomBounds(c)
    Object.assign(window, planObjectPosition(c, window, { x: b.right, z: b.centerZ }, true))
    addPlanWall(c, { x: 100, z: 60 }, { x: 100, z: 140 })
    resizePlanRoom(c, 'width', 400)
    expect(c.studio?.partitions?.[0].ax).toBe(200)
    expect(window.x + window.d / 2).toBe(roomBounds(c).right)
    expect(configSchema.safeParse(c).success).toBe(true)
    for (let i = 1; i < 16; i++) addPlanWall(c, { x: i * 10, z: 10 }, { x: i * 10, z: 30 })
    expect(() => addPlanWall(c, { x: 10, z: 10 }, { x: 10, z: 30 })).toThrow('16')
  })
  it('reports wall collisions without removing the colliding layout', () => {
    const c = bathroom()
    addPlanWall(c, { x: 0, z: 20 }, { x: 200, z: 20 })
    expect(planWarnings(c).some((text) => text.includes('bölme duvarı'))).toBe(true)
    expect(c.studio?.partitions).toHaveLength(1)
    expect(planCabinets(c).length).toBeGreaterThan(0)
  })
})
