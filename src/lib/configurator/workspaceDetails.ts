import type { Config } from './config'
import { catalogProduct } from './catalog'
import { objectNames } from './workspaceSchema'
import { paintName, woodFinishes } from './roomEnvironment'

export function workspaceDetails(c: Config): [string, string][] {
  const room = c.studio
  if (!room) return []
  const fixtureNames = {
    recessed: 'Gömme spot',
    track: 'Ray spot',
    pendant: 'Sarkıt',
    underCabinet: 'Dolap altı LED',
  }
  const wallNames = {
    none: 'Yok',
    back: 'Arka duvar',
    left: 'Sol duvar',
    right: 'Sağ duvar',
    front: 'Ön duvar',
  }
  const labels = {
    floor: 'Zemin',
    wall: 'Duvar',
    backsplash: 'Tezgâh arası',
    countertop: 'Tezgâh',
    front: 'Kapak',
  } as const
  const materials = Object.entries(labels).flatMap(([key, label]) => {
    const code =
      key === 'floor'
        ? room.floor
        : key === 'wall'
          ? room.wall
          : key === 'backsplash'
            ? room.backsplash
            : key === 'countertop'
              ? room.countertop
              : room.front
    const p = catalogProduct(code)
    return code ? [`${label}: ${p?.name ?? code} (${p?.sourceCode ?? code})`] : []
  })
  return [
    [
      'Mekân ölçüleri',
      `${room.width} × ${room.depth} × ${room.height} cm · Yerleşim aralığı ${room.grid} cm`,
    ],
    ...(room.environment
      ? [
          [
            'Ortam sunumu',
            `${room.environment.light === 'day' ? 'Gündüz' : 'Gece'} · ${room.environment.kelvin} K · ${room.environment.fixtures.map((key) => fixtureNames[key]).join(', ') || 'Armatür yok'} · Duvar: ${paintName(room.environment.wallPaint)} · Vurgu: ${wallNames[room.environment.accentWall]}${room.environment.accentWall !== 'none' ? ` / ${paintName(room.environment.accentPaint)}` : ''} · Tavan: ${room.environment.ceiling === 'flat' ? 'Düz' : room.environment.ceiling === 'tray' ? 'Asma tavan + gizli LED' : 'Kartonpiyer'} · Dolap üstü: ${room.environment.closeUpper ? 'Tavana kadar kapalı' : 'Açık'} · Kapı: ${room.environment.doorWood === 'none' ? paintName(room.environment.doorPaint) : woodFinishes.find((wood) => wood.value === room.environment?.doorWood)?.label} · Perde: ${room.environment.curtain === 'none' ? 'Yok' : room.environment.curtain === 'roller' ? 'Stor' : 'Tül'} · Dekor: ${room.environment.decor ? 'Var' : 'Yok'}`,
          ] satisfies [string, string],
        ]
      : []),
    ...(materials.length
      ? [['Mekân malzemeleri', materials.join(' · ')] satisfies [string, string]]
      : []),
    ...(room.partitions?.length
      ? [
          [
            'Bölme duvarları',
            room.partitions
              .map(
                (wall, i) =>
                  `${i + 1}. duvar · ${Math.hypot(wall.bx - wall.ax, wall.bz - wall.az)} × ${wall.height} × ${wall.thickness} cm · (${wall.ax}, ${wall.az}) → (${wall.bx}, ${wall.bz})`,
              )
              .join('\n'),
          ] satisfies [string, string],
        ]
      : []),
    ...(room.objects.some((o) => o.visible !== false)
      ? [
          [
            'Mekân nesneleri',
            room.objects
              .filter((o) => o.visible !== false)
              .map(
                (o, i) =>
                  `${i + 1}. ${catalogProduct(o.product)?.name ?? objectNames[o.kind]} · ${o.w} × ${o.h} × ${o.d} cm · X ${o.x}, Z ${o.z}, yerden ${o.y} cm · ${o.rotation}°`,
              )
              .join('\n'),
          ] satisfies [string, string],
        ]
      : []),
  ]
}
