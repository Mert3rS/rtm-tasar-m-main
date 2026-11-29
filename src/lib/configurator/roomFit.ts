import type { Config } from './config'
import {
  ensureRoom,
  findFreeRoomPosition,
  objectFootprint,
  roomBounds,
  roomFor,
  roomObjectBlocked,
  snapPosition,
} from './workspace'
import { outputUnits } from './workspaceOutputs'
import { catalogProduct } from './catalog'
import { MAX_ROOM_HEIGHT, MAX_ROOM_SIZE, type WorkspaceObject } from './workspaceSchema'

const ceil = (value: number) => Math.ceil((value - 0.00001) * 10) / 10

/** Nominal carcass bounds plus the worktop used by the parametric renderer, in cm. */
export function objectEnvelope(object: WorkspaceObject, config?: Config) {
  const worktop =
    !catalogProduct(object.product)?.models?.length && ['base', 'island'].includes(object.kind)
  const curtain =
    object.kind === 'window' &&
    config?.studio?.environment?.curtain &&
    config.studio.environment.curtain !== 'none'
  return {
    ...objectFootprint({
      ...object,
      w: object.w + (worktop ? 3 : curtain ? 14 : 0),
      d: object.d + (worktop ? 7 : 0),
    }),
    top: object.y + object.h + (worktop ? 4 : curtain ? 9 : 0),
  }
}

/**
 * Runs on the editable clone, before strict validation. Never shrinks the room, drops an
 * item or changes its dimensions. Imported v2 links remain untouched until an edit.
 * The caller commits room growth and the triggering edit as one undoable transaction.
 */
