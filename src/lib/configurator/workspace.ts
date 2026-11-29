import type { Config } from './config'
import { ensureKitchenModules, kitchenRow } from './kitchen'
import type { KitchenRowKey } from './kitchenSchema'
import { objectNames, type Workspace, type WorkspaceObject } from './workspaceSchema'
import { fitRoomToDesign, objectEnvelope, resizeRoomObject } from './roomFit'
import { outputUnits } from './workspaceOutputs'

/** Browser-local geometry IDs; getRandomValues also supports local-network HTTP. */
export function roomItemId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 15) | 64
  bytes[8] = (bytes[8] & 63) | 128
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

export function roomFor(c: Config): Workspace {
  return (
    c.studio ?? {
      width: Math.max(420, c.d.w + 120),
      depth: Math.max(360, (c.k?.length ?? 200) + 100),
      height: Math.max(280, c.d.h + 30),
      grid: 5,
      objects: [],
    }
  )
}
export function ensureRoom(c: Config) {
  return (c.studio ??= structuredClone(roomFor(c)))
}
export function objectFootprint(object: Pick<WorkspaceObject, 'w' | 'd' | 'rotation'>) {
  const angle = (object.rotation * Math.PI) / 180
  const cos = Math.abs(Math.cos(angle)),
    sin = Math.abs(Math.sin(angle))
  return {
    width: Math.round((cos * object.w + sin * object.d) * 1e6) / 1e6,
    depth: Math.round((sin * object.w + cos * object.d) * 1e6) / 1e6,
  }
}
/** Centimetres in the same world coordinates as the actual cabinetry. */
export function roomBounds(c: Config) {
  const room = roomFor(c)
  const left =
    c.k?.layout === 'left'
      ? -c.d.w / 2
      : c.k?.layout === 'right'
        ? c.d.w / 2 - room.width
        : -room.width / 2
  const back = -c.d.d / 2
  return {
    left,
    right: left + room.width,
    back,
    front: back + room.depth,
    centerX: left + room.width / 2,
    centerZ: back + room.depth / 2,
  }
}
export function snapPosition(c: Config, object: WorkspaceObject, x: number, z: number) {
  const room = roomFor(c),
    bounds = roomBounds(c),
    footprint = objectFootprint(object)
  const halfW = footprint.width / 2,
    halfD = footprint.depth / 2
  const snap = (value: number) => Math.round(value / room.grid) * room.grid
  function clampToWalls(value: number, min: number, max: number) {
    if (min > max + 0.001) throw new Error('Öğe odaya sığmıyor. Ölçüyü yeniden uygulayın.')
    const snapped = Math.max(min, Math.min(max, snap(value)))
    if (Math.abs(snapped - min) <= room.grid) return min
    if (Math.abs(snapped - max) <= room.grid) return max
    return snapped
  }
  return {
    x: clampToWalls(x, bounds.left + halfW, bounds.right - halfW),
    z: clampToWalls(z, bounds.back + halfD, bounds.front - halfD),
  }
}
export function nudgeRoomObject(c: Config, id: string, dx: number, dz: number) {
  const object = c.studio?.objects.find((o) => o.id === id)
  if (!object || !Number.isFinite(dx) || !Number.isFinite(dz)) return false
  const next = snapPosition(c, object, object.x + dx, object.z + dz)
  if (next.x === object.x && next.z === object.z) return false
  Object.assign(object, next)
  return true
}
export function rotateRoomObject(c: Config, id: string) {
  const object = c.studio?.objects.find((o) => o.id === id)
  if (!object) return
  resizeRoomObject(c, id, { rotation: (object.rotation + 90) % 360 })
}
function overlapsCabinet(c: Config, o: WorkspaceObject, x: number, z: number) {
  if (['water', 'drain', 'gas', 'outlet', 'window', 'beam', 'niche'].includes(o.kind)) return false
  const { width: w, depth: d } = objectEnvelope(o)
  const units = outputUnits(c).filter((unit) => unit.id?.startsWith('cabinet:'))
  if (c.k && c.k.layout !== 'straight')
    units.push({
      name: 'Köşe',
      x: ((c.k.layout === 'left' ? -1 : 1) * (c.d.w - c.d.d)) / 2,
      z: 0,
      y: 0,
      width: c.d.d,
      depth: c.d.d,
      height: c.d.h,
      rotation: 0,
    })
  return units.some((unit) => {
    const size = objectFootprint({ w: unit.width, d: unit.depth, rotation: unit.rotation })
    return (
      Math.abs(x - unit.x) < (size.width + w) / 2 - 1 &&
      Math.abs(z - unit.z) < (size.depth + d) / 2 - 1 &&
      o.y < unit.y + unit.height &&
      unit.y < o.y + o.h
    )
  })
}
/** Closed-object collision, including actual upper/side cabinets and room partitions. */
export function roomObjectBlocked(
  c: Config,
  object: WorkspaceObject,
  point: Pick<WorkspaceObject, 'x' | 'z'> = object,
) {
  if (overlapsCabinet(c, object, point.x, point.z)) return true
  const size = objectEnvelope(object),
    bounds = roomBounds(c)
  return (
    ensureRoom(c).objects.some((other) => {
      if (other.id === object.id || other.visible === false) return false
      const occupied = objectEnvelope(other)
      return (
        Math.abs(other.x - point.x) < (occupied.width + size.width) / 2 + 2 &&
        Math.abs(other.z - point.z) < (occupied.depth + size.depth) / 2 + 2 &&
        other.y < size.top &&
        object.y < occupied.top
      )
    }) ||
    (c.studio?.partitions ?? []).some(
      (wall) =>
        object.y < wall.height &&
        Math.abs(point.x - (bounds.left + (wall.ax + wall.bx) / 2)) <
          (Math.abs(wall.bx - wall.ax) + wall.thickness + size.width) / 2 + 2 &&
        Math.abs(point.z - (bounds.back + (wall.az + wall.bz) / 2)) <
          (Math.abs(wall.bz - wall.az) + wall.thickness + size.depth) / 2 + 2,
    )
  )
}

