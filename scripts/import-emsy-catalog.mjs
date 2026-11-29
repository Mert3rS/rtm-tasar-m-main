import { createHash } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'

// Read only the public gallery's JSON; never execute the source website's scripts.
const origin = 'https://www.emsykapak.com.tr/'
const sources = [
  ['1000', '1000-Serisi-Kapaklar/'],
  ['2000', '2000-Serisi-Kapaklar/'],
  ['3000', '3000-Serisi-Kapakmodelleri/'],
  ['4000', '4000-Serisi/'],
]
const directory = path.resolve('public/material-catalog/emsy')
await mkdir(directory, { recursive: true })

async function fetchPublic(url) {
  const parsed = new URL(url, origin)
  if (parsed.origin !== new URL(origin).origin || parsed.username || parsed.password)
    throw new Error('Unexpected catalog origin')
  const response = await fetch(parsed, { signal: AbortSignal.timeout(30000), redirect: 'error' })
  if (!response.ok) throw new Error(`Catalog request failed: ${response.status}`)
  return response
}

const products = []
const provenance = []
for (const [series, page] of sources) {
  const html = await (await fetchPublic(new URL(page, origin))).text()
  const galleries = [...html.matchAll(/new GalleryLib\((\{[^\n]+\})\);/g)].map((match) =>
    JSON.parse(match[1]),
  )
  const images = galleries.flatMap((gallery) => gallery.images)
  if (!images.length) throw new Error(`No public gallery found for ${series}`)
  for (const image of images) {
    const code = image.title.trim()
    if (
      !/^\d{4,5}(?: BOY)?$/.test(code) ||
      !/^gallery_gen\/[\w.-]+\.(jpg|png|webp)(?:\?|$)/.test(image.src)
    )
      throw new Error(`Unexpected gallery entry in ${series}`)
    const source = new URL(image.src, origin)
    source.search = ''
    const hash = createHash('sha256').update(source.pathname).digest('hex').slice(0, 8)
    const id = `emsy-${code.toLowerCase().replaceAll(' ', '-')}-${hash}`
    const filename = `${id}.webp`
    const file = path.join(directory, filename)
    let bytes
    try {
      bytes = await readFile(file)
      await sharp(bytes).metadata()
    } catch {
      const response = await fetchPublic(source)
      const input = Buffer.from(await response.arrayBuffer())
      if (input.length > 15 * 1024 * 1024) throw new Error('Catalog image too large')
      bytes = await sharp(input, { limitInputPixels: 20000000 })
        .resize({ width: 640, withoutEnlargement: true })
        .webp({ quality: 86 })
        .toBuffer()
      await writeFile(file, bytes)
    }
    // Neutral photographic shading is tinted by the chosen paint in the scene.
    // This is a face reference, not manufacturer geometry or a machining map.
    const textureFile = `${id}-face.webp`
    await sharp(bytes)
      .grayscale()
      .linear(1.17)
      .webp({ quality: 88 })
      .toFile(path.join(directory, textureFile))
    products.push({
      id,
      category: 'front',
      name: `EMSY ${code}`,
      brand: 'EMSY',
      series: `${series} Serisi`,
      sourceCode: code,
      sourceUrl: new URL(page, origin).href,
      image: `/material-catalog/emsy/${filename}`,
      texture: `/material-catalog/emsy/${textureFile}`,
      description:
        'Üreticinin kapak görselinden yüzey önizlemesi. Desen seçilen ölçüye uyarlanır; renk ve profil, fiziksel numuneyle doğrulanır.',
    })
    provenance.push({
      id,
      code,
      series,
      source: source.href,
      sha256: createHash('sha256').update(bytes).digest('hex'),
    })
  }
  console.log(`${series}: ${images.length} public gallery records imported`)
}
if (new Set(products.map((product) => product.id)).size !== products.length)
  throw new Error('Duplicate source image identifiers')
// Commit the manifest only after every asset has been downloaded and decoded.
const manifest = path.resolve('src/lib/configurator/emsy-catalog.json')
await writeFile(`${manifest}.tmp`, JSON.stringify(products, null, 2) + '\n')
await rename(`${manifest}.tmp`, manifest)
await writeFile(
  path.join(directory, 'provenance.json'),
  JSON.stringify(
    {
      origin,
      importedAt: new Date().toISOString(),
      records: provenance,
    },
    null,
    2,
  ) + '\n',
)
console.log(`${products.length} EMSY records ready; existing catalog untouched`)
