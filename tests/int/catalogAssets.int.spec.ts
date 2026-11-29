import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { Box3, Matrix4, Vector3 } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import sharp from 'sharp'
import { catalog } from '@/lib/configurator/catalog'
import { modelFit } from '@/lib/configurator/modelFit'

describe('Authorized local catalog assets', () => {
  it('decodes every catalog thumbnail and texture as a real raster image', async () => {
    const files = new Set(
      catalog.flatMap((p) => [p.image, p.image2, p.texture].filter((s): s is string => !!s)),
    )
    for (const file of files) {
      const m = await sharp(path.resolve('public', file.slice(1))).metadata()
      expect(['webp', 'jpeg', 'png']).toContain(m.format)
      expect(m.width).toBeGreaterThan(0)
      expect(m.height).toBeGreaterThan(0)
    }
  }, 15000)
  it('has unique product identifiers and complete local assets', () => {
    expect(new Set(catalog.map((p) => p.id)).size).toBe(catalog.length)
    expect(catalog.filter((p) => p.category === 'ceramic')).toHaveLength(327)
    for (const p of catalog)
      for (const asset of [
        p.image,
        p.image2,
        p.texture,
        ...(p.models?.map((m) => m.url) ?? []),
      ].filter(Boolean)) {
        if (!asset) continue
        expect(asset.startsWith('/material-catalog/')).toBe(true)
        expect(existsSync(path.resolve('public', asset.slice(1)))).toBe(true)
      }
  })
  it('loads converted manufacturer meshes as standard finite GLB geometry', async () => {
    const loader = new GLTFLoader()
    for (const p of catalog)
      for (const model of p.models ?? []) {
        const buffer = readFileSync(path.resolve('public', model.url.slice(1)))
        const bytes = Uint8Array.from(buffer)
        const gltf = await loader.parseAsync(bytes.buffer, '')
        const bounds = new Box3().setFromObject(gltf.scene)
        const size = bounds.getSize(new Vector3())
        expect(
          [size.x, size.y, size.z].every((n) => Number.isFinite(n) && n > 0.01 && n < 10),
          model.url,
        ).toBe(true)
        for (const dimensions of [
          { w: model.width, h: model.height ?? p.height ?? 80, d: p.depth ?? 45 },
          { w: 400, h: 350, d: 300 },
        ]) {
          const fitted = modelFit(bounds, dimensions)
          const transform = new Matrix4()
            .makeScale(...fitted.scale)
            .multiply(new Matrix4().makeTranslation(...fitted.position))
          const actual = bounds.clone().applyMatrix4(transform)
          const actualSize = actual.getSize(new Vector3())
          expect(actual.min.y, model.url).toBeCloseTo(0, 6)
          expect(actual.getCenter(new Vector3()).x, model.url).toBeCloseTo(0, 6)
          expect(actual.getCenter(new Vector3()).z, model.url).toBeCloseTo(0, 6)
          expect(actualSize.x, model.url).toBeCloseTo(dimensions.w / 100, 6)
          expect(actualSize.y, model.url).toBeCloseTo(dimensions.h / 100, 6)
          expect(actualSize.z, model.url).toBeCloseTo(dimensions.d / 100, 6)
        }
      }
  })
})