/** Find the nearest valid placement, expanding the room only when necessary. */
export function findFreeRoomPosition(c: Config, object: WorkspaceObject) {
  const room = ensureRoom(c),
    size = objectEnvelope(object)
  for (let attempt = 0; attempt < 32; attempt++) {
    const bounds = roomBounds(c)
    let free: { x: number; z: number } | undefined,
      distance = Infinity
    const stepX = Math.max(room.grid, Math.min(20, size.width / 2))
    const stepZ = Math.max(room.grid, Math.min(20, size.depth / 2))
    for (
      let z = bounds.back + size.depth / 2;
      z <= bounds.front - size.depth / 2 + 0.001;
      z += stepZ
    ) {
      for (
        let x = bounds.left + size.width / 2;
        x <= bounds.right - size.width / 2 + 0.001;
        x += stepX
      ) {
        const candidate = { x, z }
        const nextDistance = Math.hypot(x - object.x, z - object.z)
        if (nextDistance >= distance || roomObjectBlocked(c, object, candidate)) continue
        free = candidate
        distance = nextDistance
      }
    }
    if (free) return free
    if (room.depth < 900) room.depth = Math.min(900, room.depth + size.depth + 20)
    else if (room.width < 900) room.width = Math.min(900, room.width + size.width + 20)
    else break
  }
  throw new Error(
    'Bu eşya için boş yer bulunamadı. Mekândaki eşyaları yeniden düzenleyin veya bir öğeyi kaldırın.',
  )
}
function findFreeWallPosition(c: Config, object: WorkspaceObject) {
  const room = ensureRoom(c)
  for (let attempt = 0; attempt < 20; attempt++) {
    const b = roomBounds(c)
    let free: { x: number; z: number; rotation: number } | undefined,
      distance = Infinity
    for (const rotation of [0, 90, 180, 270]) {
      const candidateObject = { ...object, rotation },
        size = objectEnvelope(candidateObject)
      if (size.width > room.width || size.depth > room.depth) continue
      const vertical = rotation === 90 || rotation === 270
      const start = vertical ? b.back + size.depth / 2 : b.left + size.width / 2
      const end = vertical ? b.front - size.depth / 2 : b.right - size.width / 2
      for (let offset = start; offset <= end + 0.001; offset += Math.max(room.grid, 10)) {
        const point = {
          x: vertical
            ? rotation === 90
              ? b.left + size.width / 2
              : b.right - size.width / 2
            : offset,
          z: vertical
            ? offset
            : rotation === 0
              ? b.back + size.depth / 2
              : b.front - size.depth / 2,
        }
        const nextDistance = Math.hypot(point.x - object.x, point.z - object.z)
        if (nextDistance < distance && !roomObjectBlocked(c, candidateObject, point)) {
          free = { ...point, rotation }
          distance = nextDistance
        }
      }
    }
    if (free) return free
    if (room.depth < 900) room.depth = Math.min(900, room.depth + object.w + 10)
    else if (room.width < 900) room.width = Math.min(900, room.width + object.w + 10)
    else break
  }
  throw new Error(
    'Bu duvar öğesi için boş yer bulunamadı. Diğer açıklıkları ve eşyaları düzenleyin.',
  )
}
export function addRoomObject(
  c: Config,
  kind: WorkspaceObject['kind'],
  product?: { id: string; width?: number; height?: number; depth?: number },
  position?: { x: number; z: number },
) {
  const userPosition = position !== undefined
  const room = ensureRoom(c)
  if (room.objects.length >= 32) throw new Error('Bir mekânda en fazla 32 öğe kullanılabilir.')
  const defaults: Record<WorkspaceObject['kind'], [number, number, number, number]> = {
    base: [60, 87, 60, 0],
    wallCabinet: [60, 72, 35, 150],
    tall: [60, 220, 60, 0],
    island: [160, 90, 85, 0],
    fridge: [75, 190, 70, 0],
    table: [140, 75, 80, 0],
    column: [40, Math.min(350, room.height), 35, 0],
    beam: [180, 30, 35, Math.min(350, room.height - 30)],
    niche: [80, 100, 20, 100],
    window: [140, 110, 10, 100],
    door: [90, 210, 10, 0],
    water: [8, 8, 6, 50],
    drain: [8, 8, 6, 45],
    gas: [8, 8, 6, 60],
    outlet: [8, 8, 5, 110],
    cabinetProduct: [80, 80, 45, 0],
    toilet: [36, 40, 54, 0],
    shower: [90, 205, 90, 0],
    bath: [160, 58, 75, 0],
    towelRadiator: [50, 110, 8, 40],
    vent: [45, 35, 8, 200],
  }
  const [w, h, d, y] = defaults[kind]
  const object: WorkspaceObject = {
    id: roomItemId(),
    kind,
    w: product?.width ?? w,
    h: product?.height ?? h,
    d: product?.depth ?? d,
    y,
    rotation: 0,
    x: 0,
    z: 140,
    ...(product ? { product: product.id } : {}),
  }
  const mounted = !userPosition && ['window', 'door', 'vent', 'towelRadiator'].includes(kind)
  if (mounted) object.rotation = kind === 'window' && c.k?.layout !== 'right' ? 270 : 90
  // Fit before any snap/clamp can discard the intended size or produce inverted bounds.
  const sizing = structuredClone(c)
  ensureRoom(sizing).objects.push({ ...object, x: 0, z: -c.d.d / 2 + object.d / 2 })
  fitRoomToDesign(sizing)
  const fitted = ensureRoom(sizing)
  room.width = fitted.width
  room.depth = fitted.depth
  room.height = fitted.height
  const bounds = roomBounds(c)
  if (!position && ['window', 'door', 'vent', 'towelRadiator'].includes(kind)) {
    const rightWall = kind === 'window' && c.k?.layout !== 'right'
    object.rotation = rightWall ? 270 : 90
    position = {
      x: rightWall ? bounds.right - object.d / 2 : bounds.left + object.d / 2,
      z:
        kind === 'window'
          ? bounds.back + room.depth * 0.48
          : Math.max(
              bounds.back + room.depth * 0.78,
              c.k?.layout === 'left' ? c.k.length - c.d.d / 2 + object.w / 2 + 10 : bounds.back,
            ),
    }
  }
  if (mounted && position) {
    Object.assign(object, snapPosition(c, object, position.x, position.z))
    if (roomObjectBlocked(c, object)) {
      const free = findFreeWallPosition(c, object)
      object.rotation = free.rotation
      position = free
    }
  }
  const automatic = !position
  if (!position) position = findFreeRoomPosition(c, object)
  Object.assign(object, snapPosition(c, object, position?.x ?? 0, position?.z ?? 140))
  // Grid rounding must not reintroduce an overlap found by the free-space search.
  if ((automatic || mounted) && roomObjectBlocked(c, object)) Object.assign(object, position)
  room.objects.push(object)
  fitRoomToDesign(c)
  return object.id
}
function move(values: unknown[], from: number, to: number) {
  values.splice(to, 0, ...values.splice(from, 1))
}
export function moduleWidths(c: Config, row: KitchenRowKey | 'main') {
  if (c.k && row !== 'main') return kitchenRow(c, row).w
  if (row === 'upper') return c.bathroom?.upper.w ?? c.tvUnit?.upper.w ?? []
  return c.r.main.w
}
/** Move every parallel array together; module widths, interiors and device identities travel together. */
export function reorderModule(c: Config, row: KitchenRowKey | 'main', from: number, to: number) {
  if (c.k && row === 'main') row = 'lower'
  const widths = moduleWidths(c, row)
  if (![from, to].every((i) => Number.isInteger(i) && i >= 0 && i < widths.length) || from === to)
    return
  if (c.k && row !== 'main') {
    const modules = ensureKitchenModules(c)
    if (row === 'lower') {
      for (const values of Object.values(c.r.main)) move(values, from, to)
      move(modules.lower, from, to)
    } else for (const values of Object.values(modules[row])) move(values, from, to)
    if (modules.hob?.row === row) {
      const order = Array.from({ length: widths.length }, (_, i) => i)
      move(order, from, to)
      modules.hob.index = order.indexOf(modules.hob.index)
    }
    return
  }
  if (row === 'upper') {
    const upper = c.bathroom?.upper ?? c.tvUnit?.upper
    if (upper) for (const values of Object.values(upper)) move(values, from, to)
    return
  }
  for (const values of Object.values(c.r.main)) move(values, from, to)
  if (c.wardrobe)
    for (const values of [
      c.wardrobe.layouts,
      c.wardrobe.doors,
      c.wardrobe.glass,
      c.wardrobe.shelves,
      c.wardrobe.drawers,
    ])
      move(values, from, to)
  if (c.entryway)
    for (const values of [
      c.entryway.layouts,
      c.entryway.fronts,
      c.entryway.glass,
      c.entryway.shelves,
      c.entryway.hooks,
      c.entryway.drawers,
      c.entryway.slats,
      c.entryway.benchStorage,
    ])
      move(values, from, to)
  if (c.bathroom)
    for (const values of [c.bathroom.lower, c.bathroom.drawers, c.bathroom.shelves])
      move(values, from, to)
  if (c.tvUnit)
    for (const values of [c.tvUnit.lower, c.tvUnit.drawers, c.tvUnit.shelves])
      move(values, from, to)
}
export function roomChecks(c: Config) {
  const room = roomFor(c),
    messages: string[] = []
  if (c.d.w > room.width)
    messages.push('Ana dolap genişliği odayı aşıyor; oda veya dolap ölçüsünü düzeltin.')
  const visibleObjects = room.objects.filter((o) => o.visible !== false)
  for (const o of visibleObjects) {
    const bounds = roomBounds(c),
      size = objectFootprint(o)
    if (
      o.x - size.width / 2 < bounds.left - 0.01 ||
      o.x + size.width / 2 > bounds.right + 0.01 ||
      o.z - size.depth / 2 < bounds.back - 0.01 ||
      o.z + size.depth / 2 > bounds.front + 0.01
    )
      messages.push(`${objectNames[o.kind]} oda sınırına taşıyor; konumunu düzeltin.`)
    if (o.y + o.h > room.height) messages.push(`${objectNames[o.kind]} tavan yüksekliğini aşıyor.`)
    if (overlapsCabinet(c, o, o.x, o.z))
      messages.push(`${objectNames[o.kind]} ana dolap yerleşimiyle çakışıyor.`)
  }
  for (let i = 0; i < visibleObjects.length; i++)
    for (let j = i + 1; j < visibleObjects.length; j++) {
      const a = visibleObjects[i],
        b = visibleObjects[j]
      const { width: aw, depth: ad } = objectFootprint(a),
        { width: bw, depth: bd } = objectFootprint(b)
      if (
        Math.abs(a.x - b.x) < (aw + bw) / 2 - 1 &&
        Math.abs(a.z - b.z) < (ad + bd) / 2 - 1 &&
        a.y < b.y + b.h &&
        b.y < a.y + a.h
      )
        messages.push(`${objectNames[a.kind]} ve ${objectNames[b.kind]} çakışıyor.`)
    }
  return [...new Set(messages)]
}
