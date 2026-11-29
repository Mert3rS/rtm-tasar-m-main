'use client'

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { round, type Config } from '@/lib/configurator/config'
import {
  addRoomObject,
  ensureRoom,
  roomBounds,
  roomFor,
  rotateRoomObject,
} from '@/lib/configurator/workspace'
import {
  addPlanWall,
  orthogonalWall,
  planCabinets,
  planObjectPosition,
  planWarnings,
  resizePlanRoom,
  wallMountedKinds,
  type PlanPoint,
} from '@/lib/configurator/roomPlan'
import { objectNames, type WorkspaceObject } from '@/lib/configurator/workspaceSchema'
import { resizeRoomObject } from '@/lib/configurator/roomFit'
import { catalogProduct } from '@/lib/configurator/catalog'
import { NumberField } from './panels/Fields'
import { PlanSymbol } from './PlanSymbol'

type Props = {
  config: Config
  edit: (recipe: (draft: Config) => void) => boolean
  selected: string | null
  onSelect: (id: string | null) => void
  onPreview: () => void
  onEditCabinets: () => void
  onUndo: () => void
  onRedo: () => void
  canUndo: boolean
  canRedo: boolean
}
type Drag = {
  id: string
  offset: PlanPoint
  next: { x: number; z: number; rotation: number }
  moved: boolean
}
type WallDraft = ReturnType<typeof orthogonalWall>

