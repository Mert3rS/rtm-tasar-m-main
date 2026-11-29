'use client'

import { useEffect, useId, useMemo, useRef, useState } from 'react'
import Image from 'next/image'
import {
  catalog,
  catalogColor,
  catalogProduct,
  applyCatalogMaterial,
  placeCatalogProduct,
  type CatalogProduct,
  type MaterialTarget,
} from '@/lib/configurator/catalog'
import {
  addRoomObject,
  ensureRoom,
  moduleWidths,
  reorderModule,
  roomChecks,
  roomFor,
  snapPosition,
} from '@/lib/configurator/workspace'
import { kitchenRowNames, type KitchenRowKey } from '@/lib/configurator/kitchenSchema'
import { MAX_ROOM_HEIGHT, objectKinds, objectNames } from '@/lib/configurator/workspaceSchema'
import { resizeRoomObject } from '@/lib/configurator/roomFit'
import { colorHex, type Config } from '@/lib/configurator/config'
import { NumberField } from './panels/Fields'
import { RoomEnvironmentPanel } from './RoomEnvironmentPanel'
import { PaintPalette } from './PaintPalette'
import { StudioIcon } from './StudioIcon'
import { paintName } from '@/lib/configurator/roomEnvironment'

const tabs = [
  ['module', 'Modül'],
  ['front', 'Kapak'],
  ['countertop', 'Tezgâh'],
  ['ceramic', 'Seramik'],
  ['cabinet', 'Banyo dolabı'],
  ['toilet', 'Klozet'],
  ['room', 'Ortam'],
] as const
export type WorkspaceTab = (typeof tabs)[number][0]
const targets: Record<MaterialTarget, string> = {
  floor: 'Zemin',
  wall: 'Duvar',
  backsplash: 'Tezgâh arası',
  countertop: 'Tezgâh',
  front: 'Kapak',
}
const tabIcons = {
  module: 'panel',
  front: 'door',
  countertop: 'minus',
  ceramic: 'layers',
  cabinet: 'panel',
  toilet: 'human',
  room: 'measure',
} as const
export default function WorkspacePanel({
  config: c,
  edit,
  selected,
  onSelect,
  onMessage,
  initialTab = 'module',
  onClose,
  embedded = false,
  focusPalette = false,
  onPreview,
}: {
  config: Config
  edit: (recipe: (draft: Config) => void) => boolean
  selected: string | null
  onSelect: (id: string | null) => void
  onMessage: (text: string) => void
  initialTab?: WorkspaceTab
  onClose?: () => void
  embedded?: boolean
  focusPalette?: boolean
  onPreview?: () => void
}) {
  const [tab, setTab] = useState<WorkspaceTab>(initialTab),
    [query, setQuery] = useState(''),
    [series, setSeries] = useState(''),
    [size, setSize] = useState(''),
    [page, setPage] = useState(1)
  const [roomTab, setRoomTab] = useState<'dimensions' | 'appearance' | 'objects'>('dimensions')
  const [target, setTarget] = useState<MaterialTarget>(
      initialTab === 'front' || initialTab === 'countertop' ? initialTab : 'floor',
    ),
    [detail, setDetail] = useState<CatalogProduct | null>(null),
    [width, setWidth] = useState(60),
    [color, setColor] = useState('')
  const back = useRef<HTMLButtonElement>(null)
  const section = useRef<HTMLElement>(null)
  const paletteDetails = useRef<HTMLDetailsElement>(null)
  const resultHeading = useRef<HTMLDivElement>(null)
  const titleId = useId()
  useEffect(() => {
    if (!embedded) back.current?.focus({ preventScroll: true })
  }, [embedded])
  useEffect(() => {
    if (!embedded || !focusPalette) return
    if (paletteDetails.current) paletteDetails.current.open = true
    const palette = document.getElementById('design-color-palette')
    const button =
      palette?.querySelector<HTMLButtonElement>('button[aria-pressed="true"]') ??
      palette?.querySelector<HTMLButtonElement>('button')
    // Native details and the product-options disclosure must finish opening
    // before scrolling to a swatch near the bottom of the palette.
    const frame = requestAnimationFrame(() => {
      button?.scrollIntoView({ block: 'center', behavior: 'instant' })
      button?.focus({ preventScroll: true })
    })
    return () => cancelAnimationFrame(frame)
  }, [embedded, focusPalette])
  const dialog = useRef<HTMLDialogElement>(null),
    room = roomFor(c),
    object = room.objects.find((o) => o.id === selected)
  const [row, setRow] = useState<KitchenRowKey | 'main'>(c.k ? 'lower' : 'main'),
    [moduleIndex, setModuleIndex] = useState(0)
  const activeRow = c.k && row !== 'main' ? row : 'main'
  const widths = moduleWidths(c, activeRow),
    activeIndex = Math.min(moduleIndex, widths.length - 1)
  const products = useMemo(() => catalog.filter((p) => p.category === tab), [tab])
  const results = useMemo(
    () =>
      products.filter(
        (p) =>
          (!series || p.series === series) &&
          (!size || `${p.width}×${p.depth}` === size) &&
          [p.name, p.id, p.sourceCode, p.brand, p.series]
            .join(' ')
            .toLocaleLowerCase('tr-TR')
            .includes(query.trim().toLocaleLowerCase('tr-TR')),
      ),
    [products, series, size, query],
  )
  const warnings = useMemo(() => roomChecks(c), [c])
  const selectedMaterial = catalogProduct(
    c.studio?.[tab === 'front' ? 'front' : tab === 'countertop' ? 'countertop' : target],
  )
  function changePage(next: number) {
    setPage(next)
    resultHeading.current?.scrollIntoView({ block: 'start', behavior: 'instant' })
    resultHeading.current?.focus({ preventScroll: true })
  }
  function apply(p: CatalogProduct) {
    let applied = false
    if (['ceramic', 'front', 'countertop'].includes(p.category)) {
      applied = edit((d) => applyCatalogMaterial(d, p, target))
      if (applied)
        onMessage(`${p.name}, ${targets[target].toLocaleLowerCase('tr-TR')} yüzeyine uygulandı.`)
    } else {
      applied = edit((d) => {
        const id = placeCatalogProduct(d, p, width)
        const o = ensureRoom(d).objects.find((o) => o.id === id)
        if (o && color) {
          o.color = catalogColor(color)
          o.surface = color.toLocaleLowerCase('tr-TR').includes('parlak') ? 'glossy' : 'mat'
        }
        onSelect(id)
      })
      if (applied)
        onMessage(
          `${p.name} mekâna eklendi. Yerleştir modunda sürükleyebilir veya konum alanlarını kullanabilirsiniz.`,
        )
    }
    if (applied) dialog.current?.close()
  }
  function updateObject(recipe: (o: NonNullable<typeof object>, draft: Config) => void) {
    edit((d) => {
      const next = ensureRoom(d).objects.find((o) => o.id === selected)
      if (next) recipe(next, d)
    })
  }
  return (
    <section
      ref={section}
      data-tab={tab}
      className={`dc-catalog${embedded ? ' dc-catalog-embedded' : ''}`}
      aria-label="Katalog ve mekân"
    >
      <header className="dc-library-heading">
        <div>
          <p className="dc-eyebrow">TASARIM KÜTÜPHANESİ</p>
          <h2>{embedded ? 'Kapak ve yüzeyler' : 'Malzeme ve mekân'}</h2>
          <p>Seçin. Tasarımınızda canlı görün.</p>
        </div>
        <div className="dc-library-actions">
          {onClose ? (
            <button
              ref={back}
              type="button"
              className="dc-catalog-back"
              onClick={onClose}
              aria-label="Tasarım adımına dön"
              title="Tasarım adımına dön"
            >
              <StudioIcon name="back" />
              <span>Geri</span>
            </button>
          ) : null}
          {onPreview ? (
            <button
              type="button"
              className="dc-library-preview"
              onClick={onPreview}
              aria-label="3B önizlemeyi gör"
            >
              <StudioIcon name="fit" />
              <span>Önizle</span>
            </button>
          ) : null}
        </div>
      </header>
      <div className="dc-catalog-tabs" role="group" aria-label="Katalog kategorileri">
        {[tabs[1], tabs[2], tabs[3], tabs[6], tabs[0], tabs[4], tabs[5]].map(([key, label]) => (
          <button
            type="button"
            key={key}
            aria-pressed={tab === key}
            aria-label={label}
            onClick={() => {
              setTab(key)
              setSeries('')
              setSize('')
              setPage(1)
              setQuery('')
              section.current
                ?.closest('.dc-panel-scroll')
                ?.scrollTo({ top: 0, behavior: 'instant' })
              if (key === 'front' || key === 'countertop') setTarget(key)
              else if (key === 'ceramic') setTarget('floor')
            }}
          >
            <StudioIcon name={tabIcons[key]} />
            <span>{label}</span>
          </button>
        ))}
      </div>
      {tab === 'front' ? (
        <details className="dc-library-paint" ref={paletteDetails}>
          <summary>
            <span className="dc-library-color" style={{ backgroundColor: colorHex(c.o) }} />
            <span>
              Kapak rengi<small>{paintName(colorHex(c.o))}</small>
            </span>
            <StudioIcon name="plus" />
          </summary>
          <PaintPalette
            id={embedded ? 'design-color-palette' : undefined}
            label="Kapak rengi"
            value={colorHex(c.o)}
            onChange={(hex) =>
              edit((draft) => {
                draft.o.ral = hex
              })
            }
          />
        </details>
      ) : null}
      {tab === 'room' ? (
        <>
          <div className="dc-room-sections" role="group" aria-label="Mekân araçları">
            {(
              [
                ['dimensions', 'Ölçüler'],
                ['appearance', 'Işık ve stil'],
                ['objects', 'Öğeler'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-pressed={roomTab === key}
                onClick={() => setRoomTab(key)}
              >
                {label}
              </button>
            ))}
          </div>
          <div hidden={roomTab !== 'appearance'}>
            <RoomEnvironmentPanel config={c} edit={edit} />
          </div>
          <div className="dc-catalog-room dc-room-dimensions" hidden={roomTab !== 'dimensions'}>
            <h3>Oda ölçüleri</h3>
            <p className="dc-hint">Santimetre · {room.grid} cm yerleşim ızgarası</p>
            {(['width', 'depth', 'height'] as const).map((key, i) => (
              <NumberField
                key={key}
                label={['Oda genişliği', 'Oda derinliği', 'Tavan yüksekliği'][i]}
                value={room[key]}
                min={key === 'height' ? 240 : 100}
                max={key === 'height' ? MAX_ROOM_HEIGHT : 900}
                onChange={(v) =>
                  edit((d) => {
                    ensureRoom(d)[key] = v
                  })
                }
              />
            ))}
            <NumberField
              label="Yakalama aralığı"
              value={room.grid}
              min={1}
              max={20}
              onChange={(v) =>
                edit((d) => {
                  ensureRoom(d).grid = Math.round(v)
                })
              }
            />
          </div>
          <div hidden={roomTab !== 'objects'}>
            <h3>Mekân öğeleri</h3>
            <p className="dc-hint">
              Dokunarak ekleyin; konumunu sahnede veya ölçü alanlarında düzenleyin.
            </p>
            <div className="dc-catalog-grid">
              {objectKinds
                .filter((k) => !['cabinetProduct', 'toilet'].includes(k))
                .map((kind) => (
                  <button
                    type="button"
                    className="dc-catalog-card"
                    key={kind}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData('application/x-rtm-object', kind)
                      e.dataTransfer.effectAllowed = 'copy'
                    }}
                    onClick={() => edit((d) => onSelect(addRoomObject(d, kind)))}
                  >
                    <ModuleSymbol name={kind} />
                    <strong>{objectNames[kind]}</strong>
                    <small>+ Mekâna ekle</small>
                  </button>
                ))}
            </div>
          </div>
        </>
      ) : (
        <>
          {tab === 'module' ? (
            <details className="dc-catalog-module-order">
              <summary>Dolap sıralamasını düzenle</summary>
              <p className="dc-hint">
                Yerleştir modunda modülü sahnede sürükleyin veya düğmelerle sıralayın. İç düzen ve
                cihaz seçimi modülle birlikte taşınır.
              </p>
              {c.k ? (
                <label>
                  Dolap sırası
                  <select
                    value={activeRow}
                    onChange={(e) => {
                      const value = e.target.value
                      if (
                        value === 'lower' ||
                        value === 'upper' ||
                        value === 'returnLower' ||
                        value === 'returnUpper'
                      ) {
                        setRow(value)
                        setModuleIndex(0)
                      }
                    }}
                  >
                    {Object.entries(kitchenRowNames)
                      .filter(([key]) => !key.startsWith('return') || c.k?.layout !== 'straight')
                      .map(([key, label]) => (
                        <option key={key} value={key}>
                          {label}
                        </option>
                      ))}
                  </select>
                </label>
              ) : null}
              <label>
                Modül
                <select
                  value={activeIndex}
                  onChange={(e) => setModuleIndex(Number(e.target.value))}
                >
                  {widths.map((w, i) => (
                    <option key={i} value={i}>
                      {i + 1}. modül · {w} cm
                    </option>
                  ))}
                </select>
              </label>
              <div className="dc-catalog-pagination">
                <button
                  type="button"
                  disabled={activeIndex <= 0}
                  onClick={() => {
                    edit((d) => reorderModule(d, activeRow, activeIndex, activeIndex - 1))
                    setModuleIndex(activeIndex - 1)
                  }}
                >
                  Modülü sola taşı
                </button>
                <button
                  type="button"
                  disabled={activeIndex >= widths.length - 1}
                  onClick={() => {
                    edit((d) => reorderModule(d, activeRow, activeIndex, activeIndex + 1))
                    setModuleIndex(activeIndex + 1)
                  }}
                >
                  Modülü sağa taşı
                </button>
              </div>
            </details>
          ) : null}
          <label className="dc-catalog-search">
            <span className="sr-only">Ürün veya kod ara</span>
            <StudioIcon name="search" />
            <input
              type="search"
              value={query}
              placeholder={tab === 'front' ? 'Kapak veya kod ara…' : 'Ürün veya kod ara…'}
              onChange={(e) => {
                setQuery(e.target.value)
                setPage(1)
              }}
            />
          </label>
          <div className="dc-catalog-filters">
            <label>
              Seri
              <select
                value={series}
                onChange={(e) => {
                  setSeries(e.target.value)
                  setPage(1)
                }}
              >
                <option value="">Tüm seriler</option>
                {[...new Set(products.map((p) => p.series))].filter(Boolean).map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            {tab === 'ceramic' ? (
              <label>
                Ebat
                <select
                  value={size}
                  onChange={(e) => {
                    setSize(e.target.value)
                    setPage(1)
                  }}
                >
                  <option value="">Tüm ebatlar</option>
                  {[...new Set(products.map((p) => `${p.width}×${p.depth}`))].map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
            ) : null}
            {query || series || size ? (
              <button
                type="button"
                className="dc-filter-clear"
                onClick={() => {
                  setQuery('')
                  setSeries('')
                  setSize('')
                  setPage(1)
                }}
              >
                Temizle
              </button>
            ) : null}
          </div>
          {tab === 'ceramic' ? (
            <label className="dc-catalog-target">
              Uygulanacak yüzey
              <select
                value={target}
                onChange={(e) => {
                  const v = e.target.value
                  if (
                    v === 'floor' ||
                    v === 'wall' ||
                    v === 'backsplash' ||
                    v === 'countertop' ||
                    v === 'front'
                  )
                    setTarget(v)
                }}
              >
                {Object.entries(targets)
                  .filter(([key]) => key !== 'front')
                  .map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
              </select>
            </label>
          ) : null}
          <div className="dc-catalog-count" role="status" ref={resultHeading} tabIndex={-1}>
            <strong>{results.length} kayıt</strong>
            <span>
              {selectedMaterial ? `Seçili: ${selectedMaterial.name}` : 'İncelemek için dokunun'}
            </span>
          </div>
          {results.length ? (
            <div className="dc-catalog-grid">
              {results.slice((page - 1) * 24, page * 24).map((p) => (
                <button
                  type="button"
                  className="dc-catalog-card"
                  key={p.id}
                  data-category={p.category}
                  data-selected={selectedMaterial?.id === p.id}
                  draggable={['module', 'cabinet', 'toilet'].includes(p.category)}
                  onDragStart={(e) => {
                    e.dataTransfer.setData('application/x-rtm-catalog', p.id)
                    e.dataTransfer.effectAllowed = 'copy'
                  }}
                  onClick={() => {
                    setDetail(p)
                    setWidth(p.width ?? 60)
                    setColor(p.colors?.[0] ?? '')
                    dialog.current?.showModal()
                  }}
                >
                  {p.image ? (
                    <span className="dc-catalog-image">
                      <Image
                        src={p.image}
                        alt={p.name}
                        loading="lazy"
                        fill
                        sizes="(max-width: 767px) 45vw, 180px"
                        unoptimized
                      />
                    </span>
                  ) : (
                    <div className="dc-catalog-swatch" style={{ backgroundColor: p.color }}>
                      <ModuleSymbol name={p.frontLayout ?? p.category} />
                    </div>
                  )}
                  <small>
                    {p.brand || p.series}
                    {selectedMaterial?.id === p.id ? ' · Seçili ✓' : ''}
                  </small>
                  <strong>{p.name}</strong>
                  <span>
                    {p.category === 'ceramic'
                      ? `${p.width} × ${p.depth} cm · ${p.finish}`
                      : p.category === 'countertop'
                        ? `${p.width ? `${p.width} × ${p.depth} cm · ` : ''}${p.thickness ?? ''} mm · ${p.series}`
                        : p.dimensions || p.series}
                  </span>
                  {p.sourceCode ? <code>Model {p.sourceCode}</code> : <code>{p.id}</code>}
                  {p.models?.length ? <em>Üretici 3B modeli</em> : null}
                </button>
              ))}
            </div>
          ) : (
            <p className="dc-catalog-empty">
              Bu filtrelerde ürün yok. Aramayı veya seri seçimini değiştirin.
            </p>
          )}
          {results.length > 24 ? (
            <nav className="dc-catalog-pagination" aria-label="Katalog sayfaları">
              <button type="button" disabled={page === 1} onClick={() => changePage(page - 1)}>
                Önceki
              </button>
              <span>
                {page} / {Math.ceil(results.length / 24)}
              </span>
              <button
                type="button"
                disabled={page * 24 >= results.length}
                onClick={() => changePage(page + 1)}
              >
                Sonraki
              </button>
            </nav>
          ) : null}
        </>
      )}
      {room.objects.length ? (
        <div className="dc-catalog-room">
          <h3>
            Mekândaki nesneler <small>({room.objects.length}/32)</small>
          </h3>
          <div className="dc-object-list">
            {room.objects.map((o, i) => (
              <button
                type="button"
                aria-pressed={o.id === selected}
                key={o.id}
                onClick={() => onSelect(o.id)}
              >
                {i + 1}. {catalogProduct(o.product)?.name ?? objectNames[o.kind]}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      {object ? (
        <fieldset className="dc-catalog-object">
          <legend>{catalogProduct(object.product)?.name ?? objectNames[object.kind]}</legend>
          <p className="dc-hint">
            Sol tuşla sürükleyin. Kesin yerleşim için aşağıdaki ölçüleri kullanın.
          </p>
          {catalogProduct(object.product)?.colors?.length ? (
            <label>
              Ürün rengi
              <select
                value={object.color ?? ''}
                onChange={(e) =>
                  updateObject((o) => {
                    o.color = e.target.value
                    const name = catalogProduct(o.product)?.colors?.find(
                      (name) => catalogColor(name) === o.color,
                    )
                    o.surface = name?.toLocaleLowerCase('tr-TR').includes('parlak')
                      ? 'glossy'
                      : 'mat'
                  })
                }
              >
                <option value="" disabled>
                  Renk seçin
                </option>
                {catalogProduct(object.product)?.colors?.map((name) => (
                  <option key={name} value={catalogColor(name)}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          {(['x', 'z', 'y', 'w', 'h', 'd'] as const).map((key, i) => (
            <NumberField
              key={key}
              label={
                [
                  'Yatay konum',
                  'Derinlik konumu',
                  'Yerden yükseklik',
                  'Genişlik',
                  'Yükseklik',
                  'Derinlik',
                ][i]
              }
              value={object[key]}
              min={
                key === 'x'
                  ? -900
                  : key === 'z'
                    ? -100
                    : key === 'y'
                      ? 0
                      : key === 'w' || (key === 'h' && object.kind === 'toilet')
                        ? 1
                        : key === 'd'
                          ? 3
                          : 5
              }
              max={
                key === 'x'
                  ? 900
                  : key === 'z'
                    ? 900
                    : key === 'y' || key === 'h'
                      ? 350
                      : key === 'd'
                        ? 300
                        : 400
              }
              onChange={(v) =>
                updateObject((o, d) => {
                  if (key === 'x' || key === 'z') {
                    o[key] = v
                    Object.assign(o, snapPosition(d, o, o.x, o.z))
                  } else resizeRoomObject(d, o.id, { [key]: v })
                })
              }
            />
          ))}
          <button
            type="button"
            onClick={() =>
              updateObject((o, draft) => {
                resizeRoomObject(draft, o.id, { rotation: (o.rotation + 90) % 360 })
              })
            }
          >
            90° döndür · {object.rotation}°
          </button>
          <button
            type="button"
            className="dc-danger"
            onClick={() => {
              edit((d) => {
                const room = ensureRoom(d)
                room.objects = room.objects.filter((o) => o.id !== selected)
              })
              onSelect(null)
            }}
          >
            Nesneyi kaldır
          </button>
        </fieldset>
      ) : null}
      {warnings.length ? (
        <section className="dc-layout-checks" aria-label="Yerleşim kontrolleri">
          <h3>Yerleşim kontrolü</h3>
          {warnings.slice(0, 8).map((w) => (
            <p key={w}>{w}</p>
          ))}
        </section>
      ) : null}
      <dialog
        ref={dialog}
        className="dc-dialog dc-catalog-detail"
        aria-labelledby={titleId}
        onClick={(e) => {
          if (e.target === e.currentTarget) dialog.current?.close()
        }}
      >
        {detail ? (
          <>
            <header>
              <div>
                <small>
                  {detail.brand} · {detail.series}
                </small>
                <h2 id={titleId}>{detail.name}</h2>
                <code>{detail.sourceCode ?? detail.id}</code>
              </div>
              <button
                type="button"
                aria-label="Ürün detayını kapat"
                onClick={() => dialog.current?.close()}
              >
                ×
              </button>
            </header>
            {detail.image ? (
              <div className="dc-catalog-detail-image">
                <Image
                  src={detail.image2 ?? detail.image}
                  alt={detail.name}
                  fill
                  sizes="(max-width: 767px) 90vw, 600px"
                  unoptimized
                />
              </div>
            ) : null}
            <p>{detail.dimensions ?? detail.description}</p>
            {detail.sourceUrl ? (
              <a
                className="dc-catalog-source"
                href={detail.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                EMSY · Üretici kataloğu ↗
              </a>
            ) : null}
            {detail.widths?.length ? (
              <label>
                Genişlik
                <select value={width} onChange={(e) => setWidth(Number(e.target.value))}>
                  {detail.widths.map((w) => (
                    <option value={w} key={w}>
                      {w} cm
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            {detail.features?.length ? (
              <ul>
                {detail.features.map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
            ) : null}
            {detail.colors?.length ? (
              <label>
                Renk
                <select value={color} onChange={(e) => setColor(e.target.value)}>
                  {detail.colors.map((name) => (
                    <option key={name}>{name}</option>
                  ))}
                </select>
                <small>Ekran tonu yaklaşık gösterilir; fiziksel numuneyle doğrulanır.</small>
              </label>
            ) : null}
            {detail.models?.length ? (
              <p className="dc-hint">
                Üretici modeli lavabo ve ayna gibi parçaları birlikte içerebilir. Sahnedeki
                yükseklik, grubun tamamını kapsar.
              </p>
            ) : null}
            <p className="dc-hint">
              {['ceramic', 'countertop', 'front'].includes(detail.category)
                ? `${targets[target]} yüzeyine uygulanır.`
                : 'Odaya ayrı bir nesne olarak eklenir. Konum ve ölçüler daha sonra düzenlenebilir.'}
            </p>
            <button type="button" className="dc-primary" onClick={() => apply(detail)}>
              {['ceramic', 'countertop', 'front'].includes(detail.category)
                ? 'Seçili yüzeye uygula'
                : 'Mekâna ekle'}
            </button>
          </>
        ) : null}
      </dialog>
    </section>
  )
}
function ModuleSymbol({ name }: { name: string }) {
  return (
    <svg
      viewBox="0 0 64 58"
      width="64"
      height="58"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
    >
      <path d="M9 10h46v38H9zM7 8h50M12 51h40M32 10v38" />
      <path
        d={/c|drawer/.test(name) ? 'M9 23h46M9 35h46M27 17h10M27 29h10M27 41h10' : 'M28 25v8m8-8v8'}
      />
    </svg>
  )
}
