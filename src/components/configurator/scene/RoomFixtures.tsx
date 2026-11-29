'use client'

import { DoubleSide } from 'three'
import type { WorkspaceObject } from '@/lib/configurator/workspaceSchema'
import { Boards, type Board } from './CabinetParts'
import { useSceneColors } from './SceneTheme'

/** Unbranded room fixtures in metres; the plan consumes these same object dimensions. */
export function RoomFixtures({ object: o }: { object: WorkspaceObject }) {
  const colors = useSceneColors(),
    [w, h, d] = [o.w / 100, o.h / 100, o.d / 100]
  if (w < 0.1 || h < 0.1 || d < 0.05)
    return <Boards color={colors.light} items={[{ p: [0, h / 2, 0], s: [w, h, d] }]} />
  if (o.kind === 'shower')
    return (
      <group name="rtm-shower">
        <Boards color={colors.light} items={[{ p: [0, 0.025, 0], s: [w, 0.05, d] }]} />
        <Boards
          color={colors.metal}
          metalness={0.7}
          items={[
            { p: [-w / 2 + 0.012, h / 2, d / 2 - 0.012], s: [0.024, h, 0.024] },
            { p: [w / 2 - 0.012, h / 2, d / 2 - 0.012], s: [0.024, h, 0.024] },
            { p: [w / 2 - 0.012, h / 2, -d / 2 + 0.012], s: [0.024, h, 0.024] },
            { p: [0, h - 0.012, d / 2 - 0.012], s: [w, 0.024, 0.024] },
            { p: [w / 2 - 0.012, h - 0.012, 0], s: [0.024, 0.024, d] },
          ]}
        />
        <mesh position={[0, h / 2, d / 2 - 0.012]}>
          <planeGeometry args={[w - 0.024, h - 0.04]} />
          <meshPhysicalMaterial
            color="#bfd9e5"
            transparent
            opacity={0.22}
            roughness={0.12}
            side={DoubleSide}
            depthWrite={false}
          />
        </mesh>
        <mesh position={[w / 2 - 0.012, h / 2, 0]} rotation={[0, Math.PI / 2, 0]}>
          <planeGeometry args={[d - 0.024, h - 0.04]} />
          <meshPhysicalMaterial
            color="#bfd9e5"
            transparent
            opacity={0.22}
            roughness={0.12}
            side={DoubleSide}
            depthWrite={false}
          />
        </mesh>
        <Boards
          color={colors.metal}
          metalness={0.8}
          items={[
            { p: [-w * 0.2, h * 0.5, -d / 2 + 0.04], s: [0.018, h * 0.8, 0.018] },
            { p: [-w * 0.2, h * 0.9, -d / 2 + 0.12], s: [0.14, 0.018, 0.2] },
            { p: [0.04, h * 0.5, d / 2 + 0.012], s: [0.014, 0.18, 0.024] },
          ]}
        />
      </group>
    )
  if (o.kind === 'bath')
    return (
      <group name="rtm-bath">
        <Boards
          color={colors.light}
          roughness={0.18}
          items={[
            { p: [0, 0.025, 0], s: [w, 0.05, d] },
            { p: [0, h / 2, -d / 2 + 0.04], s: [w, h, 0.08] },
            { p: [0, h / 2, d / 2 - 0.04], s: [w, h, 0.08] },
            { p: [-w / 2 + 0.04, h / 2, 0], s: [0.08, h, d] },
            { p: [w / 2 - 0.04, h / 2, 0], s: [0.08, h, d] },
          ]}
        />
        <mesh position={[w * 0.3, 0.052, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.025, 16]} />
          <meshStandardMaterial color={colors.metal} metalness={0.8} />
        </mesh>
      </group>
    )
  if (o.kind === 'towelRadiator') {
    const boards: Board[] = [
      { p: [-w / 2 + 0.02, h / 2, 0], s: [0.025, h, d * 0.6] },
      { p: [w / 2 - 0.02, h / 2, 0], s: [0.025, h, d * 0.6] },
      ...Array.from({ length: 12 }, (_, i): Board => ({
        p: [0, (h * (i + 1)) / 13, 0],
        s: [w, 0.018, d * 0.6],
      })),
    ]
    return (
      <group name="rtm-towel-radiator">
        <Boards color={colors.metal} items={boards} metalness={0.8} />
      </group>
    )
  }
  return (
    <group name="rtm-vent">
      <Boards color={colors.light} items={[{ p: [0, h / 2, 0], s: [w, h, d] }]} />
      <Boards
        color={colors.metal}
        items={Array.from({ length: 6 }, (_, i): Board => ({
          p: [0, (h * (i + 1)) / 7, d / 2 + 0.002],
          s: [w * 0.8, 0.012, 0.008],
        }))}
      />
    </group>
  )
}
