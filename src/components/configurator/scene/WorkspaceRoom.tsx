'use client'

import { useEffect, useMemo } from 'react'
import { Object3D, Path, Shape, ShapeGeometry } from 'three'
import { colorHex, palette, type Config } from '@/lib/configurator/config'
import { roomBounds, roomFor } from '@/lib/configurator/workspace'
import {
  environmentFor,
  kelvinColors,
  wallOpenings,
  type WallSide,
} from '@/lib/configurator/roomEnvironment'
import { kitchenGeometry, kitchenHeight } from '@/lib/configurator/kitchen'
import { bathroomGeometry } from '@/lib/configurator/bathroom'
import { tvGeometry } from '@/lib/configurator/tv'
import type { ScenePreferences } from '@/lib/configurator/scenePreferences'
import { CatalogMaterial } from './CatalogMaterial'
import { Boards, type Board } from './CabinetParts'
import { useSceneColors } from './SceneTheme'

function RoomWall({
  config: c,
  side,
  color,
  material,
}: {
  config: Config
  side: WallSide
  color: string
  material?: string
}) {
  const room = roomFor(c),
    b = roomBounds(c)
  const width = (side === 'back' || side === 'front' ? room.width : room.depth) / 100
  const h = room.height / 100
  const openings = useMemo(() => wallOpenings(c, side), [c, side])
  const geometry = useMemo(() => {
    const shape = new Shape()
    shape.moveTo(0, 0)
    shape.lineTo(width, 0)
    shape.lineTo(width, h)
    shape.lineTo(0, h)
    shape.closePath()
    for (const opening of openings) {
      const x = opening.x / 100,
        y = opening.y / 100,
        w = opening.width / 100,
        height = opening.height / 100
      const hole = new Path()
      hole.moveTo(x, y)
      hole.lineTo(x, y + height)
      hole.lineTo(x + w, y + height)
      hole.lineTo(x + w, y)
      hole.closePath()
      shape.holes.push(hole)
    }
    const result = new ShapeGeometry(shape),
      positions = result.getAttribute('position'),
      uv = result.getAttribute('uv')
    for (let i = 0; i < positions.count; i++)
      uv.setXY(i, positions.getX(i) / width, positions.getY(i) / h)
    return result
  }, [width, h, openings])
  useEffect(() => () => geometry.dispose(), [geometry])
  const x = side === 'back' || side === 'left' ? b.left : b.right
  const z = side === 'back' || side === 'right' ? b.back : b.front
  const rotation =
    side === 'back' ? 0 : side === 'left' ? Math.PI / 2 : side === 'right' ? -Math.PI / 2 : Math.PI
  return (
    <mesh
      name={`rtm-wall-${side}`}
      position={[x / 100, 0, z / 100]}
      rotation={[0, rotation, 0]}
      geometry={geometry}
      receiveShadow
    >
      <CatalogMaterial id={material} width={width} height={h} color={color} />
    </mesh>
  )
}

function UpperClosure({ config: c }: { config: Config }) {
  const room = roomFor(c),
    env = environmentFor(c),
    colors = useSceneColors()
  if (!env.closeUpper || (c.k && !c.o.ust)) return null
  const top = c.k
    ? kitchenHeight(c)
    : c.bathroom
      ? bathroomGeometry(c).top
      : c.tvUnit
        ? tvGeometry(c).top
        : c.d.h
  const upper = (top + (!c.bathroom && !c.tvUnit && c.o.baza === 'asma' ? 25 : 0)) / 100
  const height = room.height / 100 - upper
  if (height < 0.01) return null
  const depth = c.k ? kitchenGeometry(c).upperDepth / 100 : Math.min(0.35, c.d.d / 100)
  const back = -c.d.d / 200
  const boards: Board[] = [
    { p: [0, upper + height / 2, back + depth / 2], s: [c.d.w / 100, height, depth] },
  ]
  if (c.k && c.k.layout !== 'straight') {
    const side = c.k.layout === 'left' ? -1 : 1,
      length = (c.k.length - c.d.d) / 100
    boards.push({
      p: [side * (c.d.w / 200 - depth / 2), upper + height / 2, c.d.d / 200 + length / 2],
      s: [depth, height, length],
    })
  }
  return (
    <group name="rtm-presentation-upper-closure">
      <Boards
        items={boards}
        color={
          c.o.govde === 'beyaz'
            ? colors.light
            : c.o.govde === 'antrasit'
              ? palette.antrasit.hex
              : c.o.govde === 'ahsap'
                ? palette.mese.hex
                : colorHex(c.o)
        }
      />
    </group>
  )
}

