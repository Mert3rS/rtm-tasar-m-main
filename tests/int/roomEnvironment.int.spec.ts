import { describe, expect, it } from 'vitest'
import { configSchema, defaultConfig, decode, encode, products } from '@/lib/configurator/config'
import {
  addRoomObject,
  ensureRoom,
  roomBounds,
  roomChecks,
  snapPosition,
} from '@/lib/configurator/workspace'
import {
  defaultRoomEnvironment,
  environmentFor,
  roomPaints,
  wallOpenings,
} from '@/lib/configurator/roomEnvironment'
import { applyCatalogMaterial, catalog } from '@/lib/configurator/catalog'
import { cutParts, outputUnits } from '@/lib/configurator/workspaceOutputs'
import { workspaceDetails } from '@/lib/configurator/workspaceDetails'

describe('Room alignment and environment', () => {
  it('keeps legacy links unchanged when reading presentation defaults', () => {
    const c = defaultConfig(),
      before = encode(c)
    expect(environmentFor(c).light).toBe('day')
    expect(encode(c)).toBe(before)
    expect(c.studio).toBeUndefined()
  })
  it.each(['left', 'right'] as const)(
    'anchors the %s L wall exactly to the actual return cabinet back',
    (layout) => {
      const c = defaultConfig('mutfak')
      if (!c.k) throw new Error('Missing kitchen')
      c.k.layout = layout
      const bounds = roomBounds(c),
        units = outputUnits(c)
      const returns = units.filter((u) => u.name.startsWith('Dönüş') && u.y < c.d.h)
      expect(returns.length).toBeGreaterThan(0)
      for (const unit of returns) {
        const edge = layout === 'left' ? unit.x - unit.depth / 2 : unit.x + unit.depth / 2
        expect(edge).toBeCloseTo(layout === 'left' ? bounds.left : bounds.right, 8)
      }
      for (const unit of units.filter((u) => u.rotation === 0))
        expect(unit.z - unit.depth / 2).toBeCloseTo(bounds.back, 8)
    },
  )
  it.each(products)(
    'round-trips all environment settings for %s without changing furniture cuts',
    (product) => {
      const c = defaultConfig(product),
        before = cutParts(c)
      ensureRoom(c).environment = {
        ...structuredClone(defaultRoomEnvironment),
        light: 'night',
        kelvin: 2700,
        fixtures: ['recessed', 'track', 'pendant', 'underCabinet'],
        ceiling: 'tray',
        closeUpper: true,
        wallPaint: '#2d5546',
        accentWall: 'right',
        accentPaint: '#d7d5cb',
        doorWood: 'walnut',
        curtain: 'sheer',
        decor: true,
      }
      expect(configSchema.safeParse(c).success).toBe(true)
      expect(decode('#c=' + encode(c))).toEqual(c)
      expect(cutParts(c)).toEqual(before)
      expect(workspaceDetails(c).find(([label]) => label === 'Ortam sunumu')?.[1]).toContain(
        '2700 K',
      )
    },
  )
  it('rejects unsafe colours, duplicate fixtures, unknown properties and invalid colour temperatures', () => {
    const c = defaultConfig()
    const env = (ensureRoom(c).environment = structuredClone(defaultRoomEnvironment))
    for (const patch of [
      { wallPaint: 'url(https://example.com)' },
      { kelvin: 99999 },
      { fixtures: ['track', 'track'] },
      { script: 'arbitrary' },
    ]) {
      const invalid = { ...c, studio: { ...c.studio, environment: { ...env, ...patch } } }
      expect(configSchema.safeParse(invalid).success).toBe(false)
    }
  })
  it('snaps window and door frames flush to their walls and creates matching openings', () => {
    const c = defaultConfig('mutfak')
    if (!c.k) throw new Error('Missing kitchen')
    c.k.layout = 'left'
    const window = addRoomObject(c, 'window'),
      door = addRoomObject(c, 'door')
    const b = roomBounds(c),
      r = ensureRoom(c)
    const win = r.objects.find((o) => o.id === window),
      leaf = r.objects.find((o) => o.id === door)
    if (!win || !leaf) throw new Error('Missing opening')
    expect(win.x + win.d / 2).toBeCloseTo(b.right)
    expect(leaf.x - leaf.d / 2).toBeCloseTo(b.left)
    expect(wallOpenings(c, 'right')).toHaveLength(1)
    expect(wallOpenings(c, 'left')).toHaveLength(1)
    expect(wallOpenings(c, 'right')[0].width).toBeCloseTo(win.w)
    Object.assign(win, snapPosition(c, win, b.centerX, b.centerZ))
    expect(wallOpenings(c, 'right')).toHaveLength(0)
  })
  it('uses shifted L-room boundaries for furniture placement', () => {
    const c = defaultConfig('mutfak')
    if (!c.k) throw new Error('Missing kitchen')
    c.k.layout = 'right'
    const id = addRoomObject(c, 'table'),
      o = ensureRoom(c).objects.find((item) => item.id === id)
    if (!o) throw new Error('Missing table')
    const b = roomBounds(c),
      p = snapPosition(c, o, -9999, 9999)
    expect(p.x - o.w / 2).toBeCloseTo(b.left)
    expect(p.z + o.d / 2).toBeCloseTo(b.front)
    expect(configSchema.safeParse(c).success).toBe(true)
  })
  it('avoids an L return when finding space for a new table', () => {
    const c = defaultConfig('mutfak')
    if (!c.k) throw new Error('Missing kitchen')
    c.k.layout = 'left'
    addRoomObject(c, 'table')
    expect(roomChecks(c).some((message) => message.includes('ana dolap'))).toBe(false)
    const table = ensureRoom(c).objects[0]
    table.x = -(c.d.w - c.d.d) / 2
    table.z = 120
    expect(roomChecks(c).some((message) => message.includes('ana dolap'))).toBe(true)
  })
  it('wall tiles replace a selected paint while retaining other room settings', () => {
    const c = defaultConfig(),
      room = ensureRoom(c),
      tile = catalog.find((p) => p.category === 'ceramic')
    if (!tile) throw new Error('Missing tile')
    room.environment = {
      ...structuredClone(defaultRoomEnvironment),
      wallPaint: '#2d5546',
      kelvin: 2700,
    }
    applyCatalogMaterial(c, tile, 'wall')
    expect(room.wall).toBe(tile.id)
    expect(room.environment.wallPaint).toBeNull()
    expect(room.environment.kelvin).toBe(2700)
  })
  it('has 53 approved, distinct paint samples with valid colour values', () => {
    expect(roomPaints).toHaveLength(53)
    expect(new Set(roomPaints.map((p) => p.code)).size).toBe(53)
    expect(roomPaints.every((p) => /^#[a-f\d]{6}$/i.test(p.hex))).toBe(true)
    expect(roomPaints.find((p) => p.code === '6028')?.hex).toBe('#2d5546')
  })
})
