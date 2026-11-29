import type { Config } from './config'
import { roomBounds, roomFor } from './workspace'
import type { RoomEnvironment } from './workspaceSchema'
import colorData from './room-colors.json'

/** Approved source swatches; screen approximations, rather than certified physical samples. */
export const roomPaintGroups = colorData
export const roomPaints = colorData.flatMap((group) => group.colors)
export const defaultRoomEnvironment: RoomEnvironment = {
  light: 'day',
  kelvin: 4000,
  fixtures: ['recessed'],
  ceiling: 'flat',
  closeUpper: false,
  wallPaint: null,
  accentWall: 'none',
  accentPaint: '#2d5546',
  doorPaint: '#d7d5cb',
  doorWood: 'none',
  curtain: 'none',
  decor: false,
}
export function environmentFor(c: Config): RoomEnvironment {
  return c.studio?.environment ?? defaultRoomEnvironment
}
export const kelvinColors = { 2700: '#ffd5a0', 4000: '#fff1dd', 6000: '#dae6ff' } as const
export const woodFinishes = [
  { value: 'light', label: 'Açık meşe', hex: '#c6a47a' },
  { value: 'natural', label: 'Doğal meşe', hex: '#b48a5b' },
  { value: 'walnut', label: 'Ceviz', hex: '#75513c' },
  { value: 'smoked', label: 'Füme meşe', hex: '#51453c' },
] as const
export function paintName(hex: string | null) {
  const paint = roomPaints.find((p) => p.hex.toLowerCase() === hex?.toLowerCase())
  return paint ? `RAL ${paint.code} ${paint.name}` : (hex?.toUpperCase() ?? 'Tema rengi')
}
export type WallSide = 'back' | 'left' | 'right' | 'front'
export type WallOpening = { x: number; y: number; width: number; height: number }
/** Opening coordinates in centimetres along each inward-facing wall. */
export function wallOpenings(c: Config, side: WallSide): WallOpening[] {
  const b = roomBounds(c),
    room = roomFor(c)
  const width = side === 'back' || side === 'front' ? room.width : room.depth
  return room.objects.flatMap((o) => {
    if (o.visible === false) return []
    if (o.kind !== 'window' && o.kind !== 'door') return []
    const alongX = Math.round(o.rotation / 90) % 2 === 0
    const near =
      side === 'back'
        ? alongX && Math.abs(o.z - o.d / 2 - b.back) < 2
        : side === 'front'
          ? alongX && Math.abs(o.z + o.d / 2 - b.front) < 2
          : side === 'left'
            ? !alongX && Math.abs(o.x - o.d / 2 - b.left) < 2
            : !alongX && Math.abs(o.x + o.d / 2 - b.right) < 2
    if (!near) return []
    const center =
      side === 'back'
        ? o.x - b.left
        : side === 'front'
          ? b.right - o.x
          : side === 'left'
            ? b.front - o.z
            : o.z - b.back
    const x = Math.max(0.1, center - o.w / 2),
      y = Math.max(0.1, o.y)
    const right = Math.min(width - 0.1, center + o.w / 2),
      top = Math.min(room.height - 0.1, o.y + o.h)
    return right > x && top > y ? [{ x, y, width: right - x, height: top - y }] : []
  })
}
