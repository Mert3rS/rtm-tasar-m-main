import { describe, expect, it } from 'vitest'
import {
  colorHex,
  configSchema,
  defaultConfig,
  decode,
  encode,
  finishColorName,
  palette,
  ralColors,
} from '@/lib/configurator/config'
import { roomPaints } from '@/lib/configurator/roomEnvironment'
import { designDetails } from '@/lib/configurator/summary'

describe('Approved finish palette', () => {
  it('uses every approved swatch exactly and retains its name through a share link', () => {
    for (const paint of roomPaints) {
      const c = defaultConfig('mutfak')
      c.o.ral = paint.hex
      expect(configSchema.safeParse(c).success).toBe(true)
      const restored = decode('#c=' + encode(c))
      expect(colorHex(restored.o)).toBe(paint.hex)
      expect(finishColorName(restored.o)).toBe(`RAL ${paint.code} ${paint.name}`)
      expect(designDetails(restored).find(([label]) => label === 'Kapak ve renk')?.[1]).toContain(
        `RAL ${paint.code}`,
      )
    }
  })
  it('recognizes all 53 RAL codes in the existing manual input', () => {
    for (const paint of roomPaints) {
      const c = defaultConfig()
      c.o.ral = `RAL ${paint.code}`
      expect(ralColors[paint.code]).toMatch(/^#[a-f\d]{6}$/i)
      expect(colorHex(c.o)).toBe(ralColors[paint.code])
      expect(finishColorName(c.o)).toBe(`RAL ${paint.code} ${paint.name}`)
    }
  })
  it('preserves legacy colour values and custom HEX selections', () => {
    const c = defaultConfig()
    expect(finishColorName(c.o)).toBe(palette[c.o.renk].name)
    c.o.ral = 'RAL 1019'
    expect(colorHex(c.o)).toBe('#a49582')
    c.o.ral = '#012345'
    expect(colorHex(c.o)).toBe('#012345')
    expect(finishColorName(c.o)).toBe('#012345')
  })
})
