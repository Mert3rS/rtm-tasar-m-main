import { configSchema, defaultConfig, sum, syncKitchenRows, type Config } from './config'
import {
  applyKitchenPreset,
  ensureKitchenModules,
  kitchenDefaults,
  kitchenGeometry,
} from './kitchen'
import { applyReferenceKitchen } from './kitchenReference'
import { objectFootprint, reorderModule, roomBounds } from './workspace'
import type { KitchenOptions } from './kitchen'

export const kitchenStarts = [
  {
    id: 'room',
    name: 'Referans mutfak',
    detail: 'Beyaz kapak, buzdolabı ve ankastre',
    dimensions: '360 + 180 cm',
    layout: 'right',
  },
  {
    id: 'reference',
    name: 'Vitrinli 300',
    detail: 'Cam vitrin, evye ve bulaşık makinesi',
    dimensions: '300 cm',
    layout: 'straight',
  },
  {
    id: 'compact',
    name: 'Kompakt 240',
    detail: 'Dört modül, evye ve ankastre fırın',
    dimensions: '240 cm',
    layout: 'straight',
  },
  {
    id: 'balanced',
    name: 'Dengeli 360',
    detail: 'Altı modül ve geniş çalışma alanı',
    dimensions: '360 cm',
    layout: 'straight',
  },
] as const
export type KitchenStartId = (typeof kitchenStarts)[number]['id']

function signature(c: Config) {
  const k = c.k,
    r = c.r.main
  const row = (value: NonNullable<NonNullable<Config['k']>['modules']>['upper']) => [
    value.w,
    value.lk,
    value.t,
    value.glass,
  ]
  return JSON.stringify([
    c.d.w,
    c.d.h,
    c.d.d,
    c.o.baza,
    c.o.ust,
    !['karar', 'yok'].includes(c.o.tezgah),
    k
      ? [
          k.layout,
          k.length,
          k.upperHeight,
          k.gap,
          k.sink,
          k.hob,
          k.oven,
          k.modules
            ? [
                k.modules.lower,
                row(k.modules.upper),
                row(k.modules.returnLower),
                row(k.modules.returnUpper),
                k.modules.hob?.row,
                k.modules.hob?.index,
              ]
            : null,
        ]
      : null,
    r.w,
    r.lk,
    r.t,
    r.ay,
    r.g.map((cell) => [cell.h, cell.lk, cell.f, cell.ic, cell.rf, cell.ka]),
  ])
}
export function activeKitchenStart(c: Config): KitchenStartId | null {
  if (c.m !== 'mutfak') return null
  const current = signature(c)
  for (const start of kitchenStarts) {
    const template = defaultConfig('mutfak')
    if (start.id === 'room') applyReferenceKitchen(template)
    else applyKitchenPreset(template, start.id)
    if (signature(template) === current) return start.id
  }
  return null
}

/** Keep room objects, openings and partitions in the same room when its origin changes.
 * A mirrored L plan mirrors the room as well. Side appliances remain beside the main run.
 * Nothing is removed; the whole transition is one validated, undoable operation.
 */
function reconcileRoom(before: Config, after: Config, mirrored = false) {
  const room = after.studio
  if (!room) return
  const old = roomBounds(before),
    oldWidth = before.d.w,
    layout = after.k?.layout
  const wings = room.objects.map((object) => {
    const size = objectFootprint(object)
    const side =
      object.x + size.width / 2 <= -oldWidth / 2 + 1
        ? -1
        : object.x - size.width / 2 >= oldWidth / 2 - 1
          ? 1
          : 0
    const beside = side !== 0 && Math.abs(object.z - size.depth / 2 - old.back) < 8
    const targetSide = layout === 'left' ? 1 : layout === 'right' ? -1 : mirrored ? -side : side
    return {
      object,
      size,
      side: beside ? targetSide : 0,
      gap: Math.max(0, Math.abs(object.x) - size.width / 2 - oldWidth / 2),
    }
  })
  const wing = Math.max(
    0,
    ...wings.filter((item) => item.side).map((item) => item.gap + item.size.width),
  )
  room.width = Math.max(room.width, after.d.w + (layout === 'straight' ? wing * 2 : wing))
  if (layout !== 'straight' && after.k) {
    room.depth = Math.max(room.depth, after.k.length + 30)
    for (const { object } of wings) {
      if (!['door', 'window'].includes(object.kind)) continue
      const size = objectFootprint(object)
      let onLeft = Math.abs(object.x - size.width / 2 - old.left) < 2
      let onRight = Math.abs(object.x + size.width / 2 - old.right) < 2
      if (mirrored) [onLeft, onRight] = [onRight, onLeft]
      if (
        ((layout === 'left' && onLeft) || (layout === 'right' && onRight)) &&
        object.z - size.depth / 2 - old.back < after.k.length
      )
        room.depth = Math.max(room.depth, after.k.length + size.depth + 30)
    }
  }
  const next = roomBounds(after)
  for (const { object, size, side, gap } of wings) {
    let left = Math.abs(object.x - size.width / 2 - old.left) < 2
    let right = Math.abs(object.x + size.width / 2 - old.right) < 2
    const back = Math.abs(object.z - size.depth / 2 - old.back) < 2
    const front = Math.abs(object.z + size.depth / 2 - old.front) < 2
    let x = mirrored ? next.centerX - (object.x - old.centerX) : object.x + next.left - old.left
    let z = object.z + next.back - old.back
    if (mirrored) {
      ;[left, right] = [right, left]
      object.rotation = (360 - object.rotation) % 360
    }
    if (left) x = next.left + size.width / 2
    if (right) x = next.right - size.width / 2
    if (back) z = next.back + size.depth / 2
    if (front) z = next.front - size.depth / 2
    if (side) x = side * (after.d.w / 2 + gap + size.width / 2)
    if (
      after.k &&
      layout !== 'straight' &&
      ['door', 'window'].includes(object.kind) &&
      ((layout === 'left' && left) || (layout === 'right' && right)) &&
      z - size.depth / 2 < next.back + after.k.length
    )
      z = Math.max(z, next.back + after.k.length + size.depth / 2 + 15)
    object.x = Math.max(next.left + size.width / 2, Math.min(next.right - size.width / 2, x))
    object.z = Math.max(next.back + size.depth / 2, Math.min(next.front - size.depth / 2, z))
  }
  if (mirrored)
    for (const wall of room.partitions ?? []) {
      wall.ax = room.width - wall.ax
      wall.bx = room.width - wall.bx
    }
}

