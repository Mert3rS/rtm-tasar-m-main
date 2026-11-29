import { baseHeight, productNames, type Config } from './config'
import { kitchenGeometry } from './kitchen'
import { bathroomGeometry } from './bathroom'
import { tvGeometry } from './tv'
import { wardrobeUnits } from './wardrobe'
import { entrywayUnits } from './entryway'
import { kitchenRowNames } from './kitchenSchema'
import { roomBounds, roomFor } from './workspace'
import { catalogProduct } from './catalog'
import { objectNames } from './workspaceSchema'
import { finishParts } from './manufacturing'

export type OutputUnit = {
  id?: string
  upper?: boolean
  name: string
  x: number
  z: number
  y: number
  width: number
  height: number
  depth: number
  rotation: number
  imported?: boolean
  kind?: string
}
/** Shared centimetre geometry for CAD, module schedules and preliminary panel calculations. */
export function outputUnits(c: Config): OutputUnit[] {
  const result: OutputUnit[] = []
  if (c.k) {
    const g = kitchenGeometry(c),
      upperY = c.d.h + (['yok', 'karar'].includes(c.o.tezgah) ? 0 : 4) + c.k.gap
    for (const unit of [
      ...g.modules,
      ...g.upperModules,
      ...g.returnModules,
      ...g.returnUpperModules,
    ]) {
      const upper = unit.row === 'upper' || unit.row === 'returnUpper',
        turn = unit.row.startsWith('return'),
        side = c.k.layout === 'left' ? -1 : 1
      const local = unit.x
      result.push({
        id: `cabinet:${unit.row}:${unit.section}`,
        upper,
        name: `${kitchenRowNames[unit.row]} ${unit.section + 1}`,
        kind: unit.kind,
        x:
          (turn ? (side * (c.d.w - c.d.d)) / 2 : local) +
          (turn && upper ? (side * (c.d.d - g.upperDepth)) / 2 : 0),
        z: turn
          ? c.k.length / 2 + (side === 1 ? local : -local)
          : upper
            ? -(c.d.d - g.upperDepth) / 2
            : 0,
        y: (upper ? upperY : baseHeight(c)) + (c.o.baza === 'asma' ? 25 : 0),
        width: unit.width,
        height: upper ? c.k.upperHeight : c.d.h - baseHeight(c),
        depth: upper ? g.upperDepth : c.d.d,
        rotation: turn ? -side * 90 : 0,
      })
    }
  } else if (c.bathroom || c.tvUnit) {
    const g = c.bathroom ? bathroomGeometry(c) : tvGeometry(c)
    for (const u of [...g.lower, ...g.upper, ...('side' in g ? g.side : [])])
      result.push({
        id: `cabinet:${u.row}:${u.index}`,
        upper: u.row === 'upper',
        name: `${u.row === 'lower' ? 'Alt' : u.row === 'upper' ? 'Üst' : 'Boy'} modül ${u.index + 1}`,
        x: u.x,
        z: u.z,
        y: u.bottom,
        width: u.width,
        height: u.height,
        depth: u.depth,
        rotation: 0,
        kind: u.kind,
      })
  } else if (c.wardrobe || c.entryway) {
    const units = c.wardrobe ? wardrobeUnits(c) : entrywayUnits(c)
    for (const u of units) {
      const height = 'height' in u ? u.height : u.top - u.bottom
      result.push({
        id: `cabinet:main:${u.index}`,
        name: `${productNames[c.m]} ${u.index + 1}`,
        x: u.x,
        z: 0,
        y: u.bottom,
        width: u.width,
        height,
        depth: c.d.d,
        rotation: 0,
      })
      const upper = c.wardrobe?.loft
        ? c.wardrobe.loftHeight
        : c.entryway?.upper
          ? c.entryway.upperHeight
          : 0
      if (upper)
        result.push({
          id: `cabinet:loft:${u.index}`,
          upper: true,
          name: `Üst depolama ${u.index + 1}`,
          x: u.x,
          z: 0,
          y: u.bottom + height,
          width: u.width,
          height: upper,
          depth: c.d.d,
          rotation: 0,
        })
    }
  } else {
    let x = -c.d.w / 2
    c.r.main.w.forEach((w, i) => {
      result.push({
        id: `cabinet:main:${i}`,
        name: `${productNames[c.m]} ${i + 1}`,
        x: x + w / 2,
        z: 0,
        y: baseHeight(c) + (c.o.baza === 'asma' ? 25 : 0),
        width: w,
        height: c.d.h - baseHeight(c),
        depth: c.d.d,
        rotation: 0,
      })
      x += w
    })
  }
  for (const o of c.studio?.objects.filter((o) => o.visible !== false) ?? [])
    result.push({
      id: o.id,
      name: catalogProduct(o.product)?.name ?? objectNames[o.kind],
      x: o.x,
      z: o.z,
      y: o.y,
      width: o.w,
      height: o.h,
      depth: o.d,
      rotation: o.rotation,
      imported: !!catalogProduct(o.product)?.models?.length,
      kind: o.kind,
    })
  return result
}
export type CutPart = {
  module: string
  part: string
  width: number
  height: number
  thickness: number
  quantity: number
  edge: string
  grain: string
  hinge?: string
}
/** Preliminary rectangular carcass schedule only. Imported/irregular geometry is explicitly excluded. */
export function cutParts(c: Config): CutPart[] {
  const body = outputUnits(c)
    .filter(
      (u) =>
        !u.imported &&
        ![
          'fridge',
          'table',
          'column',
          'beam',
          'niche',
          'window',
          'door',
          'water',
          'drain',
          'gas',
          'outlet',
          'toilet',
          'shower',
          'bath',
          'towelRadiator',
          'vent',
          'hood',
          'oven',
          'dishwasher',
          'tv',
          'slats',
          'mirror',
          'washer',
        ].includes(u.kind ?? ''),
    )
    .flatMap((u) => {
      const w = Math.round(u.width * 100) / 10,
        h = Math.round(u.height * 100) / 10,
        d = Math.round(u.depth * 100) / 10
      if (w <= 36 || h <= 36 || d <= 26) return []
      const part = (
        name: string,
        width: number,
        height: number,
        thickness: number,
        quantity: number,
        edge: string,
      ): CutPart => ({
        module: u.name,
        part: name,
        width,
        height,
        thickness,
        quantity,
        edge,
        grain: c.o.malz === 'Ahşap kaplama' ? 'Boy yönü' : 'Belirlenecek',
      })
      return [
        part('Yan', h, d, 18, 2, 'Ön'),
        part('Alt / üst', w - 36, d, 18, 2, 'Ön'),
        part('Arkalık · dıştan', w, h, 8, 1, 'Yok'),
      ]
    })
  return [...body, ...finishParts(c)]
}
function csvCell(value: string | number) {
  return '"' + String(value).replace(/"/g, '""') + '"'
}
export function cutCsv(c: Config) {
  return (
    '\ufeff' +
    [
      [
        'RTM ön hazırlık — 18 mm gövde/ön, 8 mm arkalık, 4 mm ön yüz payı. Ray/kutu/delik/cam detayları atölyede doğrulanır.',
      ],
      [
        'Modül',
        'Parça',
        'En (mm)',
        'Boy (mm)',
        'Kalınlık (mm)',
        'Adet',
        'Bant',
        'Desen yönü',
        'Açılım / menteşe yönü',
      ],
      ...cutParts(c).map((p) => [
        p.module,
        p.part,
        p.width,
        p.height,
        p.thickness,
        p.quantity,
        p.edge,
        p.grain,
        p.hinge ?? '',
      ]),
      [],
      ['MODÜL VE ÜRÜN LİSTESİ'],
      [
        'Ad',
        'Genişlik cm',
        'Yükseklik cm',
        'Derinlik cm',
        'X cm',
        'Z cm',
        'Yerden cm',
        'Açı',
        'Kapsam',
      ],
      ...outputUnits(c).map((u) => [
        u.name,
        u.width,
        u.height,
        u.depth,
        u.x,
        u.z,
        u.y,
        u.rotation,
        u.imported ? 'Üretici modeli; panel kesimi dahil değil' : 'Ön tasarım',
      ]),
    ]
      .map((row) => row.map(csvCell).join(';'))
      .join('\r\n')
  )
}

export function dxfDocument(c: Config) {
  const room = roomFor(c),
    entities: string[] = []
  const fmt = (v: number) => Number(v.toFixed(3))
  function line(x1: number, y1: number, x2: number, y2: number, layer = 'PLAN') {
    entities.push(
      `0\nLINE\n8\n${layer}\n10\n${fmt(x1)}\n20\n${fmt(y1)}\n30\n0\n11\n${fmt(x2)}\n21\n${fmt(y2)}\n31\n0`,
    )
  }
  function text(x: number, y: number, value: string) {
    const safe = value
      .replace(/[\r\n]/g, ' ')
      .replace(
        /[^\x20-\x7e]/g,
        (c) => '\\U+' + c.charCodeAt(0).toString(16).padStart(4, '0').toUpperCase(),
      )
    entities.push(`0\nTEXT\n8\nOLCU\n10\n${fmt(x)}\n20\n${fmt(y)}\n40\n28\n1\n${safe}`)
  }
  function rectangle(x: number, y: number, w: number, h: number, angle = 0, layer = 'PLAN') {
    const a = (angle * Math.PI) / 180,
      points = [
        [-w / 2, -h / 2],
        [w / 2, -h / 2],
        [w / 2, h / 2],
        [-w / 2, h / 2],
      ].map(([px, py]) => [
        x + px * Math.cos(a) - py * Math.sin(a),
        y + px * Math.sin(a) + py * Math.cos(a),
      ])
    points.forEach((p, i) =>
      line(p[0], p[1], points[(i + 1) % 4][0], points[(i + 1) % 4][1], layer),
    )
  }
  const bounds = roomBounds(c)
  for (const wall of room.partitions ?? []) {
    const dx = wall.bx - wall.ax,
      dz = wall.bz - wall.az
    rectangle(
      (bounds.left + (wall.ax + wall.bx) / 2) * 10,
      -(bounds.back + (wall.az + wall.bz) / 2) * 10,
      Math.hypot(dx, dz) * 10,
      wall.thickness * 10,
      (-Math.atan2(dz, dx) * 180) / Math.PI,
      'BOLME',
    )
  }
  rectangle(bounds.centerX * 10, -bounds.centerZ * 10, room.width * 10, room.depth * 10, 0, 'ODA')
  text(-room.width * 5, 600, 'RTM TASARIM / PLAN / MILIMETRE')
  text(-room.width * 5, 480, 'ON TASARIM - URETIM ONCESI OLCU VE DONANIM KONTROLU GEREKIR')
  const units = outputUnits(c)
  for (const u of units) {
    rectangle(u.x * 10, -u.z * 10, u.width * 10, u.depth * 10, -u.rotation)
    text(u.x * 10 - u.width * 5, -u.z * 10, `${u.name} / ${u.width}x${u.depth}`)
  }
  for (const [i, label] of ['Duvar A', 'Duvar B', 'Duvar C', 'Duvar D'].entries()) {
    const originX = i * (room.width + room.depth + 120) * 10,
      originY = -(room.depth + 160) * 10
    text(originX, originY + room.height * 10 + 100, label + ' / GORUNUS')
    const side = i % 2 === 1,
      extent = side ? room.depth : room.width
    rectangle(
      originX + extent * 5,
      originY + room.height * 5,
      extent * 10,
      room.height * 10,
      0,
      'DUVAR',
    )
    for (const u of units) {
      const center = side ? u.z - bounds.back : u.x - bounds.left
      const flipped = i > 1 ? extent - center : center
      const angle = ((u.rotation % 180) + 180) % 180
      const width = side ? (angle === 90 ? u.width : u.depth) : angle === 90 ? u.depth : u.width
      rectangle(
        originX + flipped * 10,
        originY + (u.y + u.height / 2) * 10,
        width * 10,
        u.height * 10,
        0,
        'GORUNUS',
      )
    }
  }
  return `0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1015\n9\n$INSUNITS\n70\n4\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n${entities.join('\n')}\n0\nENDSEC\n0\nEOF\n`
}
export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Uncompressed ZIP: bounded local images, no dependency, little-endian ZIP headers and CRC32. */
export function imageZip(images: { name: string; data: string }[]) {
  const local: Uint8Array<ArrayBuffer>[] = [],
    central: Uint8Array<ArrayBuffer>[] = [],
    encoder = new TextEncoder()
  let offset = 0
  for (const image of images) {
    const bytes = Uint8Array.from(atob(image.data.split(',')[1]), (c) => c.charCodeAt(0)),
      name = encoder.encode(image.name)
    let crc = 0xffffffff
    for (const byte of bytes) {
      crc ^= byte
      for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0)
    }
    crc = (crc ^ 0xffffffff) >>> 0
    const record = new Uint8Array(30 + name.length + bytes.length),
      v = new DataView(record.buffer)
    v.setUint32(0, 0x04034b50, true)
    v.setUint16(4, 20, true)
    v.setUint16(12, 33, true)
    v.setUint32(14, crc, true)
    v.setUint32(18, bytes.length, true)
    v.setUint32(22, bytes.length, true)
    v.setUint16(26, name.length, true)
    record.set(name, 30)
    record.set(bytes, 30 + name.length)
    const index = new Uint8Array(46 + name.length),
      d = new DataView(index.buffer)
    d.setUint32(0, 0x02014b50, true)
    d.setUint16(4, 20, true)
    d.setUint16(6, 20, true)
    d.setUint16(14, 33, true)
    d.setUint32(16, crc, true)
    d.setUint32(20, bytes.length, true)
    d.setUint32(24, bytes.length, true)
    d.setUint16(28, name.length, true)
    d.setUint32(42, offset, true)
    index.set(name, 46)
    local.push(record)
    central.push(index)
    offset += record.length
  }
  const end = new Uint8Array(22),
    v = new DataView(end.buffer),
    size = central.reduce((a, b) => a + b.length, 0)
  v.setUint32(0, 0x06054b50, true)
  v.setUint16(8, images.length, true)
  v.setUint16(10, images.length, true)
  v.setUint32(12, size, true)
  v.setUint32(16, offset, true)
  return new Blob([...local, ...central, end], { type: 'application/zip' })
}
