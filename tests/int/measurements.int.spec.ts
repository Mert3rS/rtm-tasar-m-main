import { describe, expect, it } from 'vitest'
import { Matrix4, Vector3 } from 'three'
import { defaultConfig, encode, decode } from '@/lib/configurator/config'
import { cabinetDimensions, kitchenWorldPoint, workTriangle } from '@/lib/configurator/measurements'
import { kitchenGeometry } from '@/lib/configurator/kitchen'
import {
  addRoomObject,
  ensureRoom,
  nudgeRoomObject,
  objectFootprint,
  roomBounds,
  rotateRoomObject,
} from '@/lib/configurator/workspace'

describe('Scene measurements and placement', () => {
  it.each(['left', 'right'] as const)(
    'matches the rendered %s return transform, including depth offsets',
    (layout) => {
      const c = defaultConfig('mutfak')
      if (!c.k) throw new Error('Missing kitchen')
      c.k.layout = layout
      const side = layout === 'left' ? -1 : 1
      const rotation = new Matrix4().makeRotationY(layout === 'left' ? Math.PI / 2 : -Math.PI / 2)
      for (const [x, y, z] of [
        [-50, 4, 50],
        [80, 240, -10],
        [0, 110, 0],
      ]) {
        const actual = new Vector3(x / 100, y / 100, z / 100)
          .applyMatrix4(rotation)
          .add(new Vector3((side * (c.d.w - c.d.d)) / 200, 0, c.k.length / 200))
        const measured = kitchenWorldPoint(c, 'returnLower', x, y, z)
        measured.forEach((n, index) => expect(n).toBeCloseTo(actual.toArray()[index], 8))
      }
    },
  )
  it.each(['straight', 'left', 'right'] as const)(
    'measures real clipped modules and totals in a %s kitchen',
    (layout) => {
      const c = defaultConfig('mutfak')
      if (!c.k) throw new Error('Missing kitchen')
      c.k.layout = layout
      const g = kitchenGeometry(c),
        spans = cabinetDimensions(c)
      for (const unit of [
        ...g.modules,
        ...g.upperModules,
        ...g.returnModules,
        ...g.returnUpperModules,
      ]) {
        const span = spans.find((s) => s.id === `${unit.row}-${unit.section}`)
        if (!span) throw new Error('Missing module dimension')
        expect(new Vector3(...span.a).distanceTo(new Vector3(...span.b)) * 100).toBeCloseTo(
          unit.width,
          8,
        )
      }
      expect(spans.find((s) => s.id === 'main-total')?.label).toBe('360 cm')
      expect(spans.some((s) => s.id === 'return-total')).toBe(layout !== 'straight')
    },
  )
  it('does not invent a refrigerator or a complete triangle, and follows a real moved refrigerator', () => {
    const c = defaultConfig('mutfak')
    expect(workTriangle(c).complete).toBe(false)
    expect(workTriangle(c).edges).toHaveLength(1)
    const id = addRoomObject(c, 'fridge')
    expect(workTriangle(c).complete).toBe(true)
    const before = workTriangle(c).edges.find((e) => e.id === 'sink-fridge')?.distance
    expect(nudgeRoomObject(c, id, 50, 0)).toBe(true)
    const after = workTriangle(c)
    expect(after.edges.find((e) => e.id === 'sink-fridge')?.distance).not.toBe(before)
    const roundTrip = decode(encode(c))
    expect(workTriangle(roundTrip)).toEqual(after)
  })
  it('keeps rotated objects inside the room and rejects non-finite nudges', () => {
    const c = defaultConfig('mutfak'),
      id = addRoomObject(c, 'table')
    const object = ensureRoom(c).objects[0]
    object.rotation = 45
    const footprint = objectFootprint(object)
    expect(footprint.width).toBeCloseTo((object.w + object.d) / Math.sqrt(2), 5)
    nudgeRoomObject(c, id, 10000, -10000)
    const bounds = roomBounds(c)
    expect(object.x + footprint.width / 2).toBeLessThanOrEqual(bounds.right)
    expect(object.z - footprint.depth / 2).toBeGreaterThanOrEqual(bounds.back)
    expect(nudgeRoomObject(c, id, Infinity, 0)).toBe(false)
    expect(nudgeRoomObject(c, 'missing', 5, 0)).toBe(false)
    rotateRoomObject(c, id)
    const next = objectFootprint(object)
    expect(object.x + next.width / 2).toBeLessThanOrEqual(bounds.right)
    expect(object.z - next.depth / 2).toBeGreaterThanOrEqual(bounds.back)
  })
})
