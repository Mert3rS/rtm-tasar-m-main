import { z } from 'zod'
import data from './catalog-data.json'
import emsyData from './emsy-catalog.json'
import type { Config } from './config'
import { ensureRoom, addRoomObject } from './workspace'
import type { WorkspaceObject } from './workspaceSchema'

const localAsset = z
  .string()
  .regex(/^\/material-catalog\/[\w/.-]+$/)
  .refine((s) => !s.includes('..'))
const productSchema = z.object({
  id: z.string(),
  category: z.enum(['ceramic', 'cabinet', 'toilet', 'front', 'countertop', 'module']),
  name: z.string(),
  brand: z.string(),
  series: z.string(),
  width: z.number().optional(),
  height: z.number().optional(),
  depth: z.number().optional(),
  dimensions: z.string().optional(),
  widths: z.array(z.number()).optional(),
  colors: z.array(z.string()).optional(),
  finish: z.string().optional(),
  appearance: z.string().optional(),
  thickness: z.number().optional(),
  color: z.string().optional(),
  form: z.string().optional(),
  image: localAsset.optional(),
  image2: localAsset.optional(),
  texture: localAsset.optional(),
  models: z
    .array(z.object({ width: z.number(), height: z.number().optional(), url: localAsset }))
    .optional(),
  description: z.string().optional(),
  features: z.array(z.string()).optional(),
  auxiliary: z.boolean().optional(),
  slab: z.boolean().optional(),
  faces: z.number().optional(),
  moduleType: z.string().optional(),
  frontLayout: z.string().optional(),
  sourceCode: z.string().optional(),
  sourceUrl: z.string().url().startsWith('https://www.emsykapak.com.tr/').optional(),
})
export type CatalogProduct = z.infer<typeof productSchema>
export const catalog = z.array(productSchema).parse([...emsyData, ...data])
const index = new Map(catalog.map((p) => [p.id, p]))
export const catalogProduct = (id?: string) => (id ? index.get(id) : undefined)
export type MaterialTarget = 'floor' | 'wall' | 'backsplash' | 'countertop' | 'front'
export function applyCatalogMaterial(c: Config, product: CatalogProduct, target: MaterialTarget) {
  if (product.category === 'front' && target !== 'front')
    throw new Error('Kapak malzemesi için kapak yüzeyini seçin.')
  if (product.category === 'countertop' && target !== 'countertop')
    throw new Error('Tezgâh malzemesi için tezgâh yüzeyini seçin.')
  ensureRoom(c)[target] = product.id
  if (target === 'front' && product.brand === 'EMSY') {
    // Preserve the user's paint and material specification. The gallery only
    // establishes the face design, not material, finish or production dimensions.
    c.o.km = 'duz'
    return
  }
  if (target === 'wall' && c.studio?.environment) c.studio.environment.wallPaint = null
  if (target === 'countertop') {
    c.o.tezgah =
      product.category === 'ceramic' ||
      product.series.includes('Sinter') ||
      product.series.includes('Porselen plaka')
        ? 'porselen'
        : product.series.includes('Granit')
          ? 'granit'
          : product.series.includes('ahşap')
            ? 'masif'
            : product.series === 'Laminat'
              ? 'laminat'
              : 'kuvars'
  }
  if (target === 'front') {
    c.o.km = product.form === 'cerceve' || product.form === 'cerceveli' ? 'cerceveli' : 'duz'
    c.o.malz = product.name.includes('Akrilik')
      ? 'Akrilik'
      : product.series === 'Ahşap'
        ? 'Ahşap kaplama'
        : product.name.includes('Gloss')
          ? 'High gloss'
          : 'MDF boyalı'
    c.o.yuzey =
      product.finish?.includes('parlak') || product.finish === 'Parlak'
        ? 'Parlak'
        : product.series === 'Ahşap'
          ? 'Dokulu'
          : 'Mat'
    if (product.series === 'Ahşap') {
      c.o.renk = 'mese'
      c.o.ral = ''
    }
  }
}
export function productObjectKind(p: CatalogProduct): WorkspaceObject['kind'] {
  if (p.category === 'toilet') return 'toilet'
  if (p.category === 'cabinet') return 'cabinetProduct'
  if (p.moduleType?.startsWith('BUZ')) return 'fridge'
  if (p.series === 'Boy dolaplar') return 'tall'
  return p.series === 'Üst dolaplar' ? 'wallCabinet' : p.series === 'Ada' ? 'island' : 'base'
}
export function placeCatalogProduct(
  c: Config,
  p: CatalogProduct,
  width?: number,
  position?: { x: number; z: number },
) {
  if (!['module', 'cabinet', 'toilet'].includes(p.category))
    throw new Error('Bu kayıt bir mekân öğesi değil.')
  const model = p.models?.reduce((best, next) =>
    Math.abs(next.width - (width ?? p.width ?? 80)) <
    Math.abs(best.width - (width ?? p.width ?? 80))
      ? next
      : best,
  )
  return addRoomObject(
    c,
    productObjectKind(p),
    { id: p.id, width: width ?? p.width, height: model?.height ?? p.height, depth: p.depth },
    position,
  )
}
/** Screen approximations from named material families, never a manufacturer colour guarantee. */
export function catalogColor(name: string) {
  const value = name.toLocaleLowerCase('tr-TR')
  const tones: [string, string][] = [
    ['beyaz', '#eeeae3'],
    ['antrasit', '#45484c'],
    ['siyah', '#232427'],
    ['kaşmir', '#d9cbb5'],
    ['vizon', '#9c8e80'],
    ['gri', '#989b9b'],
    ['lacivert', '#25334f'],
    ['yeşil', '#6c7c67'],
    ['pudra', '#d3b3ad'],
    ['kırmızı', '#a43f3b'],
    ['meşe', '#b98c5e'],
    ['navaro', '#b98c5e'],
    ['legnano', '#956d46'],
    ['budva', '#aa8c65'],
    ['çöl', '#c6b399'],
  ]
  return tones.find(([key]) => value.includes(key))?.[1] ?? '#d9cbb5'
}
