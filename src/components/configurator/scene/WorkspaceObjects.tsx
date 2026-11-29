'use client'

import { Component, Suspense, useEffect, useMemo, type ReactNode } from 'react'
import { useGLTF, Html } from '@react-three/drei'
import { Box3, Mesh, MeshStandardMaterial, DoubleSide } from 'three'
import type { Config } from '@/lib/configurator/config'
import { colorHex, palette } from '@/lib/configurator/config'
import { catalogProduct } from '@/lib/configurator/catalog'
import { modelFit } from '@/lib/configurator/modelFit'
import { objectNames, type WorkspaceObject } from '@/lib/configurator/workspaceSchema'
import { Boards, Front, type Board } from './CabinetParts'
import { useSceneColors } from './SceneTheme'
import { CatalogMaterial } from './CatalogMaterial'
import { Draggable } from './WorkspaceDrag'
import { environmentFor, woodFinishes } from '@/lib/configurator/roomEnvironment'
import { ObjectDimensions } from './DimensionAnnotations'
import { RoomFixtures } from './RoomFixtures'

class ModelBoundary extends Component<
  { children: ReactNode; fallback: ReactNode },
  { failed: boolean }
> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}
function ProductModel({ url, object }: { url: string; object: WorkspaceObject }) {
  const { scene } = useGLTF(url)
  // Shared GLTF geometries/materials belong to Drei's cache, not this clone.
  const owned = useMemo(() => {
    const clone = scene.clone(true),
      materials: MeshStandardMaterial[] = []
    clone.traverse((node) => {
      if (node instanceof Mesh && node.material instanceof MeshStandardMaterial) {
        const material = node.material.clone()
        if (material.name === 'body') {
          if (object.color) material.color.set(object.color)
          if (object.surface) material.roughness = object.surface === 'glossy' ? 0.18 : 0.6
        }
        node.material = material
        materials.push(material)
      }
    })
    return { clone, materials }
  }, [scene, object.color, object.surface])
  useEffect(
    () => () => {
      owned.materials.forEach((m) => m.dispose())
    },
    [owned],
  )
  const clone = owned.clone
  const bounds = useMemo(() => new Box3().setFromObject(clone), [clone])
  const { scale, position } = modelFit(bounds, object)
  return (
    <group scale={scale}>
      <primitive object={clone} position={position} dispose={null} />
    </group>
  )
}
function Furniture({
  object: o,
  config: c,
  open,
}: {
  object: WorkspaceObject
  config: Config
  open: boolean
}) {
  const colors = useSceneColors(),
    [w, h, d] = [o.w / 100, o.h / 100, o.d / 100]
  const p = catalogProduct(o.product),
    type = p?.moduleType ?? '',
    front = p?.frontLayout ?? ''
  const isOpen = ['raf', 'bos', 'sise', 'tepsi'].includes(front) || /RAF|BOS/.test(type)
  const drawer = /c3|c2|c1|cop|tencere|cekme/.test(front)
  if (w <= 0.036 || d <= 0.04 || h <= 0.12 || type.includes('DOLGU'))
    return <Boards color={o.color ?? colorHex(c.o)} items={[{ p: [0, h / 2, 0], s: [w, h, d] }]} />
  const panels: Board[] = [
    { p: [-(w - 0.018) / 2, h / 2, 0], s: [0.018, h, d] },
    { p: [(w - 0.018) / 2, h / 2, 0], s: [0.018, h, d] },
    { p: [0, 0.009, 0], s: [w, 0.018, d] },
    { p: [0, h - 0.009, 0], s: [w, 0.018, d] },
    { p: [0, h / 2, -d / 2 + 0.004], s: [w, h, 0.008] },
  ]
  for (let i = 1; i < (o.kind === 'tall' ? 5 : 3); i++)
    panels.push({
      p: [0, (h * i) / (o.kind === 'tall' ? 5 : 3), 0],
      s: [w - 0.036, 0.018, d - 0.04],
    })
  const segments = drawer ? 3 : o.kind === 'tall' ? 2 : 1
  const leaves = !drawer && /kk/.test(front) ? 2 : 1
  return (
    <>
      <Boards
        items={panels}
        color={c.o.govde === 'ahsap' ? palette.mese.hex : palette['kirik-beyaz'].hex}
        wood={c.o.govde === 'ahsap'}
      />
      {!isOpen
        ? Array.from({ length: segments }, (_, i) =>
            Array.from({ length: leaves }, (_, leaf) => (
              <Front
                textureId={c.studio?.front}
                key={`${i}-${leaf}`}
                x={((leaf - (leaves - 1) / 2) * w) / leaves}
                y={(h * (i + 0.5)) / segments}
                w={w / leaves}
                h={h / segments}
                depth={d}
                type={
                  drawer
                    ? 'cekmece'
                    : front === 'cam'
                      ? 'cam'
                      : front === 'kald'
                        ? 'klapa'
                        : 'kapak'
                }
                color={o.color ?? colorHex(c.o)}
                options={c.o}
                open={open}
                selected={false}
                localOpen={false}
                onSelect={() => {}}
                onToggle={() => {}}
                onHover={() => {}}
              />
            )),
          )
        : null}
      {['base', 'island'].includes(o.kind) ? (
        <mesh position={[0, h + 0.02, 0.015]} castShadow receiveShadow>
          <boxGeometry args={[w + 0.03, 0.04, d + 0.04]} />
          <CatalogMaterial id={c.studio?.countertop} width={w} height={d} color={colors.counter} />
        </mesh>
      ) : null}
      {/FIRIN|ANK/.test(type) ? (
        <Boards
          color={palette.siyah.hex}
          roughness={0.18}
          items={[
            {
              p: [0, h * 0.5, d / 2 + 0.024],
              s: [Math.max(0.05, w - 0.08), Math.min(0.58, h * 0.6), 0.018],
            },
          ]}
        />
      ) : null}
    </>
  )
}
function ParametricObject({
  object: o,
  config: c,
  open,
}: {
  object: WorkspaceObject
  config: Config
  open: boolean
}) {
  const colors = useSceneColors(),
    [w, h, d] = [o.w / 100, o.h / 100, o.d / 100]
  const environment = environmentFor(c)
  if (['shower', 'bath', 'towelRadiator', 'vent'].includes(o.kind))
    return <RoomFixtures object={o} />
  if (['base', 'wallCabinet', 'tall', 'island', 'cabinetProduct'].includes(o.kind))
    return <Furniture object={o} config={c} open={open} />
  if (o.kind === 'table')
    return (
      <>
        <Boards color={palette.mese.hex} wood items={[{ p: [0, h - 0.025, 0], s: [w, 0.05, d] }]} />
        <Boards
          color={colors.metal}
          items={[-1, 1].flatMap((x) =>
            [-1, 1].map((z): Board => ({
              p: [x * Math.max(0, w / 2 - 0.08), h / 2, z * Math.max(0, d / 2 - 0.08)],
              s: [Math.min(0.045, w / 3), Math.max(0.001, h - 0.05), Math.min(0.045, d / 3)],
            })),
          )}
        />
      </>
    )
  if (o.kind === 'window' || o.kind === 'door' || o.kind === 'niche') {
    if (w < 0.12 || h < 0.12)
      return <Boards color={colors.light} items={[{ p: [0, h / 2, 0], s: [w, h, d] }]} />
    const wood = woodFinishes.find((item) => item.value === environment.doorWood)
    const frameColor = o.kind === 'door' ? (wood?.hex ?? environment.doorPaint) : colors.light
    return (
      <>
        <Boards
          color={frameColor}
          wood={o.kind === 'door' && Boolean(wood)}
          items={[
            { p: [-w / 2 + 0.025, h / 2, 0], s: [0.05, h, d] },
            { p: [w / 2 - 0.025, h / 2, 0], s: [0.05, h, d] },
            { p: [0, h - 0.025, 0], s: [w, 0.05, d] },
            { p: [0, 0.025, 0], s: [w, 0.05, d] },
            ...(o.kind === 'window'
              ? [{ p: [0, h / 2, 0], s: [0.035, h, d] } satisfies Board]
              : []),
          ]}
        />
        {o.kind === 'door' && wood ? (
          <Boards
            color={frameColor}
            wood
            items={[{ p: [0, h / 2, 0], s: [Math.max(0.02, w - 0.1), h - 0.1, 0.025] }]}
          />
        ) : (
          <mesh
            name={o.kind === 'door' ? 'rtm-door-leaf' : 'rtm-window-pane'}
            position={[0, h / 2, 0]}
          >
            <boxGeometry args={[Math.max(0.02, w - 0.1), h - 0.1, 0.012]} />
            <meshPhysicalMaterial
              color={o.kind === 'door' ? frameColor : '#afc2cd'}
              transparent={o.kind !== 'door'}
              opacity={o.kind === 'door' ? 1 : 0.32}
              roughness={0.2}
              metalness={0.15}
            />
          </mesh>
        )}
        {o.kind === 'door' ? (
          <Boards
            color={colors.metal}
            items={[{ p: [w / 2 - 0.13, h * 0.48, d / 2 + 0.03], s: [0.12, 0.018, 0.025] }]}
          />
        ) : null}
        {o.kind === 'window' && environment.curtain !== 'none' ? (
          <group name={`rtm-curtain-${environment.curtain}`}>
            <Boards
              color={colors.metal}
              items={[{ p: [0, h + 0.07, d / 2 + 0.07], s: [w + 0.14, 0.025, 0.025] }]}
            />
            {environment.curtain === 'roller' ? (
              <mesh position={[0, h * 0.75, d / 2 + 0.075]}>
                <boxGeometry args={[w - 0.04, h * 0.5, 0.015]} />
                <meshStandardMaterial color="#e8dfd0" roughness={0.95} />
              </mesh>
            ) : (
              [-1, 1].flatMap((side) =>
                Array.from({ length: 8 }, (_, i) => (
                  <mesh
                    key={`${side}-${i}`}
                    position={[
                      side * (w / 2 - w * 0.28 + i * w * 0.035),
                      h / 2,
                      d / 2 + 0.075 + Math.sin((i * Math.PI) / 2) * 0.016,
                    ]}
                  >
                    <planeGeometry args={[w * 0.045, h + 0.08]} />
                    <meshStandardMaterial
                      color="#f5f0e7"
                      transparent
                      opacity={0.65}
                      roughness={1}
                      side={DoubleSide}
                      depthWrite={false}
                    />
                  </mesh>
                )),
              )
            )}
          </group>
        ) : null}
      </>
    )
  }
  if (['water', 'drain', 'gas', 'outlet'].includes(o.kind))
    return (
      <>
        <mesh position={[0, h / 2, 0]}>
          <boxGeometry args={[w, h, d]} />
          <meshStandardMaterial
            color={o.kind === 'water' ? '#447cb1' : o.kind === 'gas' ? '#ce9e3b' : colors.metal}
          />
        </mesh>
        <Html position={[0, h + 0.08, 0]} center style={{ pointerEvents: 'none' }}>
          <span className="dc-object-label">{objectNames[o.kind]}</span>
        </Html>
      </>
    )
  if (o.kind === 'toilet')
    return (
      <>
        <mesh position={[0, h * 0.5, 0]} scale={[w, h * 0.9, d]}>
          <sphereGeometry args={[0.5, 20, 12]} />
          <meshStandardMaterial color={colors.light} roughness={0.18} />
        </mesh>
        <Boards
          color={colors.light}
          items={[{ p: [0, h * 0.8, -d * 0.3], s: [w * 0.8, h * 0.4, d * 0.25] }]}
        />
      </>
    )
  if (o.kind === 'fridge')
    return (
      <group name="rtm-fridge">
        <Boards
          color={o.color ?? palette.antrasit.hex}
          metalness={0.55}
          roughness={0.3}
          items={[{ p: [0, h / 2, 0], s: [w, h, d] }]}
        />
        <Boards
          color={o.color ?? '#24282b'}
          metalness={0.35}
          roughness={0.22}
          items={[
            {
              p: [0, h * 0.665, d / 2 + 0.012],
              s: [Math.max(0.001, w - 0.014), Math.max(0.001, h * 0.66 - 0.016), 0.024],
            },
            {
              p: [0, h * 0.165, d / 2 + 0.012],
              s: [Math.max(0.001, w - 0.014), Math.max(0.001, h * 0.33 - 0.018), 0.024],
            },
          ]}
        />
        <Boards
          color={colors.metal}
          metalness={0.8}
          items={[
            { p: [w * 0.36, h * 0.48, d / 2 + 0.05], s: [0.016, h * 0.23, 0.024] },
            { p: [w * 0.36, h * 0.22, d / 2 + 0.05], s: [0.016, h * 0.14, 0.024] },
          ]}
        />
      </group>
    )
  return <Boards color={colors.wall} plaster items={[{ p: [0, h / 2, 0], s: [w, h, d] }]} />
}
function ObjectOutline({ object }: { object: WorkspaceObject }) {
  const colors = useSceneColors()
  const points = useMemo(() => {
    const w = object.w / 200 + 0.005,
      d = object.d / 200 + 0.005,
      h = object.h / 100
    const corners = [
      [-w, 0, -d],
      [w, 0, -d],
      [w, 0, d],
      [-w, 0, d],
      [-w, h, -d],
      [w, h, -d],
      [w, h, d],
      [-w, h, d],
    ]
    return new Float32Array(
      [
        [0, 1],
        [1, 2],
        [2, 3],
        [3, 0],
        [4, 5],
        [5, 6],
        [6, 7],
        [7, 4],
        [0, 4],
        [1, 5],
        [2, 6],
        [3, 7],
      ].flatMap(([a, b]) => [...corners[a], ...corners[b]]),
    )
  }, [object.w, object.h, object.d])
  return (
    <lineSegments raycast={() => undefined} renderOrder={10}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[points, 3]} />
      </bufferGeometry>
      <lineBasicMaterial
        color={colors['triangle-three']}
        depthTest={false}
        depthWrite={false}
        toneMapped={false}
      />
    </lineSegments>
  )
}
export function WorkspaceObjects({
  config,
  open,
  selected,
  onSelect,
  onMove,
  editing,
  dimensions,
}: {
  config: Config
  open: boolean
  selected: string | null
  onSelect: (id: string) => void
  onMove: (id: string, x: number, z: number) => void
  editing: boolean
  dimensions: boolean
}) {
  const colors = useSceneColors()
  return (
    <>
      {config.studio?.objects
        .filter((o) => o.visible !== false)
        .map((o) => {
          const p = catalogProduct(o.product),
            model = p?.models?.reduce((best, next) =>
              Math.abs(next.width - o.w) < Math.abs(best.width - o.w) ? next : best,
            )
          const fallback = <ParametricObject object={o} config={config} open={open} />
          return (
            <Draggable
              key={o.id}
              config={config}
              object={o}
              enabled={editing}
              onSelect={() => onSelect(o.id)}
              onMove={(x, z) => onMove(o.id, x, z)}
            >
              <group rotation={[0, (o.rotation * Math.PI) / 180, 0]} name={`room-object-${o.id}`}>
                {model ? (
                  <ModelBoundary key={model.url} fallback={fallback}>
                    <Suspense fallback={fallback}>
                      <ProductModel url={model.url} object={o} />
                    </Suspense>
                  </ModelBoundary>
                ) : (
                  fallback
                )}
                {selected === o.id ? (
                  <>
                    <ObjectOutline object={o} />
                    <mesh position={[0, -0.005, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                      <ringGeometry
                        args={[
                          Math.max(o.w, o.d) / 200 + 0.04,
                          Math.max(o.w, o.d) / 200 + 0.055,
                          48,
                        ]}
                      />
                      <meshBasicMaterial color={colors.selection} depthTest={false} />
                    </mesh>
                    <Html
                      position={[0, o.h / 100 + 0.12, 0]}
                      center
                      zIndexRange={[5, 0]}
                      style={{ pointerEvents: 'none' }}
                    >
                      <span className="dc-object-label" data-room-object={o.id}>
                        {p?.name ?? objectNames[o.kind]}
                      </span>
                    </Html>
                    {dimensions ? <ObjectDimensions object={o} /> : null}
                  </>
                ) : null}
              </group>
            </Draggable>
          )
        })}
    </>
  )
}
