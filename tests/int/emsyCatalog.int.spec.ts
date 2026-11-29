import { describe, expect, it } from 'vitest'
import { catalog, applyCatalogMaterial } from '@/lib/configurator/catalog'
import { defaultConfig, encode, decode } from '@/lib/configurator/config'

describe('EMSY face references', () => {
  const fronts = catalog.filter((product) => product.brand === 'EMSY')
  it('preserves every public gallery entry, including repeated source codes', () => {
    expect(fronts).toHaveLength(221)
    for (const [series, count] of [
      ['1000', 59],
      ['2000', 125],
      ['3000', 18],
      ['4000', 19],
    ] as const)
      expect(fronts.filter((product) => product.series === `${series} Serisi`)).toHaveLength(count)
    expect(new Set(fronts.map((product) => product.id)).size).toBe(221)
    expect(fronts.filter((product) => product.sourceCode === '1056')).toHaveLength(2)
    for (const product of fronts) {
      expect(product.sourceUrl).toMatch(/^https:\/\/www\.emsykapak\.com\.tr\//)
      expect(product.texture).toMatch(/^\/material-catalog\/emsy\//)
      expect(product.models).toBeUndefined()
      expect(product.width).toBeUndefined()
      expect(product.finish).toBeUndefined()
    }
  })
  it.each(['mutfak', 'gardirop', 'portmanto', 'banyo', 'tv', 'ozel'] as const)(
    'keeps the selected paint and specification through a %s share round-trip',
    (kind) => {
      const config = defaultConfig(kind)
      config.o.ral = '#2d5546'
      const before = structuredClone(config.o)
      const product = fronts[0]
      applyCatalogMaterial(config, product, 'front')
      expect(config.o).toEqual({ ...before, km: 'duz' })
      expect(decode(encode(config)).studio?.front).toBe(product.id)
      expect(decode(encode(config)).o.ral).toBe('#2d5546')
    },
  )
})
