import { describe, expect, it } from 'vitest'
import { defaultConfig, products } from '@/lib/configurator/config'
import { finishParts } from '@/lib/configurator/manufacturing'
import { cutCsv, cutParts } from '@/lib/configurator/workspaceOutputs'
import { wardrobeSlidingPanels } from '@/lib/configurator/wardrobe'

describe('Manufacturing preparation', () => {
  it('uses actual configured drawer heights and the preview front clearance', () => {
    const c = defaultConfig('mutfak'),
      rows = finishParts(c).filter((p) => p.module === 'Alt dolaplar 1' && p.part === 'Çekmece önü')
    expect(rows).toHaveLength(c.r.main.g[0].h.length)
    expect(rows.map((p) => p.height)).toEqual(c.r.main.g[0].h.map((h) => h * 10 - 4))
    expect(rows.every((p) => p.width === c.r.main.w[0] * 10 - 4 && p.hinge === 'Ray')).toBe(true)
  })
  it('records paired hinge directions and independent loft fronts', () => {
    const c = defaultConfig('gardirop'),
      rows = finishParts(c)
    expect(rows.some((p) => p.hinge === 'Sağ')).toBe(true)
    expect(rows.some((p) => p.hinge === 'Sol')).toBe(true)
    expect(rows.some((p) => p.module.startsWith('Üst depolama'))).toBe(true)
    expect(cutCsv(c)).toContain('Açılım / menteşe yönü')
  })
  it('uses overlapping sliding-panel widths instead of bay widths', () => {
    const c = defaultConfig('gardirop')
    c.o.acilim = 'surgulu'
    const expected = wardrobeSlidingPanels(c),
      parts = finishParts(c).filter((p) => p.hinge === 'Sürgülü')
    expect(parts).toHaveLength(expected.length)
    expect(parts.map((p) => p.width)).toEqual(
      expected.map((p) => Math.round((p.width * 1000 - 4) * 10) / 10),
    )
  })
  it.each(products)('never emits negative or non-finite panels for %s', (product) => {
    const parts = cutParts(defaultConfig(product))
    expect(
      parts.every((p) =>
        [p.width, p.height, p.thickness, p.quantity].every((n) => Number.isFinite(n) && n > 0),
      ),
    ).toBe(true)
  })
})
