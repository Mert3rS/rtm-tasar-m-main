import { round, type Config } from './config'
import {
  ensureRoom,
  objectFootprint,
  roomBounds,
  roomChecks,
  roomFor,
  roomItemId,
  snapPosition,
} from './workspace'
import type { RoomPartition, WorkspaceObject } from './workspaceSchema'
import { outputUnits } from './workspaceOutputs'
import { kitchenGeometry } from './kitchen'

export type PlanPoint = { x: number; z: number }
export const wallMountedKinds = ['door', 'window', 'vent', 'towelRadiator']

/** World centimetres, with the same Y rotation as the 3B scene. */
export function planObjectPosition(
  c: Config,
  object: WorkspaceObject,
  point: PlanPoint,
  attach: boolean,
) {
  const b = roomBounds(c)
  const room = roomFor(c)
  const mounted = wallMountedKinds.includes(object.kind)
  if (object.kind === 'shower' && attach) {
    const footprint = objectFootprint(object)
    return {
      ...snapPosition(
        c,
        object,
        point.x < b.centerX ? b.left + footprint.width / 2 : b.right - footprint.width / 2,
        point.z < b.centerZ ? b.back + footprint.depth / 2 : b.front - footprint.depth / 2,
      ),
      rotation: object.rotation,
    }
  }
  if (mounted || (attach && !['island', 'table', 'column', 'beam'].includes(object.kind))) {
    const candidates = [
      { rotation: 0, x: point.x, z: b.back + object.d / 2 },
      { rotation: 180, x: point.x, z: b.front - object.d / 2 },
      { rotation: 90, x: b.left + object.d / 2, z: point.z },
      { rotation: 270, x: b.right - object.d / 2, z: point.z },
    ]
      .filter((candidate) => {
        const size = objectFootprint({ ...object, rotation: candidate.rotation })
        return size.width <= room.width && size.depth <= room.depth
      })
      .map((candidate) => ({
        ...snapPosition(c, { ...object, rotation: candidate.rotation }, candidate.x, candidate.z),
        rotation: candidate.rotation,
      }))
    if (!candidates.length) throw new Error('Öğe bu duvarlara sığmıyor. Önce ölçüsünü küçültün.')
    return candidates.reduce((best, next) =>
      Math.hypot(next.x - point.x, next.z - point.z) <
      Math.hypot(best.x - point.x, best.z - point.z)
        ? next
        : best,
    )
  }
  const footprint = objectFootprint(object)
  if (footprint.width > room.width || footprint.depth > room.depth)
    throw new Error('Öğe bu odaya sığmıyor.')
  const snap = (value: number, min: number, max: number) =>
    Math.max(min, Math.min(max, Math.round(value / room.grid) * room.grid))
  return {
    x: snap(point.x, b.left + footprint.width / 2, b.right - footprint.width / 2),
    z: snap(point.z, b.back + footprint.depth / 2, b.front - footprint.depth / 2),
    rotation: object.rotation,
  }
}