export default function RoomPlanEditor({
  config: c,
  edit,
  selected,
  onSelect,
  onPreview,
  onEditCabinets,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
}: Props) {
  const room = roomFor(c),
    bounds = roomBounds(c),
    objects = room.objects
  const object = objects.find((item) => item.id === selected)
  const [mode, setMode] = useState<'objects' | 'walls'>('objects')
  const [attach, setAttach] = useState(true)
  const [preview, setPreview] = useState<(Drag['next'] & { id: string }) | null>(null)
  const [anchor, setAnchor] = useState<PlanPoint | null>(null)
  const [wallPreview, setWallPreview] = useState<WallDraft | null>(null)
  const [selectedWall, setSelectedWall] = useState<string | null>(null)
  const [wallFields, setWallFields] = useState({ ax: 0, az: 0, bx: 100, bz: 0 })
  const [notice, setNotice] = useState('')
  const svg = useRef<SVGSVGElement>(null),
    drag = useRef<Drag | null>(null)
  const pointerId = useRef<number | null>(null)
  const wallDrag = useRef<PlanPoint | null>(null)
  const startPoint = useRef<PlanPoint | null>(null)
  const marker = useId().replace(/:/g, '')
  const cabinets = useMemo(() => planCabinets(c), [c])
  const warnings = useMemo(() => planWarnings(c), [c])
  const padding = Math.max(45, Math.max(room.width, room.depth) * 0.12)
  const font = Math.max(10, Math.max(room.width, room.depth) / 27)

  function cancel() {
    drag.current = null
    wallDrag.current = null
    startPoint.current = null
    const id = pointerId.current
    pointerId.current = null
    if (id !== null && svg.current?.hasPointerCapture(id)) svg.current.releasePointerCapture(id)
    setPreview(null)
    setWallPreview(null)
    setAnchor(null)
  }
  const cancelRef = useRef(cancel)
  useEffect(() => {
    cancelRef.current = cancel
  })
  useEffect(() => {
    const stop = () => cancelRef.current()
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') stop()
    }
    window.addEventListener('blur', stop)
    window.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('blur', stop)
      window.removeEventListener('keydown', key)
    }
  }, [])
  // A history action or product change cancels an in-flight gesture instead of overwriting it.
  useEffect(() => {
    cancelRef.current()
  }, [c])
  function point(event: ReactPointerEvent<SVGElement>): PlanPoint | null {
    const node = svg.current,
      matrix = node?.getScreenCTM()
    if (!node || !matrix) return null
    const local = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse())
    return { x: local.x, z: local.y }
  }
  function capture(event: ReactPointerEvent<SVGElement>) {
    pointerId.current = event.pointerId
    svg.current?.setPointerCapture(event.pointerId)
  }
  function beginObject(event: ReactPointerEvent<SVGGElement>, item: WorkspaceObject) {
    if (mode !== 'objects' || event.button !== 0 || !event.isPrimary) return
    const local = point(event)
    if (!local) return
    event.stopPropagation()
    event.preventDefault()
    onSelect(item.id)
    setSelectedWall(null)
    startPoint.current = local
    drag.current = {
      id: item.id,
      offset: { x: local.x - (item.x - bounds.left), z: local.z - (item.z - bounds.back) },
      next: { x: item.x, z: item.z, rotation: item.rotation },
      moved: false,
    }
    capture(event)
  }
  function move(event: ReactPointerEvent<SVGSVGElement>) {
    if (!event.isPrimary || (pointerId.current !== null && event.pointerId !== pointerId.current))
      return
    const local = point(event)
    if (!local) return
    const active = drag.current
    if (active) {
      const item = objects.find((o) => o.id === active.id)
      if (!item) return
      if (
        !active.moved &&
        startPoint.current &&
        Math.hypot(local.x - startPoint.current.x, local.z - startPoint.current.z) < 2
      )
        return
      active.moved = true
      active.next = planObjectPosition(
        c,
        item,
        { x: local.x - active.offset.x + bounds.left, z: local.z - active.offset.z + bounds.back },
        attach,
      )
      setPreview({ id: active.id, ...active.next })
    } else if (wallDrag.current || anchor)
      setWallPreview(orthogonalWall(c, wallDrag.current ?? anchor ?? local, local))
  }
  function finish(event: ReactPointerEvent<SVGSVGElement>) {
    if (!event.isPrimary || event.pointerId !== pointerId.current) return
    const active = drag.current
    if (active?.moved) {
      const applied = edit((draft) => {
        const item = ensureRoom(draft).objects.find((o) => o.id === active.id)
        if (item) Object.assign(item, active.next)
      })
      if (applied) setNotice('Öğenin yeni konumu tasarıma uygulandı.')
    }
    if (wallDrag.current) {
      const end = point(event),
        start = wallDrag.current
      const wall = end ? orthogonalWall(c, start, end) : null
      if (wall && Math.hypot(wall.bx - wall.ax, wall.bz - wall.az) >= 10) {
        edit((draft) => setSelectedWall(addPlanWall(draft, start, end ?? start)))
        setAnchor(null)
        setWallPreview(null)
      } else {
        setAnchor(start)
        setNotice('Duvarın bitiş noktasına dokunun veya sürükleyin. Esc iptal eder.')
      }
    }
    drag.current = null
    wallDrag.current = null
    startPoint.current = null
    setPreview(null)
    pointerId.current = null
    if (svg.current?.hasPointerCapture(event.pointerId))
      svg.current.releasePointerCapture(event.pointerId)
  }
  function updateObject(recipe: (item: WorkspaceObject, draft: Config) => void) {
    edit((draft) => {
      const item = ensureRoom(draft).objects.find((o) => o.id === selected)
      if (item) recipe(item, draft)
    })
  }
  function add(kind: WorkspaceObject['kind']) {
    edit((draft) => {
      const id = addRoomObject(draft, kind),
        item = ensureRoom(draft).objects.find((o) => o.id === id)
      if (item) Object.assign(item, planObjectPosition(draft, item, item, attach))
      onSelect(id)
    })
    setMode('objects')
  }
  const wall = room.partitions?.find((item) => item.id === selectedWall)
  return (
    <section className="dc-room-plan-editor" aria-label="Yerleşim planı düzenleyicisi">
      <div className="dc-plan-top-actions">
        <button type="button" onClick={onPreview}>
          ← 3B görünüme dön
        </button>
        <div>
          <button type="button" disabled={!canUndo} onClick={onUndo}>
            Geri al
          </button>
          <button type="button" disabled={!canRedo} onClick={onRedo}>
            İleri al
          </button>
        </div>
      </div>
      <header className="dc-plan-heading">
        <div>
          <p>ÖLÇÜ VE YERLEŞİM</p>
          <h2>Yerleşim planı</h2>
        </div>
        <span>Üstten görünüm · cm</span>
      </header>
      <div className="dc-plan-mode" role="group" aria-label="Plan düzenleme aracı">
        <button
          type="button"
          aria-pressed={mode === 'objects'}
          onClick={() => {
            cancel()
            setMode('objects')
          }}
        >
          Öğeleri yerleştir
        </button>
        <button
          type="button"
          aria-pressed={mode === 'walls'}
          onClick={() => {
            cancel()
            setMode('walls')
          }}
        >
          Duvarları çiz
        </button>
      </div>
      <div className="dc-plan-layout">
        <div className="dc-plan-paper-column">
          <div className="dc-plan-paper">
            <svg
              ref={svg}
              viewBox={`${-padding} ${-padding} ${room.width + padding * 2} ${room.depth + padding * 2}`}
              role="group"
              aria-label="Ölçülü oda yerleşim planı"
              tabIndex={0}
              className="dc-room-plan-svg"
              data-mode={mode}
              onPointerDown={(event) => {
                if (mode !== 'walls' || event.button !== 0 || !event.isPrimary) return
                const start = point(event)
                if (
                  !start ||
                  start.x < 0 ||
                  start.z < 0 ||
                  start.x > room.width ||
                  start.z > room.depth
                )
                  return
                event.preventDefault()
                wallDrag.current = anchor ?? start
                capture(event)
              }}
              onPointerMove={move}
              onPointerUp={finish}
              onPointerCancel={(event) => {
                if (event.pointerId === pointerId.current) cancel()
              }}
              onLostPointerCapture={() => {
                if (drag.current || wallDrag.current) cancel()
              }}
              onKeyDown={(event) => {
                const directions: Record<string, [number, number]> = {
                  ArrowLeft: [-1, 0],
                  ArrowRight: [1, 0],
                  ArrowUp: [0, -1],
                  ArrowDown: [0, 1],
                }
                const direction = directions[event.key]
                if (direction && selected && mode === 'objects') {
                  event.preventDefault()
                  event.stopPropagation()
                  updateObject((item, draft) =>
                    Object.assign(
                      item,
                      planObjectPosition(
                        draft,
                        item,
                        {
                          x: item.x + direction[0] * room.grid * (event.shiftKey ? 5 : 1),
                          z: item.z + direction[1] * room.grid * (event.shiftKey ? 5 : 1),
                        },
                        attach,
                      ),
                    ),
                  )
                }
              }}
            >
              <defs>
                <pattern
                  id={marker}
                  width={room.grid * 2}
                  height={room.grid * 2}
                  patternUnits="userSpaceOnUse"
                >
                  <circle cx={1} cy={1} r={0.6} className="dc-plan-grid-dot" />
                </pattern>
              </defs>
              <rect width={room.width} height={room.depth} className="dc-plan-room-fill" />
              <rect width={room.width} height={room.depth} fill={`url(#${marker})`} />
              <rect width={room.width} height={room.depth} className="dc-plan-room-border" />
              <g className="dc-plan-dimension" style={{ fontSize: font }}>
                <path
                  d={`M0,${-padding * 0.55}H${room.width}M0,${-padding * 0.7}v${padding * 0.3}M${room.width},${-padding * 0.7}v${padding * 0.3}`}
                />
                <text x={room.width / 2} y={-padding * 0.64} textAnchor="middle">
                  {room.width} cm
                </text>
                <text
                  x={room.width + padding * 0.65}
                  y={room.depth / 2}
                  textAnchor="middle"
                  transform={`rotate(90 ${room.width + padding * 0.65} ${room.depth / 2})`}
                >
                  {room.depth} cm
                </text>
                <text
                  x={room.width / 2}
                  y={-font * 0.6}
                  textAnchor="middle"
                  className="dc-plan-wall-label"
                >
                  Üst duvar
                </text>
                <text
                  x={room.width / 2}
                  y={room.depth + font * 1.7}
                  textAnchor="middle"
                  className="dc-plan-wall-label"
                >
                  Alt duvar
                </text>
                <text
                  x={-font * 1.3}
                  y={room.depth / 2}
                  textAnchor="middle"
                  transform={`rotate(-90 ${-font * 1.3} ${room.depth / 2})`}
                  className="dc-plan-wall-label"
                >
                  Sol duvar
                </text>
                <text
                  x={room.width + font * 1.5}
                  y={room.depth / 2}
                  textAnchor="middle"
                  transform={`rotate(90 ${room.width + font * 1.5} ${room.depth / 2})`}
                  className="dc-plan-wall-label"
                >
                  Sağ duvar
                </text>
              </g>
              {cabinets.map((unit, index) => (
                <g
                  key={unit.id ?? index}
                  transform={`translate(${unit.x - bounds.left} ${unit.z - bounds.back}) rotate(${-unit.rotation})`}
                  className="dc-plan-cabinet"
                >
                  <title>
                    {unit.name} · {unit.width} × {unit.depth} cm
                  </title>
                  <PlanSymbol
                    kind={unit.kind === 'door' ? 'cabinet' : unit.kind}
                    width={unit.width}
                    depth={unit.depth}
                  />
                  {unit.width > font * 2.2 ? (
                    <text
                      fontSize={font * 0.65}
                      textAnchor="middle"
                      y={unit.depth / 2 + font * 0.85}
                    >
                      Dolap {index + 1}
                    </text>
                  ) : null}
                </g>
              ))}
              {objects
                .filter((item) => item.visible !== false)
                .map((item) => {
                  const position = preview?.id === item.id ? preview : item
                  const name = catalogProduct(item.product)?.name ?? objectNames[item.kind]
                  return (
                    <g
                      key={item.id}
                      transform={`translate(${position.x - bounds.left} ${position.z - bounds.back}) rotate(${-position.rotation})`}
                      role="button"
                      tabIndex={0}
                      aria-label={`${name} · ${item.w} × ${item.d} cm · taşı veya ok tuşlarını kullan`}
                      aria-pressed={selected === item.id}
                      className={`dc-plan-object${['wallCabinet', 'beam'].includes(item.kind) ? ' dc-plan-object-elevated' : ''}`}
                      data-plan-object={item.id}
                      onPointerDown={(event) => beginObject(event, item)}
                      onClick={() => {
                        if (mode === 'objects') onSelect(item.id)
                      }}
                      onFocus={() => {
                        if (mode === 'objects') onSelect(item.id)
                      }}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault()
                          onSelect(item.id)
                        }
                      }}
                    >
                      <title>
                        {name} · X {round(position.x)}, Z {round(position.z)} cm
                      </title>
                      <PlanSymbol kind={item.kind} width={item.w} depth={item.d} />
                      {!['wallCabinet', 'beam', ...wallMountedKinds].includes(item.kind) &&
                      item.w > font * 2 ? (
                        <text
                          transform={`rotate(${position.rotation})`}
                          fontSize={font * 0.7}
                          textAnchor="middle"
                          y={font * 0.25}
                          className="dc-plan-object-label"
                        >
                          {objectNames[item.kind]}
                        </text>
                      ) : null}
                    </g>
                  )
                })}
              {room.partitions?.map((item, i) => (
                <g
                  key={item.id}
                  role="button"
                  tabIndex={0}
                  aria-label={`Bölme duvarı ${i + 1} · ${round(Math.hypot(item.bx - item.ax, item.bz - item.az))} cm`}
                  aria-pressed={selectedWall === item.id}
                  className="dc-plan-partition"
                  onPointerDown={(event) => {
                    event.stopPropagation()
                    setSelectedWall(item.id)
                    onSelect(null)
                  }}
                  onClick={() => {
                    setSelectedWall(item.id)
                    onSelect(null)
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault()
                      setSelectedWall(item.id)
                      onSelect(null)
                    }
                  }}
                >
                  <rect
                    x={Math.min(item.ax, item.bx) - Math.max(item.thickness, 12) / 2}
                    y={Math.min(item.az, item.bz) - Math.max(item.thickness, 12) / 2}
                    width={Math.abs(item.bx - item.ax) + Math.max(item.thickness, 12)}
                    height={Math.abs(item.bz - item.az) + Math.max(item.thickness, 12)}
                    className="dc-plan-wall-hit"
                  />
                  <path
                    d={`M${item.ax},${item.az}L${item.bx},${item.bz}`}
                    strokeWidth={item.thickness}
                  />
                </g>
              ))}
              {wallPreview ? (
                <path
                  d={`M${wallPreview.ax},${wallPreview.az}L${wallPreview.bx},${wallPreview.bz}`}
                  className="dc-plan-wall-preview"
                />
              ) : null}
            </svg>
          </div>
          <p className="dc-plan-instruction">
            {mode === 'walls'
              ? 'Duvarı çizmek için iki noktaya dokunun veya sürükleyin. Yatay/dikey ve ızgaraya yakalanır. Esc iptal eder.'
              : 'Öğeyi planda sürükleyin veya seçip ok tuşlarını kullanın. Shift ile beş adım taşıyın. Duşakabin köşeye, kapı ve pencere duvara yerleşir.'}
          </p>
          <label className="dc-plan-snap">
            <input
              type="checkbox"
              checked={attach}
              onChange={(event) => setAttach(event.target.checked)}
            />
            Duvara yakala <small>Kapı, pencere ve havalandırma her zaman duvarda kalır.</small>
          </label>
          {warnings.length ? (
            <div className="dc-plan-warnings" role="status">
              <strong>Yerleşimi kontrol edin</strong>
              <ul>
                {warnings.map((text) => (
                  <li key={text}>{text}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
        <aside className="dc-plan-inspector" aria-label="Plan ölçü ve öğeleri">
          <div className="dc-plan-size-fields">
            <NumberField
              label="Plan oda genişliği"
              value={room.width}
              min={100}
              max={900}
              slider={false}
              onChange={(value) => edit((draft) => resizePlanRoom(draft, 'width', value))}
            />
            <NumberField
              label="Plan oda derinliği"
              value={room.depth}
              min={100}
              max={900}
              slider={false}
              onChange={(value) => edit((draft) => resizePlanRoom(draft, 'depth', value))}
            />
          </div>
          {mode === 'objects' ? (
            <>
              <details className="dc-plan-add" open={!objects.length}>
                <summary>Öğe ekle</summary>
                <div>
                  {(c.bathroom
                    ? ([
                        'shower',
                        'toilet',
                        'towelRadiator',
                        'vent',
                        'bath',
                        'door',
                        'window',
                      ] as const)
                    : (['fridge', 'island', 'table', 'door', 'window', 'tall', 'base'] as const)
                  ).map((kind) => (
                    <button key={kind} type="button" onClick={() => add(kind)}>
                      + {objectNames[kind]}
                    </button>
                  ))}
                </div>
              </details>
              <h3>Mekândaki öğeler</h3>
              <p className="dc-plan-muted">
                Kapatılan öğe plandan ve 3B görünümden kalkar; yeniden açılınca aynı yerine gelir.
              </p>
              <div className="dc-plan-object-list">
                {objects.map((item, i) => (
                  <div key={item.id} data-selected={selected === item.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onSelect(item.id)
                        setSelectedWall(null)
                      }}
                      aria-pressed={selected === item.id}
                    >
                      {objectNames[item.kind]}
                      <small>
                        {item.w} × {item.d} cm
                      </small>
                    </button>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={item.visible !== false}
                      aria-label={`${objectNames[item.kind]} ${i + 1} görünürlüğü`}
                      onClick={() =>
                        edit((draft) => {
                          const next = ensureRoom(draft).objects.find((o) => o.id === item.id)
                          if (next) next.visible = next.visible === false
                        })
                      }
                    >
                      <span />
                    </button>
                  </div>
                ))}
              </div>
              {object ? (
                <fieldset className="dc-plan-selected">
                  <legend>{objectNames[object.kind]} · Seçili öğe</legend>
                  <NumberField
                    label="Planda X konumu"
                    value={object.x}
                    min={-900}
                    max={900}
                    slider={false}
                    onChange={(x) =>
                      updateObject((item, draft) =>
                        Object.assign(
                          item,
                          planObjectPosition(draft, item, { x, z: item.z }, attach),
                        ),
                      )
                    }
                  />
                  <NumberField
                    label="Planda Z konumu"
                    value={object.z}
                    min={-100}
                    max={900}
                    slider={false}
                    onChange={(z) =>
                      updateObject((item, draft) =>
                        Object.assign(
                          item,
                          planObjectPosition(draft, item, { x: item.x, z }, attach),
                        ),
                      )
                    }
                  />
                  {wallMountedKinds.includes(object.kind) ? (
                    <div
                      className="dc-plan-wall-buttons"
                      role="group"
                      aria-label="Öğenin yerleşeceği duvar"
                    >
                      {(['Üst duvar', 'Alt duvar', 'Sol duvar', 'Sağ duvar'] as const).map(
                        (label, i) => (
                          <button
                            key={label}
                            type="button"
                            onClick={() =>
                              updateObject((item, draft) => {
                                const edge = roomBounds(draft)
                                const points = [
                                  { x: edge.centerX, z: edge.back },
                                  { x: edge.centerX, z: edge.front },
                                  { x: edge.left, z: edge.centerZ },
                                  { x: edge.right, z: edge.centerZ },
                                ]
                                Object.assign(
                                  item,
                                  planObjectPosition(draft, item, points[i], true),
                                )
                              })
                            }
                          >
                            {label}
                          </button>
                        ),
                      )}
                    </div>
                  ) : null}
                  {(['w', 'd'] as const).map((key, i) => (
                    <NumberField
                      key={key}
                      label={['Öğe genişliği', 'Öğe derinliği'][i]}
                      value={object[key]}
                      min={key === 'w' ? 10 : 3}
                      max={key === 'w' ? 400 : 300}
                      slider={false}
                      onChange={(value) =>
                        updateObject((item, draft) => {
                          resizeRoomObject(draft, item.id, { [key]: value })
                          Object.assign(item, planObjectPosition(draft, item, item, attach))
                        })
                      }
                    />
                  ))}
                  <div className="dc-plan-item-actions">
                    <button
                      type="button"
                      disabled={wallMountedKinds.includes(object.kind)}
                      onClick={() => edit((draft) => rotateRoomObject(draft, object.id))}
                    >
                      90° döndür
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        edit((draft) => {
                          const current = ensureRoom(draft)
                          current.objects = current.objects.filter((item) => item.id !== selected)
                        })
                        onSelect(null)
                      }}
                    >
                      Öğeyi kaldır
                    </button>
                  </div>
                  <p className="dc-plan-muted">
                    X/Z oda eksenleridir. Kapı ve pencerenin yönü yerleştirildiği duvara göre
                    belirlenir.
                  </p>
                </fieldset>
              ) : null}
              <button type="button" className="dc-plan-edit-cabinet" onClick={onEditCabinets}>
                Dolap ölçülerini ve modülleri düzenle →
              </button>
            </>
          ) : (
            <div className="dc-plan-wall-form">
              <h3>Bölme duvarı</h3>
              <p className="dc-plan-muted">
                Planda çizin veya başlangıç ve bitiş ölçülerini girin. Ölçüler üst ve sol duvardan
                başlar.
              </p>
              {(['ax', 'az', 'bx', 'bz'] as const).map((key, i) => (
                <NumberField
                  key={key}
                  label={
                    ['Duvar başlangıç X', 'Duvar başlangıç Z', 'Duvar bitiş X', 'Duvar bitiş Z'][i]
                  }
                  min={0}
                  max={key.endsWith('x') ? room.width : room.depth}
                  value={wallFields[key]}
                  slider={false}
                  onChange={(value) => setWallFields((fields) => ({ ...fields, [key]: value }))}
                />
              ))}
              <button
                type="button"
                onClick={() =>
                  edit((draft) =>
                    setSelectedWall(
                      addPlanWall(
                        draft,
                        { x: wallFields.ax, z: wallFields.az },
                        { x: wallFields.bx, z: wallFields.bz },
                      ),
                    ),
                  )
                }
              >
                Duvar ekle
              </button>
              {wall ? (
                <div className="dc-plan-wall-selected">
                  <p>Seçili duvar: {round(Math.hypot(wall.bx - wall.ax, wall.bz - wall.az))} cm</p>
                  <NumberField
                    label="Duvar kalınlığı"
                    value={wall.thickness}
                    min={5}
                    max={30}
                    slider={false}
                    onChange={(value) =>
                      edit((draft) => {
                        const next = draft.studio?.partitions?.find((item) => item.id === wall.id)
                        if (next) next.thickness = value
                      })
                    }
                  />
                  <button
                    type="button"
                    onClick={() => {
                      edit((draft) => {
                        const current = ensureRoom(draft)
                        current.partitions = current.partitions?.filter(
                          (item) => item.id !== wall.id,
                        )
                      })
                      setSelectedWall(null)
                    }}
                  >
                    Seçili duvarı kaldır
                  </button>
                </div>
              ) : null}
            </div>
          )}
        </aside>
      </div>
      <footer className="dc-plan-footer">
        <p>
          Ölçüler ve yerleşim tasarım bağlantınıza eklenir. 3B görünümde düzenlemeye devam
          edebilirsiniz.
        </p>
        <button type="button" onClick={onPreview}>
          Kaydet ve 3B tasarıma geç <span aria-hidden="true">→</span>
        </button>
      </footer>
      <p className="sr-only" role="status">
        {notice}
      </p>
    </section>
  )
}