function Ceiling({ config: c }: { config: Config }) {
  const room = roomFor(c),
    b = roomBounds(c),
    env = environmentFor(c)
  const w = room.width / 100,
    d = room.depth / 100,
    h = room.height / 100
  const x = b.centerX / 100,
    z = b.centerZ / 100
  const night = env.light === 'night',
    light = kelvinColors[env.kelvin]
  const lightTarget = useMemo(() => {
    const target = new Object3D()
    target.position.set(x, 0, z)
    return target
  }, [x, z])
  const trim = env.ceiling === 'tray' ? 0.24 : 0.075
  const perimeter: Board[] = [
    { p: [x, h - trim / 2, b.back / 100 + trim / 2], s: [w, trim, trim] },
    { p: [x, h - trim / 2, b.front / 100 - trim / 2], s: [w, trim, trim] },
    { p: [b.left / 100 + trim / 2, h - trim / 2, z], s: [trim, trim, d] },
    { p: [b.right / 100 - trim / 2, h - trim / 2, z], s: [trim, trim, d] },
  ]
  return (
    <group name="rtm-ceiling">
      <mesh position={[x, h, z]} rotation={[Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[w, d]} />
        <meshStandardMaterial color="#eeeae2" roughness={0.9} />
      </mesh>
      {env.ceiling !== 'flat' ? <Boards color="#eeeae2" items={perimeter} /> : null}
      {env.ceiling === 'tray'
        ? perimeter.map((board, i) => (
            <mesh key={i} position={[board.p[0], h - trim + 0.02, board.p[2]]}>
              <boxGeometry args={[board.s[0], 0.015, board.s[2]]} />
              <meshStandardMaterial
                color={light}
                emissive={light}
                emissiveIntensity={night ? 2 : 0.12}
              />
            </mesh>
          ))
        : null}
      {env.fixtures.includes('recessed')
        ? [-1, 1].flatMap((ix) =>
            [-1, 0, 1].map((iz) => (
              <group
                key={`${ix}-${iz}`}
                position={[x + ix * w * 0.26, h - 0.01, z + iz * d * 0.28]}
                rotation={[Math.PI / 2, 0, 0]}
              >
                <mesh>
                  <circleGeometry args={[0.073, 20]} />
                  <meshStandardMaterial color="#b9b8b4" />
                </mesh>
                <mesh position={[0, 0, 0.002]}>
                  <circleGeometry args={[0.053, 20]} />
                  <meshStandardMaterial
                    color={night ? light : '#f7f6ef'}
                    emissive={light}
                    emissiveIntensity={night ? 3 : 0.05}
                  />
                </mesh>
              </group>
            )),
          )
        : null}
      {env.fixtures.includes('track') ? (
        <group name="rtm-track-lights">
          <Boards
            color="#33383a"
            items={[{ p: [x, h - 0.055, z], s: [Math.min(2.2, w * 0.6), 0.045, 0.055] }]}
          />
          {[-0.65, 0, 0.65].map((offset) => (
            <group key={offset} position={[x + offset, h - 0.14, z]}>
              <mesh>
                <cylinderGeometry args={[0.045, 0.045, 0.14, 12]} />
                <meshStandardMaterial color="#33383a" />
              </mesh>
              <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, -0.072, 0]}>
                <circleGeometry args={[0.035, 12]} />
                <meshStandardMaterial
                  color={light}
                  emissive={light}
                  emissiveIntensity={night ? 3 : 0.05}
                />
              </mesh>
            </group>
          ))}
        </group>
      ) : null}
      {env.fixtures.includes('pendant') ? (
        <group name="rtm-pendant" position={[x, 0, z + d * 0.12]}>
          <mesh position={[0, h - 0.3, 0]}>
            <cylinderGeometry args={[0.005, 0.005, 0.6, 6]} />
            <meshStandardMaterial color="#34383a" />
          </mesh>
          <mesh position={[0, h - 0.67, 0]}>
            <coneGeometry args={[0.19, 0.2, 24]} />
            <meshStandardMaterial color="#34383a" />
          </mesh>
          <mesh position={[0, h - 0.773, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.17, 24]} />
            <meshStandardMaterial
              color={light}
              emissive={light}
              emissiveIntensity={night ? 2 : 0.05}
            />
          </mesh>
          {night ? (
            <pointLight
              color={light}
              position={[0, h - 0.84, 0]}
              intensity={8}
              distance={5}
              decay={2}
            />
          ) : null}
        </group>
      ) : null}
      {night &&
      (env.fixtures.includes('recessed') ||
        env.fixtures.includes('track') ||
        env.ceiling === 'tray') ? (
        <spotLight
          name="rtm-room-light"
          target={lightTarget}
          color={light}
          position={[x, h - 0.12, z]}
          intensity={40}
          angle={1.25}
          penumbra={0.8}
          distance={Math.max(w, d) * 1.8}
          decay={2}
        />
      ) : null}
      <primitive object={lightTarget} />
    </group>
  )
}