/** Room-local centimetres: partitions keep their relationship to the enclosing walls. */
export function snapPlanPoint(c: Config, point: PlanPoint): PlanPoint {
  if (!Number.isFinite(point.x) || !Number.isFinite(point.z))
    throw new Error('Geçerli bir plan noktası seçin.')
  const room = roomFor(c)
  return {
    x: Math.max(0, Math.min(room.width, Math.round(point.x / room.grid) * room.grid)),
    z: Math.max(0, Math.min(room.depth, Math.round(point.z / room.grid) * room.grid)),
  }
}
export function orthogonalWall(c: Config, a: PlanPoint, b: PlanPoint) {
  const start = snapPlanPoint(c, a),
    end = snapPlanPoint(c, b)
  if (Math.abs(end.x - start.x) >= Math.abs(end.z - start.z)) end.z = start.z
  else end.x = start.x
  return { ax: start.x, az: start.z, bx: end.x, bz: end.z }
}
export function addPlanWall(c: Config, a: PlanPoint, b: PlanPoint) {
  const room = ensureRoom(c),
    wall = orthogonalWall(c, a, b)
  if ((room.partitions?.length ?? 0) >= 16) throw new Error('En fazla 16 bölme duvarı eklenebilir.')
  if (Math.hypot(wall.bx - wall.ax, wall.bz - wall.az) < 10)
    throw new Error('Duvar en az 10 cm uzunluğunda olmalı.')
  const item: RoomPartition = { id: roomItemId(), ...wall, thickness: 10, height: room.height }
  ;(room.partitions ??= []).push(item)
  return item.id
}
export function resizePlanRoom(c: Config, axis: 'width' | 'depth', value: number) {
  const room = ensureRoom(c),
    before = roomBounds(c),
    previous = room[axis]
  if (!Number.isFinite(value) || value < 100 || value > 900)
    throw new Error('Oda ölçüsü 100–900 cm arasında olmalı.')
  if (axis === 'width' && value < c.d.w)
    throw new Error('Oda genişliği ana dolap genişliğinden küçük olamaz.')
  room[axis] = value
  const after = roomBounds(c)
  for (const wall of room.partitions ?? []) {
    if (axis === 'width') {
      wall.ax = round((wall.ax * value) / previous)
      wall.bx = round((wall.bx * value) / previous)
    } else {
      wall.az = round((wall.az * value) / previous)
      wall.bz = round((wall.bz * value) / previous)
    }
  }
  for (const object of room.objects) {
    const size = objectFootprint(object)
    if (size.width > room.width || size.depth > room.depth)
      throw new Error('Öğe bu odaya sığmıyor. Önce öğenin ölçüsünü düzenleyin.')
    Object.assign(
      object,
      planObjectPosition(
        c,
        object,
        {
          x:
            axis === 'width'
              ? after.left + ((object.x - before.left) * value) / previous
              : object.x,
          z:
            axis === 'depth'
              ? after.back + ((object.z - before.back) * value) / previous
              : object.z,
        },
        false,
      ),
    )
  }
}
export function planCabinets(c: Config) {
  const units = outputUnits(c).filter((unit) => unit.id?.startsWith('cabinet:') && !unit.upper)
  if (c.k) {
    const hob = kitchenGeometry(c).hob
    const unit = hob
      ? units.find((unit) => unit.id === `cabinet:${hob.row}:${hob.section}`)
      : undefined
    if (unit) unit.kind = 'hob'
  }
  if (c.k && c.k.layout !== 'straight')
    units.push({
      id: 'cabinet:corner',
      name: 'Kör köşe',
      kind: 'corner',
      x: ((c.k.layout === 'left' ? -1 : 1) * (c.d.w - c.d.d)) / 2,
      z: 0,
      y: 0,
      width: c.d.d,
      depth: c.d.d,
      height: c.d.h,
      rotation: 0,
    })
  return units
}

export function planWarnings(c: Config) {
  const warnings = roomChecks(c),
    bounds = roomBounds(c)
  for (const [index, wall] of (c.studio?.partitions ?? []).entries()) {
    const wallX = bounds.left + (wall.ax + wall.bx) / 2,
      wallZ = bounds.back + (wall.az + wall.bz) / 2,
      wallW = Math.abs(wall.bx - wall.ax) || wall.thickness,
      wallD = Math.abs(wall.bz - wall.az) || wall.thickness
    for (const unit of outputUnits(c)) {
      if (unit.y >= wall.height || unit.upper) continue
      const size = objectFootprint({ w: unit.width, d: unit.depth, rotation: unit.rotation })
      if (
        Math.abs(unit.x - wallX) < (wallW + size.width) / 2 - 1 &&
        Math.abs(unit.z - wallZ) < (wallD + size.depth) / 2 - 1
      )
        warnings.push(`${index + 1}. bölme duvarı ile ${unit.name} çakışıyor.`)
    }
  }
  return [...new Set(warnings)]
}
