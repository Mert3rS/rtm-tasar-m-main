'use client'

import { useMemo, useRef } from 'react'
import { Html } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { Vector3, type Group } from 'three'
import type { MeasurePoint } from '@/lib/configurator/measurements'
import { reserveAnnotation } from './annotationLayout'

export function SceneAnnotation({
  position,
  text,
  color,
  edge,
  station,
}: {
  position: MeasurePoint
  text: string
  color?: string
  edge?: string
  station?: string
}) {
  const group = useRef<Group>(null),
    label = useRef<HTMLSpanElement>(null)
  const vector = useMemo(() => new Vector3(), [])
  useFrame(({ camera, size, clock }) => {
    if (!group.current || !label.current) return
    group.current.getWorldPosition(vector).project(camera)
    const x = ((vector.x + 1) * size.width) / 2,
      y = ((1 - vector.y) * size.height) / 2
    const visible =
      vector.z > -1 &&
      vector.z < 1 &&
      reserveAnnotation(
        camera,
        clock.elapsedTime,
        x,
        y,
        text.length * 6 + 18,
        size.width,
        size.height,
      )
    const visibility = visible ? 'visible' : 'hidden'
    if (label.current.style.visibility !== visibility) label.current.style.visibility = visibility
  })
  return (
    <group ref={group} position={position}>
      <Html center zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
        <span
          ref={label}
          className={station ? 'dc-station-chip' : 'dc-triangle-chip'}
          data-work-edge={edge}
          data-work-station={station}
          style={color ? { borderColor: color } : undefined}
        >
          {text}
        </span>
      </Html>
    </group>
  )
}