export function fitRoomToDesign(c: Config, previous?: Config) {
  const room = ensureRoom(c)
  const initial = { width: room.width, depth: room.depth, height: room.height }
  const before = roomBounds(previous ?? c)
  const priorRoom = roomFor(previous ?? c)
  const main = outputUnits(c).filter((unit) => unit.id?.startsWith('cabinet:'))
  const worktop = !['yok', 'karar'].includes(c.o.tezgah) ? 4 : 0
  const floating = c.o.baza === 'asma' ? 25 : 0
  let minX = -c.d.w / 2,
    maxX = c.d.w / 2,
    maxZ = c.d.d / 2
  let top = c.d.h + floating + worktop
  for (const unit of main) {
    const size = objectFootprint({ w: unit.width, d: unit.depth, rotation: unit.rotation })
    minX = Math.min(minX, unit.x - size.width / 2)
    maxX = Math.max(maxX, unit.x + size.width / 2)
    maxZ = Math.max(maxZ, unit.z + size.depth / 2 + (unit.upper ? 0 : worktop))
    top = Math.max(top, unit.y + unit.height)
  }
  const requiredWidth =
    c.k?.layout === 'left'
      ? maxX + c.d.w / 2
      : c.k?.layout === 'right'
        ? c.d.w / 2 - minX
        : 2 * Math.max(-minX, maxX)
  room.width = Math.max(room.width, ceil(requiredWidth))
  room.depth = Math.max(room.depth, ceil(maxZ + c.d.d / 2))
  room.height = Math.max(room.height, ceil(top))

  // Only carry anchors for objects whose coordinates were not explicitly edited by
  // the recipe (layout/preset changes already reconcile their own coordinates).
  const anchors = room.objects.map((object) => {
    const old = previous?.studio?.objects.find((item) => item.id === object.id)
    if (!old || old.x !== object.x || old.z !== object.z) return undefined
    const size = objectFootprint(old)
    const near = (a: number, b: number) => Math.abs(a - b) < 1
    return {
      left: near(old.x - size.width / 2, before.left),
      right: near(old.x + size.width / 2, before.right),
      back: near(old.z - size.depth / 2, before.back),
      front: near(old.z + size.depth / 2, before.front),
      side:
        previous &&
        (c.d.w !== previous.d.w || object.w !== old.w || object.rotation !== old.rotation) &&
        old.z - size.depth / 2 < previous.d.d / 2
          ? Math.abs(old.x + size.width / 2 + previous.d.w / 2) < 10
            ? -1
            : Math.abs(old.x - size.width / 2 - previous.d.w / 2) < 10
              ? 1
              : 0
          : 0,
      gap: previous ? Math.max(0, Math.abs(old.x) - size.width / 2 - previous.d.w / 2) : 0,
    }
  })

  for (const [index, object] of room.objects.entries()) {
    const size = objectEnvelope(object, c)
    const anchor = anchors[index]
    if (anchor?.side) object.x = anchor.side * (c.d.w / 2 + size.width / 2 + anchor.gap)
    room.width = Math.max(room.width, ceil(size.width))
    room.depth = Math.max(room.depth, ceil(size.depth))
    room.height = Math.max(room.height, ceil(size.top))
    if (
      object.kind === 'window' &&
      room.environment?.curtain &&
      room.environment.curtain !== 'none'
    ) {
      // Curtain hardware projects into the room; its wall-side face stays mounted.
      if (Math.round(object.rotation / 90) % 2) room.width = Math.max(room.width, object.d + 20)
      else room.depth = Math.max(room.depth, object.d + 20)
    }
    // Keep free-standing objects at their chosen position whenever the expandable
    // walls permit it. Wall-attached items follow their original wall instead.
    if (anchor?.side || (!anchor?.left && !anchor?.right)) {
      const width =
        c.k?.layout === 'left'
          ? object.x + size.width / 2 + c.d.w / 2
          : c.k?.layout === 'right'
            ? c.d.w / 2 - object.x + size.width / 2
            : 2 * (Math.abs(object.x) + size.width / 2)
      room.width = Math.max(room.width, Math.min(MAX_ROOM_SIZE, ceil(width)))
    }
    if (!anchor?.front)
      room.depth = Math.max(
        room.depth,
        Math.min(MAX_ROOM_SIZE, ceil(object.z + size.depth / 2 + c.d.d / 2)),
      )
  }
  for (const wall of room.partitions ?? []) {
    room.width = Math.max(room.width, wall.ax, wall.bx)
    room.depth = Math.max(room.depth, wall.az, wall.bz)
    room.height = Math.max(room.height, wall.height)
  }
  if (room.width > MAX_ROOM_SIZE || room.depth > MAX_ROOM_SIZE || room.height > MAX_ROOM_HEIGHT)
    throw new Error(
      `Bu yerleşim en fazla ${MAX_ROOM_SIZE} × ${MAX_ROOM_SIZE} cm ve ${MAX_ROOM_HEIGHT} cm yüksekliğindeki mekâna sığmıyor. Ölçüyü veya konumu azaltın.`,
    )
  if (
    previous &&
    (['width', 'depth', 'height'] as const).some(
      (axis) => initial[axis] < priorRoom[axis] && room[axis] > initial[axis],
    )
  )
    throw new Error(
      'Oda bu ölçüye küçültülemiyor. Önce sığmayan eşyayı veya bölme duvarını düzenleyin.',
    )

  const bounds = roomBounds(c)
  for (const [index, object] of room.objects.entries()) {
    const size = objectEnvelope(object, c),
      anchor = anchors[index]
    if (anchor?.left && !anchor.side) object.x = bounds.left + size.width / 2
    else if (anchor?.right && !anchor.side) object.x = bounds.right - size.width / 2
    if (anchor?.back) object.z = bounds.back + size.depth / 2
    else if (anchor?.front) object.z = bounds.front - size.depth / 2
    object.x = Math.max(
      bounds.left + size.width / 2,
      Math.min(bounds.right - size.width / 2, object.x),
    )
    object.z = Math.max(
      bounds.back + size.depth / 2,
      Math.min(bounds.front - size.depth / 2, object.z),
    )
    object.x += 0
    object.z += 0
  }
  // Partitions stored in room-local coordinates keep their world position when the
  // left wall moves; walls ending at an outer wall remain connected to that wall.
  if (previous && room.partitions && bounds.left !== before.left) {
    for (const wall of room.partitions) {
      const old = previous.studio?.partitions?.find((item) => item.id === wall.id)
      if (!old || old.ax !== wall.ax || old.bx !== wall.bx) continue
      const shift = before.left - bounds.left
      const move = (x: number) =>
        x === 0
          ? 0
          : x === priorRoom.width
            ? room.width
            : Math.max(0, Math.min(room.width, x + shift))
      wall.ax = move(wall.ax)
      wall.bx = move(wall.bx)
    }
  }
  // An edit must not turn a previously clear furniture placement into an overlap.
  // Existing deliberate overlaps and structural fixtures keep their chosen position.
  if (previous) {
    const mainChanged =
      JSON.stringify(outputUnits(previous).filter((u) => u.id?.startsWith('cabinet:'))) !==
      JSON.stringify(main)
    for (const object of room.objects) {
      if (
        ![
          'base',
          'wallCabinet',
          'tall',
          'island',
          'fridge',
          'table',
          'cabinetProduct',
          'toilet',
          'shower',
          'bath',
        ].includes(object.kind) ||
        object.visible === false
      )
        continue
      const old = previous.studio?.objects.find((item) => item.id === object.id)
      if (!old) continue
      const resized = (['w', 'h', 'd', 'y', 'rotation'] as const).some(
        (key) => object[key] !== old[key],
      )
      if (
        (!resized && !mainChanged) ||
        roomObjectBlocked(previous, old) ||
        !roomObjectBlocked(c, object)
      )
        continue
      const beforeRelocation = structuredClone(c)
      Object.assign(object, findFreeRoomPosition(c, object))
      fitRoomToDesign(c, beforeRelocation)
    }
  }
  return room.width > initial.width || room.depth > initial.depth || room.height > initial.height
}

/** Grow before clamping: a resize must not lose the user's original centre. */
export function resizeRoomObject(
  c: Config,
  id: string,
  patch: Partial<Pick<WorkspaceObject, 'w' | 'h' | 'd' | 'y' | 'rotation'>>,
) {
  const previous = structuredClone(c)
  const object = ensureRoom(c).objects.find((item) => item.id === id)
  if (!object) return
  Object.assign(object, patch)
  fitRoomToDesign(c, previous)
  if (
    patch.rotation !== undefined &&
    object.rotation % 90 === 0 &&
    ['door', 'window', 'vent', 'towelRadiator'].includes(object.kind)
  ) {
    const b = roomBounds(c)
    const point =
      object.rotation === 0
        ? { x: object.x, z: b.back + object.d / 2 }
        : object.rotation === 180
          ? { x: object.x, z: b.front - object.d / 2 }
          : object.rotation === 90
            ? { x: b.left + object.d / 2, z: object.z }
            : { x: b.right - object.d / 2, z: object.z }
    Object.assign(object, snapPosition(c, object, point.x, point.z))
    fitRoomToDesign(c, previous)
  }
}
