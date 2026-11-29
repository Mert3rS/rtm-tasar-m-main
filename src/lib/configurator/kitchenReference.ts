import { baseHeight, newCell, type Config } from './config'
import { createKitchenRow } from './kitchenSchema'
import { defaultRoomEnvironment } from './roomEnvironment'
import type { WorkspaceObject } from './workspaceSchema'

/** Geometric starting design based on the visitor's reference, never CMS/customer content.
 * Applying it is one undoable edit. Existing shared configurations are not migrated.
 */
export function applyReferenceKitchen(c: Config) {
  if (c.m !== 'mutfak') return
  c.d = { w: 360, h: 88, d: 60 }
  Object.assign(c.o, {
    renk: 'fildisi',
    renk2: 'fildisi',
    ral: '',
    iki: false,
    malz: 'Lake',
    yuzey: 'Mat',
    km: 'duz',
    govde: 'kapak',
    kulp: 'cubuk',
    krenk: 'siyah',
    baza: 'b10',
    tezgah: 'kuvars',
    acilim: 'mentese',
    ust: true,
    led: [],
  })
  const widths = [60, 60, 60, 60, 60, 60]
  c.r.main = {
    w: widths,
    lk: widths.map(() => false),
    t: widths.map(() => 'alt'),
    ay: widths.map(() => false),
    g: widths.map(() => ({ ...newCell(c.d.h - baseHeight(c)), f: ['kapak'] })),
  }
  const upper = createKitchenRow(widths)
  upper.t[2] = 'hood'
  const returnLower = createKitchenRow([60, 60])
  returnLower.t = ['door', 'drawers']
  c.k = {
    layout: 'right',
    length: 180,
    upperHeight: 100,
    gap: 56,
    sink: true,
    hob: true,
    oven: true,
    modules: {
      lower: ['sink', 'dishwasher', 'oven', 'drawers', 'door', 'door'],
      upper,
      returnLower,
      returnUpper: createKitchenRow([60, 60]),
      hob: { row: 'lower', index: 2 },
    },
  }
  // These IDs are local to one design, not CMS records. Stable template IDs also
  // allow the initial room to render over local-network HTTP without randomUUID.
  const ids = {
    fridge: '5cf7f698-5599-4c40-8a3c-94ef90752101',
    wallCabinet: '5cf7f698-5599-4c40-8a3c-94ef90752102',
    door: '5cf7f698-5599-4c40-8a3c-94ef90752103',
    window: '5cf7f698-5599-4c40-8a3c-94ef90752104',
  }
  function object(
    kind: keyof typeof ids,
    values: Omit<WorkspaceObject, 'id' | 'kind'>,
  ): WorkspaceObject {
    return { id: ids[kind], kind, ...values }
  }
  c.studio = {
    width: 432,
    depth: 330,
    height: 270,
    grid: 5,
    environment: {
      ...structuredClone(defaultRoomEnvironment),
      wallPaint: '#376653',
      accentWall: 'back',
      accentPaint: '#e8e5dc',
      closeUpper: true,
      doorPaint: '#eeeae2',
    },
    objects: [
      object('fridge', {
        x: -218,
        z: 3,
        y: 0,
        rotation: 0,
        w: 68,
        h: 208,
        d: 66,
        color: '#17191b',
      }),
      object('wallCabinet', { x: -216, z: 3, y: 210, rotation: 0, w: 72, h: 38, d: 66 }),
      object('door', { x: -247, z: 185, y: 0, rotation: 90, w: 90, h: 212, d: 10 }),
      object('window', { x: 175, z: 220, y: 98, rotation: 90, w: 116, h: 118, d: 10 }),
    ],
  }
}
