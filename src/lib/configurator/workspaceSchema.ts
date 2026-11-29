import { z } from 'zod'

export const MAX_ROOM_SIZE = 900
export const MAX_ROOM_HEIGHT = 720

const code = z.string().regex(/^[\w-]{1,80}$/)
const paint = z.string().regex(/^#[a-f\d]{6}$/i)
export const roomEnvironmentSchema = z
  .object({
    light: z.enum(['day', 'night']),
    kelvin: z.union([z.literal(2700), z.literal(4000), z.literal(6000)]),
    fixtures: z
      .array(z.enum(['recessed', 'track', 'pendant', 'underCabinet']))
      .max(4)
      .refine(
        (items) => new Set(items).size === items.length,
        'Aydınlatma seçenekleri tekil olmalı.',
      ),
    ceiling: z.enum(['flat', 'tray', 'cornice']),
    closeUpper: z.boolean(),
    wallPaint: paint.nullable(),
    accentWall: z.enum(['none', 'back', 'left', 'right', 'front']),
    accentPaint: paint,
    doorPaint: paint,
    doorWood: z.enum(['none', 'light', 'natural', 'walnut', 'smoked']),
    curtain: z.enum(['none', 'roller', 'sheer']),
    decor: z.boolean(),
  })
  .strict()
export type RoomEnvironment = z.infer<typeof roomEnvironmentSchema>
export const objectKinds = [
  'base',
  'wallCabinet',
  'tall',
  'island',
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
  'cabinetProduct',
  'toilet',
  'shower',
  'bath',
  'towelRadiator',
  'vent',
] as const
export const objectNames: Record<(typeof objectKinds)[number], string> = {
  base: 'Alt modül',
  wallCabinet: 'Üst modül',
  tall: 'Boy dolabı',
  island: 'Ada',
  fridge: 'Buzdolabı',
  table: 'Yemek masası',
  column: 'Kolon',
  beam: 'Kiriş',
  niche: 'Niş',
  window: 'Pencere',
  door: 'Kapı',
  water: 'Su bağlantısı',
  drain: 'Gider',
  gas: 'Doğalgaz',
  outlet: 'Priz',
  cabinetProduct: 'Katalog dolabı',
  toilet: 'Klozet',
  shower: 'Duşakabin',
  bath: 'Küvet',
  towelRadiator: 'Havlupan',
  vent: 'Havalandırma',
}
export const workspaceObjectSchema = z
  .object({
    id: z.string().uuid(),
    kind: z.enum(objectKinds),
    product: code.optional(),
    visible: z.boolean().optional(),
    surface: z.enum(['mat', 'glossy']).optional(),
    color: z
      .string()
      .regex(/^#[a-f\d]{6}$/i)
      .optional(),
    x: z.number().finite().min(-900).max(900),
    z: z.number().finite().min(-100).max(900),
    y: z.number().finite().min(0).max(350),
    rotation: z.number().finite().min(0).max(359),
    w: z.number().finite().min(1).max(400),
    h: z.number().finite().min(1).max(350),
    d: z.number().finite().min(3).max(300),
  })
  .strict()
  .refine(
    (object) => object.h >= 5 || object.kind === 'toilet',
    'Bu öğenin yüksekliği en az 5 cm olmalı.',
  )
export const roomPartitionSchema = z
  .object({
    id: z.string().uuid(),
    ax: z.number().finite().min(0).max(900),
    az: z.number().finite().min(0).max(900),
    bx: z.number().finite().min(0).max(900),
    bz: z.number().finite().min(0).max(900),
    thickness: z.number().finite().min(5).max(30),
    height: z.number().finite().min(40).max(MAX_ROOM_HEIGHT),
  })
  .strict()
  .refine(
    (wall) =>
      (wall.ax === wall.bx || wall.az === wall.bz) &&
      Math.hypot(wall.bx - wall.ax, wall.bz - wall.az) >= 10,
    'Bölme duvarı yatay veya dikey ve en az 10 cm olmalı.',
  )
export type RoomPartition = z.infer<typeof roomPartitionSchema>
export const workspaceSchema = z
  .object({
    width: z.number().finite().min(100).max(MAX_ROOM_SIZE),
    depth: z.number().finite().min(100).max(MAX_ROOM_SIZE),
    height: z.number().finite().min(240).max(MAX_ROOM_HEIGHT),
    grid: z.number().int().min(1).max(20),
    floor: code.optional(),
    wall: code.optional(),
    backsplash: code.optional(),
    countertop: code.optional(),
    front: code.optional(),
    environment: roomEnvironmentSchema.optional(),
    objects: z.array(workspaceObjectSchema).max(32),
    partitions: z.array(roomPartitionSchema).max(16).optional(),
  })
  .strict()
  .superRefine((room, ctx) => {
    if (new Set(room.objects.map((o) => o.id)).size !== room.objects.length)
      ctx.addIssue({ code: 'custom', message: 'Mekân öğelerinin kimlikleri benzersiz olmalı.' })
    const walls = room.partitions ?? []
    if (new Set(walls.map((w) => w.id)).size !== walls.length)
      ctx.addIssue({ code: 'custom', message: 'Bölme duvarı kimlikleri benzersiz olmalı.' })
    for (const w of walls)
      if (
        Math.max(w.ax, w.bx) > room.width ||
        Math.max(w.az, w.bz) > room.depth ||
        w.height > room.height
      )
        ctx.addIssue({ code: 'custom', message: 'Bölme duvarı oda sınırlarını aşıyor.' })
    for (const o of room.objects) {
      const angle = (o.rotation * Math.PI) / 180
      const width = Math.abs(Math.cos(angle)) * o.w + Math.abs(Math.sin(angle)) * o.d
      const depth = Math.abs(Math.sin(angle)) * o.w + Math.abs(Math.cos(angle)) * o.d
      if (width > room.width + 0.001 || depth > room.depth + 0.001 || o.y + o.h > room.height)
        ctx.addIssue({ code: 'custom', message: 'Mekân öğesi oda ölçülerinin dışında.' })
    }
  })
export type Workspace = z.infer<typeof workspaceSchema>
export type WorkspaceObject = z.infer<typeof workspaceObjectSchema>
export type CameraView = 'general' | 'top' | 'left' | 'right' | 'ceiling'