export function applyKitchenStart(c: Config, id: KitchenStartId) {
  if (c.m !== 'mutfak') return
  const draft = structuredClone(c)
  if (id === 'room') applyReferenceKitchen(draft)
  else {
    applyKitchenPreset(draft, id)
    reconcileRoom(c, draft)
  }
  Object.assign(c, configSchema.parse(draft))
}

export function setKitchenLayout(c: Config, layout: KitchenOptions['layout']) {
  if (c.m !== 'mutfak' || c.k?.layout === layout) return
  const draft = structuredClone(c)
  draft.k ??= kitchenDefaults()
  const modules = ensureKitchenModules(draft),
    previous = draft.k.layout
  if (!draft.k) return
  if (layout !== 'straight' && draft.d.w < draft.d.d + 120)
    throw new Error(
      `L plan için ana duvar en az ${draft.d.d + 120} cm olmalı. Önce genişliği artırın.`,
    )
  const mirrored = previous !== 'straight' && layout !== 'straight'
  if (
    layout === 'straight' &&
    (modules.returnLower.t.some((kind) => ['sink', 'oven', 'dishwasher'].includes(kind)) ||
      modules.hob?.row === 'returnLower')
  )
    throw new Error(
      'Düz plana geçmeden önce dönüşteki cihazları İç düzen adımından ana sıraya taşıyın.',
    )
  if (mirrored) {
    for (const values of Object.values(draft.r.main)) values.reverse()
    modules.lower.reverse()
    for (const values of Object.values(modules.upper)) values.reverse()
    if (modules.hob?.row === 'lower')
      modules.hob.index = modules.lower.length - 1 - modules.hob.index
  } else if (layout !== 'straight') {
    const neutral = modules.lower
      .map((kind, index) => ({ kind, index, width: draft.r.main.w[index] }))
      .filter(
        (item) =>
          !['sink', 'oven', 'dishwasher'].includes(item.kind) &&
          !(modules.hob?.row === 'lower' && modules.hob.index === item.index),
      )
    if (sum(neutral.map((item) => item.width)) < draft.d.d)
      throw new Error(
        'Kör köşe ve cihazlar için yeterli alan yok. Ana duvarı büyütün veya cihaz yerleşimini düzenleyin.',
      )
    const ordered = layout === 'left' ? neutral : [...neutral].reverse()
    const corner: number[] = []
    let reserved = 0
    for (const item of ordered) {
      if (reserved >= draft.d.d) break
      corner.push(item.index)
      reserved += item.width
    }
    corner.sort((a, b) => a - b)
    const rest = modules.lower.map((_, i) => i).filter((i) => !corner.includes(i))
    const desired = layout === 'left' ? [...corner, ...rest] : [...rest, ...corner]
    const current = modules.lower.map((_, i) => i)
    desired.forEach((identity, target) => {
      const from = current.indexOf(identity)
      reorderModule(draft, 'lower', from, target)
      current.splice(target, 0, ...current.splice(from, 1))
    })
  }
  draft.k.layout = layout
  syncKitchenRows(draft)
  // Keep an existing main-run extractor above the relocated hob.
  if (modules.hob?.row === 'lower' && modules.upper.t.includes('hood')) {
    const geometry = kitchenGeometry(draft),
      hob = geometry.hob
    if (hob) {
      const target = geometry.upperModules
        .filter((unit) => unit.width >= 50)
        .reduce<(typeof geometry.upperModules)[number] | undefined>(
          (best, unit) =>
            !best || Math.abs(unit.x - hob.x) < Math.abs(best.x - hob.x) ? unit : best,
          undefined,
        )
      if (target) {
        modules.upper.t = modules.upper.t.map((kind) => (kind === 'hood' ? 'door' : kind))
        modules.upper.t[target.section] = 'hood'
      }
    }
  }
  reconcileRoom(c, draft, mirrored)
  Object.assign(c, configSchema.parse(draft))
}