function SurfaceDecor({ config: c }: { config: Config }) {
  if (!environmentFor(c).decor) return null
  const g = c.k ? kitchenGeometry(c) : undefined
  const unit = g?.modules.find(
    (u) => u.width > 40 && u !== g.sink && u !== g.hob && !['sink', 'dishwasher'].includes(u.kind),
  )
  if (g && !unit) return null
  const x = unit ? unit.x / 100 : c.d.w / 400,
    y =
      (c.bathroom
        ? bathroomGeometry(c).counter
        : c.tvUnit
          ? tvGeometry(c).counter
          : c.d.h + (c.o.baza === 'asma' ? 25 : 0)) /
        100 +
      (c.k ? 0.04 : 0)
  return (
    <group name="rtm-presentation-decor" position={[x, y, -c.d.d / 400]}>
      <mesh position={[0, 0.075, 0]}>
        <cylinderGeometry args={[0.075, 0.055, 0.15, 16]} />
        <meshStandardMaterial color="#bd9f7d" roughness={0.8} />
      </mesh>
      {[0, 1, 2, 3, 4].map((i) => (
        <mesh
          key={i}
          position={[Math.sin(i * 2) * 0.06, 0.22 + i * 0.012, Math.cos(i * 2) * 0.05]}
          rotation={[0.35, i, 0.3]}
          scale={[0.045, 0.12, 0.025]}
        >
          <sphereGeometry args={[1, 10, 8]} />
          <meshStandardMaterial color="#537354" roughness={0.9} />
        </mesh>
      ))}
    </group>
  )
}

function CabinetLighting({ config: c }: { config: Config }) {
  const env = environmentFor(c)
  if (c.k || !env.fixtures.includes('underCabinet')) return null
  const upper = c.bathroom ? bathroomGeometry(c).upper : c.tvUnit ? tvGeometry(c).upper : []
  const y = upper.length
    ? Math.min(...upper.map((unit) => unit.bottom)) / 100 - 0.02
    : c.d.h / 100 + (c.o.baza === 'asma' ? 0.25 : 0) - 0.02
  const color = kelvinColors[env.kelvin]
  return (
    <group name="rtm-cabinet-lighting">
      <mesh position={[0, y, c.d.d / 200 - 0.04]}>
        <boxGeometry args={[c.d.w / 100, 0.008, 0.015]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={env.light === 'night' ? 3 : 0.2}
        />
      </mesh>
      {env.light === 'night' ? (
        <pointLight
          position={[0, y - 0.08, c.d.d / 200]}
          color={color}
          intensity={2}
          distance={2.5}
          decay={2}
        />
      ) : null}
    </group>
  )
}

export function WorkspaceRoom({
  config: c,
  preferences,
  openView = false,
  presentation = false,
}: {
  config: Config
  preferences: ScenePreferences
  openView?: boolean
  presentation?: boolean
}) {
  const room = roomFor(c),
    b = roomBounds(c),
    colors = useSceneColors(),
    env = environmentFor(c)
  const w = room.width / 100,
    d = room.depth / 100
  const walls: WallSide[] = openView
    ? ['back', 'left', 'right']
    : ['back', 'left', 'right', 'front']
  return (
    <group name="rtm-room">
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[b.centerX / 100, 0, b.centerZ / 100]}
        receiveShadow
      >
        <planeGeometry
          args={[
            presentation ? Math.max(20, w + 10) : w + 0.2,
            presentation ? Math.max(20, d + 10) : d + 0.2,
          ]}
        />
        <CatalogMaterial
          id={preferences.textured ? room.floor : undefined}
          width={w}
          height={d}
          color={preferences.floor ?? colors.floor}
        />
      </mesh>
      {walls.map((side) => (
        <RoomWall
          key={side}
          config={c}
          side={side}
          color={
            env.accentWall === side
              ? env.accentPaint
              : (env.wallPaint ?? preferences.wall ?? colors.wall)
          }
          material={env.accentWall === side || env.wallPaint ? undefined : room.wall}
        />
      ))}
      <group name="rtm-partitions">
        {room.partitions?.map((wall) => (
          <group
            key={wall.id}
            name={`rtm-partition-${wall.id}`}
            position={[
              (b.left + (wall.ax + wall.bx) / 2) / 100,
              0,
              (b.back + (wall.az + wall.bz) / 2) / 100,
            ]}
            rotation={[0, -Math.atan2(wall.bz - wall.az, wall.bx - wall.ax), 0]}
          >
            <Boards
              color={env.wallPaint ?? preferences.wall ?? colors.wall}
              plaster
              items={[
                {
                  p: [0, wall.height / 200, 0],
                  s: [
                    Math.hypot(wall.bx - wall.ax, wall.bz - wall.az) / 100,
                    wall.height / 100,
                    wall.thickness / 100,
                  ],
                },
              ]}
            />
          </group>
        ))}
      </group>
      <Boards
        color={env.wallPaint ?? preferences.wall ?? colors.wall}
        items={[
          { p: [b.centerX / 100, 0.04, b.back / 100 + 0.006], s: [w, 0.08, 0.012] },
          { p: [b.left / 100 + 0.006, 0.04, b.centerZ / 100], s: [0.012, 0.08, d] },
          { p: [b.right / 100 - 0.006, 0.04, b.centerZ / 100], s: [0.012, 0.08, d] },
        ]}
      />
      <Ceiling config={c} />
      <UpperClosure config={c} />
      <SurfaceDecor config={c} />
      <CabinetLighting config={c} />
    </group>
  )
}
