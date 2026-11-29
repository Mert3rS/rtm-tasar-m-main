'use client'

import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import { Vector3, type Group } from 'three'
import type { DimensionSpan } from '@/lib/configurator/measurements'
import { cabinetDimensions, objectDimensions } from '@/lib/configurator/measurements'
import type { Config } from '@/lib/configurator/config'
import type { WorkspaceObject } from '@/lib/configurator/workspaceSchema'
import { useSceneColors } from './SceneTheme'
import { reserveAnnotation } from './annotationLayout'

export function CabinetDimensions({ config }: { config: Config }) {
  const spans = useMemo(() => cabinetDimensions(config), [config])
  return <DimensionAnnotations spans={spans} />
}
export function ObjectDimensions({ object }: { object: WorkspaceObject }) {
  const { w, h, d } = object
  const spans = useMemo(() => objectDimensions({ w, h, d }), [w, h, d])
  return <DimensionAnnotations spans={spans} />
}

/** One GPU line batch; projected labels use no layout reads or per-frame React state. */
export function DimensionAnnotations({ spans }: { spans: DimensionSpan[] }) {
  const colors = useSceneColors()
  const group = useRef<Group>(null)
  const labels = useRef(new Map<string, HTMLSpanElement>())
  const vector = useMemo(() => new Vector3(), [])
  const points = useMemo(
    () =>
      new Float32Array(
        spans.flatMap(({ a, b, tick }) => [
          ...a,
          ...b,
          ...a.map((n, i) => n - tick[i]),
          ...a.map((n, i) => n + tick[i]),
          ...b.map((n, i) => n - tick[i]),
          ...b.map((n, i) => n + tick[i]),
        ]),
      ),
    [spans],
  )
  const ordered = useMemo(
    () => [...spans].sort((a, b) => Number(b.tone !== 'module') - Number(a.tone !== 'module')),
    [spans],
  )
  useFrame(({ camera, size, clock }) => {
    if (!group.current) return
    group.current.updateWorldMatrix(true, false)
    for (const span of ordered) {
      const node = labels.current.get(span.id)
      if (!node) continue
      vector.set(
        (span.a[0] + span.b[0]) / 2,
        (span.a[1] + span.b[1]) / 2 + 0.04,
        (span.a[2] + span.b[2]) / 2,
      )
      vector.applyMatrix4(group.current.matrixWorld).project(camera)
      const x = ((vector.x + 1) * size.width) / 2,
        y = ((1 - vector.y) * size.height) / 2
      const text = span.tone === 'total' ? `${span.title} · ${span.label}` : span.label
      const width = text.length * 6 + 12
      const visible =
        vector.z > -1 &&
        vector.z < 1 &&
        reserveAnnotation(camera, clock.elapsedTime, x, y, width, size.width, size.height)
      const visibility = visible ? 'visible' : 'hidden'
      if (node.style.visibility !== visibility) node.style.visibility = visibility
    }
  })
  return (
    <group ref={group} name="dimension-annotations">
      <lineSegments raycast={() => undefined} renderOrder={10}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[points, 3]} />
        </bufferGeometry>
        <lineBasicMaterial
          color={colors['measure-line']}
          transparent
          opacity={0.8}
          depthTest={false}
          depthWrite={false}
          toneMapped={false}
        />
      </lineSegments>
      {spans.map((span) => (
        <Html
          key={span.id}
          center
          zIndexRange={[4, 0]}
          position={[
            (span.a[0] + span.b[0]) / 2,
            (span.a[1] + span.b[1]) / 2 + 0.04,
            (span.a[2] + span.b[2]) / 2,
          ]}
          style={{ pointerEvents: 'none' }}
        >
          <span
            ref={(node) => {
              if (node) labels.current.set(span.id, node)
              else labels.current.delete(span.id)
            }}
            className="dc-dimension-chip"
            data-tone={span.tone}
            data-dimension={span.id}
            title={span.title}
          >
            {span.tone === 'total' ? `${span.title} · ` : ''}
            {span.label}
          </span>
        </Html>
      ))}
    </group>
  )
}
