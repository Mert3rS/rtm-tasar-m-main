import type { Config } from './config'
import { kitchenGeometry, kitchenHeight } from './kitchen'
import type { KitchenRowKey } from './kitchenSchema'
import type { WorkspaceObject } from './workspaceSchema'
import { tvGeometry } from './tv'
import { bathroomGeometry } from './bathroom'

export type MeasurePoint = [number, number, number]
export type DimensionSpan = {
  id: string
  a: MeasurePoint
  b: MeasurePoint
  tick: MeasurePoint
  label: string
  title: string
  tone: 'module' | 'total' | 'object'
}
const centimetres = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 1 })
export const formatCentimetres = (value: number) => `${centimetres.format(value)} cm`

/** Same Y rotation and translation as KitchenCabinet's actual return run. Inputs are cm. */
export function kitchenWorldPoint(
  c: Config,
  row: KitchenRowKey,
  x: number,
  y: number,
  z = 0,
): MeasurePoint {
  if (!row.startsWith('return')) return [x / 100, y / 100, z / 100]
  const side = c.k?.layout === 'left' ? -1 : 1
  return [
    ((side * (c.d.w - c.d.d)) / 2 - side * z) / 100,
    y / 100,
    ((c.k?.length ?? 240) / 2 + side * x) / 100,
  ]
}

export function cabinetDimensions(c: Config): DimensionSpan[] {
  const spans: DimensionSpan[] = []
  const dimension = (
    id: string,
    a: MeasurePoint,
    b: MeasurePoint,
    tick: MeasurePoint,
    value: number,
    title: string,
    tone: DimensionSpan['tone'] = 'module',
  ) => spans.push({ id, a, b, tick, label: formatCentimetres(value), title, tone })
  if (c.k) {
    const g = kitchenGeometry(c)
    for (const units of [g.modules, g.upperModules, g.returnModules, g.returnUpperModules]) {
      for (const unit of units) {
        const upper = unit.row === 'upper' || unit.row === 'returnUpper'
        const y = upper ? kitchenHeight(c) + 14 : 4
        const z = upper ? -c.d.d / 2 + g.upperDepth + 8 : c.d.d / 2 + 20
        const a = kitchenWorldPoint(c, unit.row, unit.x - unit.width / 2, y, z)
        const b = kitchenWorldPoint(c, unit.row, unit.x + unit.width / 2, y, z)
        dimension(
          `${unit.row}-${unit.section}`,
          a,
          b,
          unit.row.startsWith('return') ? [0.035, 0, 0] : [0, 0, 0.035],
          unit.width,
          `${unit.row.startsWith('return') ? 'Dönüş · ' : ''}${upper ? 'Üst' : 'Alt'} modül ${unit.section + 1}`,
        )
      }
    }
    if (c.k.layout !== 'straight') {
      const side = c.k.layout === 'left' ? -1 : 1
      const x = (side * (c.d.w - c.d.d)) / 200 - side * (c.d.d / 200 + 0.45)
      dimension(
        'return-total',
        [x, 0.04, -c.d.d / 200],
        [x, 0.04, (c.k.length - c.d.d / 2) / 100],
        [0.055, 0, 0],
        c.k.length,
        'Dönüş hattı',
        'total',
      )
    }
  } else {
    let x = -c.d.w / 2
    c.r.main.w.forEach((width, index) => {
      dimension(
        `main-${index}`,
        [x / 100, 0.04, c.d.d / 200 + 0.2],
        [(x + width) / 100, 0.04, c.d.d / 200 + 0.2],
        [0, 0, 0.035],
        width,
        `Modül ${index + 1}`,
      )
      x += width
    })
  }
  dimension(
    'main-total',
    [-c.d.w / 200, 0.04, c.d.d / 200 + 0.44],
    [c.d.w / 200, 0.04, c.d.d / 200 + 0.44],
    [0, 0, 0.055],
    c.d.w,
    'Ana hat',
    'total',
  )
  const height = c.k
    ? kitchenHeight(c)
    : c.tvUnit
      ? tvGeometry(c).top
      : c.bathroom
        ? bathroomGeometry(c).top
        : c.d.h
  dimension(
    'height',
    [-c.d.w / 200 - 0.16, 0, c.d.d / 200 + 0.12],
    [-c.d.w / 200 - 0.16, height / 100, c.d.d / 200 + 0.12],
    [0.045, 0, 0],
    height,
    'Toplam yükseklik',
    'total',
  )
  return spans
}

/** Local coordinates: annotations follow the dragged/rotated object without React updates. */
export function objectDimensions(o: Pick<WorkspaceObject, 'w' | 'h' | 'd'>): DimensionSpan[] {
  const [w, h, d] = [o.w / 100, o.h / 100, o.d / 100]
  return [
    {
      id: 'object-width',
      a: [-w / 2, 0.035, d / 2 + 0.14],
      b: [w / 2, 0.035, d / 2 + 0.14],
      tick: [0, 0, 0.035],
      label: formatCentimetres(o.w),
      title: 'Nesne genişliği',
      tone: 'object',
    },
    {
      id: 'object-depth',
      a: [w / 2 + 0.14, 0.035, -d / 2],
      b: [w / 2 + 0.14, 0.035, d / 2],
      tick: [0.035, 0, 0],
      label: formatCentimetres(o.d),
      title: 'Nesne derinliği',
      tone: 'object',
    },
    {
      id: 'object-height',
      a: [w / 2 + 0.08, 0, -d / 2],
      b: [w / 2 + 0.08, h, -d / 2],
      tick: [0.035, 0, 0],
      label: formatCentimetres(o.h),
      title: 'Nesne yüksekliği',
      tone: 'object',
    },
  ]
}

export function workTriangle(c: Config) {
  const stations: { key: 'sink' | 'hob' | 'fridge'; name: string; point: MeasurePoint }[] = []
  if (c.k) {
    const g = kitchenGeometry(c)
    const y = c.d.h + 18
    if (g.sink)
      stations.push({
        key: 'sink',
        name: 'Evye',
        point: kitchenWorldPoint(c, g.sink.row, g.sink.x, y),
      })
    if (g.hob)
      stations.push({
        key: 'hob',
        name: 'Ocak',
        point: kitchenWorldPoint(c, g.hob.row, g.hob.x, y),
      })
    const fridge = c.studio?.objects.find((o) => o.kind === 'fridge' && o.visible !== false)
    if (fridge)
      stations.push({
        key: 'fridge',
        name: 'Buzdolabı',
        point: [fridge.x / 100, y / 100, fridge.z / 100],
      })
  }
  const edges = stations.flatMap((a, index) =>
    stations.slice(index + 1).map((b) => ({
      id: `${a.key}-${b.key}`,
      a: a.point,
      b: b.point,
      title: `${a.name} – ${b.name}`,
      distance: Math.hypot(a.point[0] - b.point[0], a.point[2] - b.point[2]) * 100,
    })),
  )
  return { stations, edges, complete: stations.length === 3 }
}
