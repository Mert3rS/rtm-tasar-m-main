import { baseHeight, frontNames, productNames, type Config } from './config'
import { kitchenGeometry } from './kitchen'
import { kitchenRowNames } from './kitchenSchema'
import { wardrobeSlidingPanels, wardrobeUnits } from './wardrobe'
import { entrywayUnits } from './entryway'
import { bathroomGeometry } from './bathroom'
import { tvGeometry } from './tv'
import { catalogProduct } from './catalog'
import { objectNames } from './workspaceSchema'
import type { CutPart } from './workspaceOutputs'

/** Nominal panels follow the actual preview: 18 mm fronts, 4 mm total face clearance.
 * Drawer boxes, hardware drilling and glass inserts depend on the workshop's chosen system.
 */
export function finishParts(c: Config): CutPart[] {
  const parts: CutPart[] = []
  function front(
    module: string,
    w: number,
    h: number,
    type: Config['r']['main']['g'][number]['f'][number],
    leaves = 1,
    sliding = false,
  ) {
    if (type === 'acik') return
    for (let leaf = 0; leaf < leaves; leaf++) {
      const width = Math.round(((w * 10) / leaves - 4) * 10) / 10,
        height = Math.round((h * 10 - 4) * 10) / 10
      if (width <= 0 || height <= 0) continue
      parts.push({
        module,
        part: type === 'cekmece' ? 'Çekmece önü' : frontNames[type],
        width,
        height,
        thickness: 18,
        quantity: 1,
        edge: 'Dört kenar',
        grain: 'Boy yönü',
        hinge: sliding
          ? 'Sürgülü'
          : type === 'cekmece'
            ? 'Ray'
            : type === 'klapa'
              ? 'Yukarı'
              : leaf % 2
                ? 'Sağ'
                : 'Sol',
      })
    }
  }
  function shelf(module: string, w: number, d: number, count: number) {
    if (count > 0 && w > 3.6 && d > 3.5)
      parts.push({
        module,
        part: 'İç raf',
        width: Math.round((w * 10 - 36) * 10) / 10,
        height: Math.round((d * 10 - 35) * 10) / 10,
        thickness: 18,
        quantity: count,
        edge: 'Ön',
        grain: 'En yönü',
      })
  }
  if (c.k) {
    const g = kitchenGeometry(c)
    for (const u of [
      ...g.modules,
      ...g.upperModules,
      ...g.returnModules,
      ...g.returnUpperModules,
    ]) {
      const upper = u.row === 'upper' || u.row === 'returnUpper',
        name = `${kitchenRowNames[u.row]} ${u.section + 1}`,
        height = upper ? c.k.upperHeight : c.d.h - baseHeight(c)
      const hood = upper && u.kind === 'hood',
        h = hood ? height * 0.48 : height
      const legacy = u.row === 'lower' && !c.k.modules ? c.r.main.g[u.section] : undefined
      if (legacy) legacy.h.forEach((height, i) => front(name, u.width, height, legacy.f[i]))
      else if (u.kind === 'drawers') {
        const row = u.row === 'lower' ? c.r.main.g[u.section] : undefined
        const heights = row?.f.every((f) => f === 'cekmece')
          ? row.h
          : [h * 0.25, h * 0.375, h * 0.375]
        heights.forEach((height) => front(name, u.width, height, 'cekmece'))
      } else if (!['oven', 'open'].includes(u.kind))
        front(
          name,
          u.width,
          h,
          u.kind === 'glass' ? 'cam' : u.kind === 'dishwasher' ? 'klapa' : 'kapak',
          ['door', 'glass', 'sink'].includes(u.kind) && u.width > 75 ? 2 : 1,
        )
      if (!['sink', 'oven', 'dishwasher', 'drawers'].includes(u.kind))
        shelf(name, u.width, upper ? g.upperDepth : c.d.d, upper ? 2 : 1)
    }
  } else if (c.wardrobe) {
    const wd = c.wardrobe
    for (const u of wardrobeUnits(c)) {
      const name = `${productNames[c.m]} ${u.index + 1}`,
        door = wd.doors[u.index],
        type =
          door === 'open' ? 'acik' : door === 'glass' ? 'cam' : door === 'mirror' ? 'ayna' : 'kapak'
      if (c.o.acilim !== 'surgulu') {
        front(name, u.width, u.height, type, Math.ceil(u.width / 65))
        if (wd.loft)
          front(
            `Üst depolama ${u.index + 1}`,
            u.width,
            wd.loftHeight,
            door === 'glass' ? 'cam' : 'kapak',
            Math.ceil(u.width / 65),
          )
      }
      for (const zone of u.zones) {
        if (zone.kind === 'drawers')
          for (let i = 0; i < zone.count; i++)
            front(name, u.width - 4.5, zone.height / zone.count, 'cekmece')
        if (zone.kind === 'shelves' || zone.kind === 'shoes')
          shelf(name, u.width, c.d.d, zone.count)
      }
    }
    if (c.o.acilim === 'surgulu')
      for (const p of wardrobeSlidingPanels(c))
        front(
          `Sürgülü kapak ${p.index + 1}`,
          p.width * 100,
          c.d.h - baseHeight(c),
          p.door === 'glass' ? 'cam' : p.door === 'mirror' ? 'ayna' : 'kapak',
          1,
          true,
        )
  } else if (c.entryway) {
    const entry = c.entryway
    for (const u of entrywayUnits(c)) {
      const name = `${productNames[c.m]} ${u.index + 1}`,
        drawers = u.zones.find((z) => z.kind === 'drawers'),
        bottom =
          entry.layouts[u.index] === 'drawers' && drawers
            ? drawers.bottom + drawers.height
            : u.bottom
      const type =
        u.front === 'open'
          ? 'acik'
          : u.front === 'glass'
            ? 'cam'
            : u.front === 'mirror'
              ? 'ayna'
              : 'kapak'
      front(name, u.width, u.top - bottom, type, Math.ceil(u.width / 65))
      if (entry.upper && u.front !== 'open')
        front(
          `Üst depolama ${u.index + 1}`,
          u.width,
          entry.upperHeight,
          u.front === 'glass' ? 'cam' : 'kapak',
          Math.ceil(u.width / 65),
        )
      for (const z of u.zones) {
        if (z.kind === 'drawers')
          for (let i = 0; i < z.count; i++) front(name, u.width - 4, z.height / z.count, 'cekmece')
        if (z.kind === 'shelves' || z.kind === 'shoes') shelf(name, u.width, c.d.d, z.count)
      }
    }
  } else if (c.bathroom || c.tvUnit) {
    const g = c.bathroom ? bathroomGeometry(c) : tvGeometry(c)
    for (const u of [...g.lower, ...g.upper, ...('side' in g ? g.side : [])]) {
      const name = `${u.row === 'lower' ? 'Alt' : u.row === 'upper' ? 'Üst' : 'Boy'} modül ${u.index + 1}`
      const drawers =
        u.kind === 'drawers' || (u.kind === 'sink' && c.bathroom?.sinkFront === 'drawers')
      if (drawers)
        for (let i = 0; i < u.drawers; i++) front(name, u.width, u.height / u.drawers, 'cekmece')
      else if (!['open', 'tv', 'slats', 'washer'].includes(u.kind))
        front(
          name,
          u.width,
          u.height,
          u.kind === 'mirror'
            ? 'ayna'
            : u.kind === 'glass'
              ? 'cam'
              : u.kind === 'lift'
                ? 'klapa'
                : 'kapak',
          Math.ceil(u.width / 65),
        )
      if (!drawers && !['tv', 'slats', 'sink', 'washer'].includes(u.kind))
        shelf(name, u.width, u.depth, u.shelves)
    }
  } else {
    c.r.main.g.forEach((g, s) =>
      g.h.forEach((height, i) => {
        const name = `${productNames[c.m]} ${s + 1}`
        front(name, c.r.main.w[s], height, g.f[i])
        if (g.ic[i] === 'raf' || g.ic[i] === 'ayakkabi')
          shelf(
            name,
            c.r.main.w[s],
            c.d.d,
            g.rf[i] === -1 ? Math.min(10, Math.max(0, Math.floor(height / 35) - 1)) : g.rf[i],
          )
      }),
    )
  }
  for (const o of c.studio?.objects ?? []) {
    if (o.visible === false) continue
    const p = catalogProduct(o.product)
    if (
      p?.models?.length ||
      !['base', 'wallCabinet', 'tall', 'island', 'cabinetProduct'].includes(o.kind)
    )
      continue
    const name = p?.name ?? objectNames[o.kind],
      layout = p?.frontLayout ?? '',
      type = p?.moduleType ?? ''
    if (type.includes('DOLGU')) {
      front(name, o.w, o.h, 'kapak')
      continue
    }
    const open = ['raf', 'bos', 'sise', 'tepsi'].includes(layout) || /RAF|BOS/.test(type),
      drawers = /c3|c2|c1|cop|tencere|cekme/.test(layout),
      segments = drawers ? 3 : o.kind === 'tall' ? 2 : 1
    if (!open)
      for (let i = 0; i < segments; i++)
        front(
          name,
          o.w,
          o.h / segments,
          drawers ? 'cekmece' : layout === 'cam' ? 'cam' : layout === 'kald' ? 'klapa' : 'kapak',
          !drawers && /kk/.test(layout) ? 2 : 1,
        )
    shelf(name, o.w, o.d, o.kind === 'tall' ? 4 : 2)
  }
  return parts
}
