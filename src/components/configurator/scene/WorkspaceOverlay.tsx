'use client'

import { useEffect, useMemo, useState } from 'react'
import { Html, Line } from '@react-three/drei'
import { useThree } from '@react-three/fiber'
import { Plane, Raycaster, Vector2, Vector3 } from 'three'
import type { Config } from '@/lib/configurator/config'
import { workTriangle, formatCentimetres, type MeasurePoint } from '@/lib/configurator/measurements'
import { useSceneColors } from './SceneTheme'
import { SceneAnnotation } from './SceneAnnotation'

function Segment({
  a,
  b,
  label,
  color,
  id,
}: {
  a: MeasurePoint
  b: MeasurePoint
  label: string
  color: string
  id?: string
}) {
  return (
    <>
      <Line
        points={[a, b]}
        color={color}
        lineWidth={2.5}
        depthTest={false}
        raycast={() => undefined}
      />
      <SceneAnnotation
        position={[(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 0.1, (a[2] + b[2]) / 2]}
        text={label}
        color={color}
        edge={id}
      />
    </>
  )
}

function DistanceMeasure() {
  const { get, invalidate } = useThree()
  const activeControls = useThree((s) => s.controls)
  const colors = useSceneColors()
  const [points, setPoints] = useState<MeasurePoint[]>([])
  useEffect(() => {
    const controls = get().controls
    const canvas = get().gl.domElement
    const oldCursor = canvas.style.cursor
    const wasEnabled = controls && 'enabled' in controls ? Boolean(controls.enabled) : true
    const ray = new Raycaster(),
      pointer = new Vector2(),
      point = new Vector3()
    const plane = new Plane(new Vector3(0, 1, 0), -0.045)
    let start: { x: number; y: number; id: number } | null = null
    canvas.style.cursor = 'crosshair'
    if (controls && 'enabled' in controls) controls.enabled = false
    const down = (event: PointerEvent) => {
      if (event.button !== 0 || !event.isPrimary) return
      event.preventDefault()
      event.stopImmediatePropagation()
      start = { x: event.clientX, y: event.clientY, id: event.pointerId }
      canvas.setPointerCapture(event.pointerId)
    }
    const up = (event: PointerEvent) => {
      if (!start || event.pointerId !== start.id) return
      event.preventDefault()
      event.stopImmediatePropagation()
      const tapped = Math.hypot(event.clientX - start.x, event.clientY - start.y) < 8
      start = null
      if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId)
      if (!tapped) return
      const rect = canvas.getBoundingClientRect()
      pointer.set(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        (-(event.clientY - rect.top) / rect.height) * 2 + 1,
      )
      ray.setFromCamera(pointer, get().camera)
      if (ray.ray.intersectPlane(plane, point)) {
        const next: MeasurePoint = [point.x, 0.045, point.z]
        setPoints((old) => (old.length === 1 ? [old[0], next] : [next]))
        invalidate()
      }
    }
    const cancel = () => {
      if (start && canvas.hasPointerCapture(start.id)) canvas.releasePointerCapture(start.id)
      start = null
    }
    canvas.addEventListener('pointerdown', down, true)
    canvas.addEventListener('pointerup', up, true)
    canvas.addEventListener('pointercancel', cancel)
    window.addEventListener('blur', cancel)
    return () => {
      cancel()
      canvas.removeEventListener('pointerdown', down, true)
      canvas.removeEventListener('pointerup', up, true)
      canvas.removeEventListener('pointercancel', cancel)
      window.removeEventListener('blur', cancel)
      canvas.style.cursor = oldCursor
      if (controls && 'enabled' in controls) controls.enabled = wasEnabled
      invalidate()
    }
  }, [activeControls, get, invalidate])
  return (
    <group name="distance-measure">
      {points.map((p, index) => (
        <mesh key={index} position={p} raycast={() => undefined}>
          <sphereGeometry args={[0.025, 10, 8]} />
          <meshBasicMaterial color={colors.selection} depthTest={false} />
        </mesh>
      ))}
      {points.length === 2 ? (
        <Segment
          a={points[0]}
          b={points[1]}
          color={colors.selection}
          label={formatCentimetres(
            Math.hypot(points[0][0] - points[1][0], points[0][2] - points[1][2]) * 100,
          )}
        />
      ) : null}
      {points.length === 1 ? (
        <Html position={points[0]} center zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
          <span className="dc-triangle-chip">İkinci noktayı seçin</span>
        </Html>
      ) : null}
    </group>
  )
}

export function WorkspaceOverlay({
  config,
  triangle,
  measure,
}: {
  config: Config
  triangle: boolean
  measure: boolean
}) {
  const colors = useSceneColors()
  const work = useMemo(() => workTriangle(config), [config])
  return (
    <group name="workspace-measurements">
      {triangle ? (
        <>
          {work.edges.map((edge) => (
            <Segment
              key={edge.id}
              id={edge.id}
              a={edge.a}
              b={edge.b}
              color={
                edge.id === 'sink-hob'
                  ? colors['triangle-one']
                  : edge.id === 'sink-fridge'
                    ? colors['triangle-two']
                    : colors['triangle-three']
              }
              label={formatCentimetres(edge.distance)}
            />
          ))}
          {work.stations.map((station) => (
            <group key={station.key} position={station.point}>
              <mesh raycast={() => undefined}>
                <sphereGeometry args={[0.03, 10, 8]} />
                <meshBasicMaterial color={colors.selection} depthTest={false} />
              </mesh>
              <SceneAnnotation position={[0, 0.15, 0]} text={station.name} station={station.key} />
            </group>
          ))}
        </>
      ) : null}
      {measure ? <DistanceMeasure /> : null}
    </group>
  )
}
