/** Imports approved public product data/assets only. Never executes source JavaScript.
 * Run manually with pnpm exec node scripts/import-authorized-catalog.mjs.
 * Re-running preserves existing asset files; failures abort instead of leaving a partial manifest.
 */
import ts from 'typescript'
import { request } from '@playwright/test'
import { mkdir, writeFile, stat } from 'node:fs/promises'
import path from 'node:path'
import { gunzipSync } from 'node:zlib'

const source = 'https://mekanprova.com/'
const destination = path.resolve('public/material-catalog')
await mkdir(destination, { recursive: true })
const client = await request.newContext()
const values = new Map()
function literal(node) {
  if (ts.isStringLiteral(node) || ts.isNumericLiteral(node))
    return ts.isNumericLiteral(node) ? Number(node.text) : node.text
  if (node.kind === ts.SyntaxKind.TrueKeyword) return true
  if (node.kind === ts.SyntaxKind.FalseKeyword) return false
  if (node.kind === ts.SyntaxKind.NullKeyword) return null
  if (ts.isPrefixUnaryExpression(node) && node.operator === ts.SyntaxKind.MinusToken)
    return -literal(node.operand)
  if (ts.isArrayLiteralExpression(node)) return node.elements.map(literal)
  if (ts.isObjectLiteralExpression(node))
    return Object.fromEntries(
      node.properties.map((p) => {
        if (!ts.isPropertyAssignment(p)) throw new Error('Unsupported catalog property')
        return [p.name.text, literal(p.initializer)]
      }),
    )
  if (ts.isIdentifier(node) && values.has(node.text)) return values.get(node.text)
  if (ts.isPropertyAccessExpression(node)) {
    const object = literal(node.expression)
    if (object && Object.hasOwn(object, node.name.text)) return object[node.name.text]
  }
  if (ts.isCallExpression(node) && node.expression.getText() === 'R' && node.arguments.length === 1)
    return literal(node.arguments[0]).map((ad) => ({ ad, renk: null }))
  throw new Error('Nonliteral catalog expression: ' + node.getText().slice(0, 60))
}
const wanted = new Set([
  'URUNLER',
  'KLOZETLER',
  'DOLAPLAR',
  'MODELLER_3B',
  'GUNCEL',
  'KT_KAPAKLAR',
  'KT_RAL',
  'KT_TEZGAH_GENEL',
  'KT_NGSTONE',
  'MD',
  'MD_KATALOG',
  'MD_MODULLER',
])
for (const file of ['veri.js', 'urunler-ek.js', 'mutfak-katalog-veri.js', 'mutfak-dolap-veri.js']) {
  const response = await client.get(new URL('js/' + file, source).href)
  if (!response.ok()) throw new Error('Catalog source unavailable: ' + file)
  const ast = ts.createSourceFile(file, await response.text(), ts.ScriptTarget.Latest, true)
  function visit(node) {
    if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      wanted.has(node.name.text) &&
      node.initializer
    )
      values.set(node.name.text, literal(node.initializer))
    ts.forEachChild(node, visit)
  }
  visit(ast)
}
const cabinets = values.get('DOLAPLAR').filter((p) => p.marka !== 'Belinza')
for (const update of values.get('GUNCEL')) {
  const existing = cabinets.find((p) => p.kod === update.kod)
  if (existing) Object.assign(existing, update)
  else cabinets.push({ marka: 'Orka', ...update })
}
const jobs = new Map()
function asset(relative) {
  if (!relative) return undefined
  if (!/^assets\/[\w\-/.]+\.(?:webp|jpg|png)$/.test(relative) || relative.includes('..'))
    throw new Error('Unsafe asset path')
  const local = '/material-catalog/' + relative.replace(/^assets\//, '')
  jobs.set(local, relative)
  return local
}
const entries = []
for (const p of values.get('MD_KATALOG')) {
  const definition = values.get('MD_MODULLER').find((m) => m.k === p.mod)
  entries.push({
    id: 'module-' + p.id,
    category: 'module',
    name: p.ad,
    brand: '',
    series: { alt: 'Alt dolaplar', ust: 'Üst dolaplar', boy: 'Boy dolaplar', ada: 'Ada' }[p.grup],
    width: p.w || definition.v,
    widths: definition.g,
    height: definition.h || (p.grup === 'boy' ? 223 : p.grup === 'ust' ? 72 : 87),
    depth: p.grup === 'ust' ? 37 : p.grup === 'ada' ? 85 : 60,
    moduleType: p.mod,
    frontLayout: p.on || definition.onlar[0],
  })
}
for (const p of values.get('URUNLER'))
  entries.push({
    id: p.kod,
    category: 'ceramic',
    name: p.ad,
    brand: p.marka,
    series: p.seri,
    width: p.en,
    depth: p.boy,
    finish: p.yuzey,
    appearance: p.gorunum,
    thickness: p.mm,
    image: asset('assets/urun/' + p.kod + '.webp'),
    texture: asset('assets/yuz/' + p.kod + '/1.webp'),
    slab: !!p.plaka,
    faces: p.yuz,
  })
for (const [category, products] of [
  ['cabinet', cabinets],
  ['toilet', values.get('KLOZETLER')],
])
  for (const p of products)
    entries.push({
      id: p.kod,
      category,
      name: p.ad,
      brand: p.marka || '',
      series: p.seri || '',
      width: p.w || p.genislikler?.[0] || (category === 'toilet' ? 36 : 80),
      height: p.h || (category === 'toilet' ? 40 : 80),
      depth: p.d || (category === 'toilet' ? 54 : 45),
      dimensions: p.olcu,
      image: asset(p.gorsel),
      image2: asset(p.gorsel2),
      widths: p.genislikler,
      colors: p.renkler?.map((r) => r.ad),
      description: p.aciklama,
      features: p.ozellikler || [],
      auxiliary: !!p.yardimci,
    })
for (const p of values.get('KT_KAPAKLAR'))
  entries.push({
    id: p.kod,
    category: 'front',
    name: p.ad,
    brand: '',
    series: p.grup,
    finish: p.yuzey,
    form: p.form,
    description: p.malzeme,
    features: p.ozellikler,
    color: p.desen === 'ahsap' ? '#b98c5e' : p.desen === 'beton' ? '#8e9192' : '#eae7e1',
  })
for (const p of [...values.get('KT_TEZGAH_GENEL'), ...values.get('KT_NGSTONE')])
  entries.push({
    id: p.kod,
    category: 'countertop',
    name: p.ad,
    brand: p.marka || '',
    series: p.grup,
    color: p.hex,
    appearance: p.desen,
    thickness: p.kal[0] * 10,
    image: asset(p.kucuk || p.foto),
    texture: asset(p.foto),
    features: p.ozellikler,
  })
// The source builds its porcelain-slab countertop list dynamically from URUNLER.
// Import the full eligible slab range as countertop choices as well as floor tiles.
for (const p of values.get('URUNLER').filter((product) => product.plaka && product.mm >= 12))
  entries.push({
    id: 'countertop-' + p.kod,
    category: 'countertop',
    name: p.ad + ' · ' + p.yuzey,
    brand: p.marka || '',
    series: 'Porselen plaka · ' + p.seri,
    width: p.en,
    depth: p.boy,
    finish: p.yuzey,
    color: '#EAE7E1',
    appearance: 'foto',
    thickness: p.mm,
    image: asset('assets/urun/' + p.kod + '.webp'),
    texture: asset('assets/yuz/' + p.kod + '/1.webp'),
    features: [
      `${p.en} × ${p.boy} cm, ${p.mm} mm porselen plaka`,
      `${p.yuzey} yüzey`,
      'Tezgâh yüzeyinde kullanılabilir',
    ],
  })
// Download with bounded concurrency; source files are owned-origin relative paths.
let queue = [...jobs],
  downloaded = 0,
  bytes = 0
await Promise.all(
  Array.from({ length: 6 }, async () => {
    for (;;) {
      const job = queue.shift()
      if (!job) break
      const [local, remote] = job,
        file = path.join(destination, local.slice('/material-catalog/'.length))
      await mkdir(path.dirname(file), { recursive: true })
      try {
        await stat(file)
        continue
      } catch {
        /* first import */
      }
      const response = await client.get(new URL(remote, source).href, { timeout: 30000 })
      if (!response.ok()) throw new Error('Asset unavailable: ' + remote)
      const body = await response.body()
      if (body.length > 8 * 1024 * 1024) throw new Error('Asset too large')
      await writeFile(file, body)
      downloaded++
      bytes += body.length
    }
  }),
)

// Quantized source meshes -> standard GLB, one variant per group. Source axes: X, -depth, height (cm).
// No third party renderer/JavaScript is copied. Positions/normals are decoded into standard glTF.
function glb(buffer, group) {
  const headerLength = buffer.readUInt32LE(0)
  if (headerLength > 2 * 1024 * 1024) throw new Error('Invalid model header')
  const header = JSON.parse(buffer.subarray(4, 4 + headerLength).toString())
  const base = 4 + headerLength,
    chunks = [],
    views = [],
    accessors = [],
    meshes = [],
    nodes = []
  let offset = 0
  function add(data, componentType, type, count, bounds) {
    const padding = (4 - (offset % 4)) % 4
    if (padding) {
      chunks.push(Buffer.alloc(padding))
      offset += padding
    }
    const view = views.push({ buffer: 0, byteOffset: offset, byteLength: data.length }) - 1
    chunks.push(data)
    offset += data.length
    return accessors.push({ bufferView: view, componentType, type, count, ...bounds }) - 1
  }
  const materials = [
    {
      name: 'body',
      pbrMetallicRoughness: {
        baseColorFactor: [0.88, 0.86, 0.81, 1],
        metallicFactor: 0,
        roughnessFactor: 0.5,
      },
    },
    {
      name: 'ceramic',
      pbrMetallicRoughness: {
        baseColorFactor: [0.95, 0.95, 0.95, 1],
        metallicFactor: 0,
        roughnessFactor: 0.2,
      },
    },
    {
      name: 'metal',
      pbrMetallicRoughness: {
        baseColorFactor: [0.4, 0.43, 0.46, 1],
        metallicFactor: 0.85,
        roughnessFactor: 0.22,
      },
    },
    {
      name: 'mirror',
      pbrMetallicRoughness: {
        baseColorFactor: [0.86, 0.9, 0.92, 1],
        metallicFactor: 1,
        roughnessFactor: 0.06,
      },
    },
    {
      name: 'glass',
      alphaMode: 'BLEND',
      doubleSided: true,
      pbrMetallicRoughness: {
        baseColorFactor: [0.72, 0.78, 0.8, 0.32],
        metallicFactor: 0.1,
        roughnessFactor: 0.15,
      },
    },
  ]
  for (const o of header.objeler.filter((o) => o.g === group)) {
    if (o.nv > 1000000 || o.ni > 4000000) throw new Error('Oversize mesh')
    const positions = Buffer.alloc(o.nv * 12),
      normals = Buffer.alloc(o.nv * 12)
    const min = [Infinity, Infinity, Infinity],
      max = [-Infinity, -Infinity, -Infinity]
    for (let i = 0; i < o.nv; i++) {
      const xyz = [0, 1, 2].map(
        (j) => ((buffer.readInt16LE(base + o.po + (i * 3 + j) * 2) / 32767) * o.s + o.c[j]) / 100,
      )
      const n = [0, 1, 2].map((j) => buffer.readInt8(base + o.no + i * 3 + j) / 127)
      for (const [axis, value] of [xyz[0], xyz[2], -xyz[1]].entries()) {
        positions.writeFloatLE(value, (i * 3 + axis) * 4)
        min[axis] = Math.min(min[axis], value)
        max[axis] = Math.max(max[axis], value)
      }
      for (const [axis, value] of [n[0], n[2], -n[1]].entries())
        normals.writeFloatLE(value, (i * 3 + axis) * 4)
    }
    const size = o.it === 'u32' ? 4 : 2
    const indices = buffer.subarray(base + o.io, base + o.io + o.ni * size)
    const attributes = {
      POSITION: add(positions, 5126, 'VEC3', o.nv, { min, max }),
      NORMAL: add(normals, 5126, 'VEC3', o.nv),
    }
    meshes.push({
      name: o.ad,
      primitives: [
        {
          attributes,
          indices: add(indices, size === 4 ? 5125 : 5123, 'SCALAR', o.ni),
          material: /ayna|mirror/.test(o.rol)
            ? 3
            : /cam|glass/.test(o.rol)
              ? 4
              : /seramik|lavabo|klozet/.test(o.rol)
                ? 1
                : /metal|kulp|batarya/.test(o.rol)
                  ? 2
                  : 0,
        },
      ],
    })
    nodes.push({ mesh: meshes.length - 1, name: o.ad })
  }
  if (!nodes.length) throw new Error('Empty model group')
  const binary = Buffer.concat(chunks),
    document = {
      asset: { version: '2.0', generator: 'RTM approved catalog importer' },
      scene: 0,
      scenes: [{ nodes: nodes.map((_, i) => i) }],
      nodes,
      meshes,
      materials,
      accessors,
      bufferViews: views,
      buffers: [{ byteLength: binary.length }],
    }
  let json = Buffer.from(JSON.stringify(document))
  json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 32)])
  const bin = Buffer.concat([binary, Buffer.alloc((4 - (binary.length % 4)) % 4)])
  const result = Buffer.alloc(12 + 8 + json.length + 8 + bin.length)
  result.writeUInt32LE(0x46546c67, 0)
  result.writeUInt32LE(2, 4)
  result.writeUInt32LE(result.length, 8)
  result.writeUInt32LE(json.length, 12)
  result.writeUInt32LE(0x4e4f534a, 16)
  json.copy(result, 20)
  result.writeUInt32LE(bin.length, 20 + json.length)
  result.writeUInt32LE(0x004e4942, 24 + json.length)
  bin.copy(result, 28 + json.length)
  return result
}
await mkdir(path.join(destination, 'models'), { recursive: true })
const modelDefinitions = {
  ...values.get('MODELLER_3B'),
  'VTR-7703': { dosya: 'assets/model/klozet-yerden.bin.gz' },
}
for (const [id, model] of Object.entries(modelDefinitions)) {
  if (!/^[\w-]{1,80}$/.test(id) || !/^assets\/model\/[\w-]+\.bin\.gz$/.test(model.dosya))
    throw new Error('Unsafe model reference')
  const entry = entries.find((p) => p.id === id)
  if (!entry) continue
  const response = await client.get(new URL(model.dosya, source).href, { timeout: 30000 })
  if (!response.ok()) throw new Error('Model unavailable: ' + id)
  const data = gunzipSync(await response.body(), { maxOutputLength: 64 * 1024 * 1024 })
  const variants = model.dolaplar || { [entry.width]: model.yardimci ?? 0 }
  entry.models = []
  for (const [width, group] of Object.entries(variants)) {
    if (
      !Number.isFinite(Number(width)) ||
      Number(width) <= 0 ||
      Number(width) > 400 ||
      !Number.isInteger(group) ||
      group < 0
    )
      throw new Error('Invalid model variant')
    const name = id.toLowerCase() + '-' + width + '.glb'
    const converted = glb(data, group)
    await writeFile(path.join(destination, 'models', name), converted)
    const document = JSON.parse(converted.subarray(20, 20 + converted.readUInt32LE(12)).toString())
    const positions = document.accessors.filter((a) => a.type === 'VEC3' && a.min)
    const top = Math.max(...positions.map((a) => a.max[1]))
    entry.models.push({
      width: Number(width),
      height: Math.ceil(top * 100),
      url: '/material-catalog/models/' + name,
    })
    bytes += converted.length
  }
}
await client.dispose()
const roomPaintGroups = values.get('KT_RAL')
if (!Array.isArray(roomPaintGroups)) throw new Error('Missing room colour palette')
await writeFile(
  'src/lib/configurator/room-colors.json',
  JSON.stringify(
    roomPaintGroups.map(([group, entries]) => ({
      group,
      colors: entries.map(([code, name, hex]) => ({ code, name, hex: hex.toLowerCase() })),
    })),
    null,
    2,
  ) + '\n',
)
await writeFile('src/lib/configurator/catalog-data.json', JSON.stringify(entries))
await writeFile(
  'public/material-catalog/provenance.json',
  JSON.stringify(
    {
      source,
      retrieved: new Date().toISOString(),
      authorization: 'User confirmed permission on 2026-11-28.',
      counts: Object.fromEntries(
        ['ceramic', 'cabinet', 'toilet', 'front', 'countertop', 'module'].map((c) => [
          c,
          entries.filter((p) => p.category === c).length,
        ]),
      ),
    },
    null,
    2,
  ),
)
console.log(JSON.stringify({ products: entries.length, downloaded, bytes }))
