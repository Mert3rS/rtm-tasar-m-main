'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { useThree, type ThreeEvent } from '@react-three/fiber'
import { Plane, Vector3, type Group, type Object3D } from 'three'
import type { Config } from '@/lib/configurator/config'
import { moduleWidths, snapPosition } from '@/lib/configurator/workspace'
import type { KitchenRowKey } from '@/lib/configurator/kitchenSchema'
import type { WorkspaceObject } from '@/lib/configurator/workspaceSchema'

function capture(e: ThreeEvent<PointerEvent>, release = false) {
  if (!e.target) return
  if (
    release &&
    'releasePointerCapture' in e.target &&
    typeof e.target.releasePointerCapture === 'function'
  )
    e.target.releasePointerCapture(e.pointerId)
  if (
    !release &&
    'setPointerCapture' in e.target &&
    typeof e.target.setPointerCapture === 'function'
  )
    e.target.setPointerCapture(e.pointerId)
}
export function Draggable({
  config,
  object,
  enabled,
  onSelect,
  onMove,
  children,
}: {
  config: Config
  object: WorkspaceObject
  enabled: boolean
  onSelect: () => void
  onMove: (x: number, z: number) => void
  children: ReactNode
}) {
  const ref = useRef<Group>(null),
    drag = useRef<{
      plane: Plane
      offset: Vector3
      moved: boolean
      start: Vector3
      release: () => void
    } | null>(null)
  const { get, invalidate } = useThree()
  const controlsState = useRef(true)
  function stop(commit: boolean) {
    const state = drag.current,
      group = ref.current
    if (!state) return
    drag.current = null
    const controls = get().controls
    if (controls && 'enabled' in controls) controls.enabled = controlsState.current
    state.release()
    if (group) {
      if (commit && state.moved) onMove(group.position.x * 100, group.position.z * 100)
      group.position.set(object.x / 100, object.y / 100, object.z / 100)
    }
    invalidate()
  }
  const cancel = useRef(() => stop(false))
  useEffect(() => {
    cancel.current = () => stop(false)
  })
  useEffect(() => {
    const abort = () => cancel.current(),
      key = (e: KeyboardEvent) => {
        if (e.key === 'Escape') abort()
      }
    window.addEventListener('blur', abort)
    window.addEventListener('keydown', key)
    return () => {
      abort()
      window.removeEventListener('blur', abort)
      window.removeEventListener('keydown', key)
    }
  }, [])
  return (
    <group
      ref={ref}
      position={[object.x / 100, object.y / 100, object.z / 100]}
      onPointerDown={(e) => {
        if (!enabled || e.button !== 0) return
        e.stopPropagation()
        onSelect()
        const point = e.ray.intersectPlane(
          new Plane(new Vector3(0, 1, 0), -object.y / 100),
          new Vector3(),
        )
        if (!point || !ref.current) return
        const controls = get().controls
        if (controls && 'enabled' in controls) {
          controlsState.current = Boolean(controls.enabled)
          controls.enabled = false
        }
        drag.current = {
          plane: new Plane(new Vector3(0, 1, 0), -object.y / 100),
          offset: point.clone().sub(ref.current.position),
          start: point.clone(),
          moved: false,
          release: () => capture(e, true),
        }
        capture(e)
      }}
      onPointerMove={(e) => {
        const state = drag.current
        if (!state || !ref.current) return
        e.stopPropagation()
        const point = e.ray.intersectPlane(state.plane, new Vector3())
        if (!point) return
        state.moved ||= point.distanceTo(state.start) > 0.025
        point.sub(state.offset)
        const next = snapPosition(config, object, point.x * 100, point.z * 100)
        ref.current.position.x = next.x / 100
        ref.current.position.z = next.z / 100
        invalidate()
      }}
      onPointerUp={(e) => {
        if (drag.current) {
          e.stopPropagation()
          stop(true)
          capture(e, true)
        }
      }}
      onPointerCancel={(e) => {
        stop(false)
        capture(e, true)
      }}
    >
      {children}
    </group>
  )
}

function identity(
  object: Object3D,
): { object: Object3D; row: KitchenRowKey | 'main'; index: number } | undefined {
  for (let node: Object3D | null = object; node; node = node.parent) {
    const kitchen = /^kitchen-(lower|upper|returnLower|returnUpper)-(\d+)$/.exec(node.name)
    if (kitchen) {
      const row = kitchen[1]
      if (row === 'lower' || row === 'upper' || row === 'returnLower' || row === 'returnUpper')
        return { object: node, row, index: Number(kitchen[2]) }
    }
    const upper = /^(?:tv|bathroom)-upper-(\d+)$/.exec(node.name)
    if (upper) return { object: node, row: 'upper', index: Number(upper[1]) }
    const standard =
      /^(?:wardrobe-bay|entryway-bay|tv-lower|bathroom-lower|generic-bay)-(\d+)$/.exec(node.name)
    if (standard) return { object: node, row: 'main', index: Number(standard[1]) }
  }
}
export function ModuleDrag({
  config,
  enabled,
  onReorder,
  onSelect,
  children,
}: {
  config: Config
  enabled: boolean
  onReorder: (row: KitchenRowKey | 'main', from: number, to: number) => void
  onSelect: (row: KitchenRowKey | 'main', index: number) => void
  children: ReactNode
}) {
  const { get, invalidate } = useThree(),
    state = useRef<{
      object: Object3D
      row: KitchenRowKey | 'main'
      index: number
      start: Vector3
      original: number
      plane: Plane
      enabled: boolean
      release: () => void
      offset: number
      min: number
      max: number
    } | null>(null)
  function stop(commit: boolean) {
    const s = state.current
    if (!s) return
    state.current = null
    const controls = get().controls
    if (controls && 'enabled' in controls) controls.enabled = s.enabled
    s.release()
    let next = s.object.position.x
    s.object.position.x = s.original
    if (commit && Math.abs(next - s.original) > 0.04) {
      const widths = moduleWidths(config, s.row)
      const total = widths.reduce((a, b) => a + b, 0),
        sign = config.k?.layout === 'left' && s.row.startsWith('return') ? -1 : 1
      if (s.object.name.startsWith('generic-bay-'))
        next +=
          (widths.slice(0, s.index).reduce((a, b) => a + b, 0) + widths[s.index] / 2 - total / 2) /
          100
      let x = -total / 2,
        best = s.index,
        distance = Infinity
      widths.forEach((w, i) => {
        const center = (sign * (x + w / 2)) / 100
        x += w
        const d = Math.abs(center - next)
        if (d < distance) {
          best = i
          distance = d
        }
      })
      onReorder(s.row, s.index, best)
    }
    invalidate()
  }
  const cancel = useRef(() => stop(false))
  useEffect(() => {
    cancel.current = () => stop(false)
  })
  useEffect(() => {
    const abort = () => cancel.current(),
      key = (e: KeyboardEvent) => {
        if (e.key === 'Escape') abort()
      }
    window.addEventListener('blur', abort)
    window.addEventListener('keydown', key)
    return () => {
      abort()
      window.removeEventListener('blur', abort)
      window.removeEventListener('keydown', key)
    }
  }, [])
  return (
    <group
      onPointerDown={(e) => {
        if (!enabled || e.button !== 0) return
        const item = identity(e.object)
        if (!item) return
        e.stopPropagation()
        const controls = get().controls
        const widths = moduleWidths(config, item.row)
        const total = widths.reduce((sum, width) => sum + width, 0)
        const offset = item.object.name.startsWith('generic-bay-')
          ? (widths.slice(0, item.index).reduce((sum, width) => sum + width, 0) +
              widths[item.index] / 2 -
              total / 2) /
            100
          : 0
        state.current = {
          ...item,
          start: item.object.parent?.worldToLocal(e.point.clone()) ?? e.point.clone(),
          original: item.object.position.x,
          plane: new Plane(new Vector3(0, 1, 0), -e.point.y),
          enabled: controls && 'enabled' in controls ? Boolean(controls.enabled) : true,
          release: () => capture(e, true),
          offset,
          min: (-total / 2 + widths[item.index] / 2) / 100,
          max: (total / 2 - widths[item.index] / 2) / 100,
        }
        if (controls && 'enabled' in controls) controls.enabled = false
        capture(e)
        onSelect(item.row, item.index)
      }}
      onPointerMove={(e) => {
        const s = state.current
        if (!s) return
        e.stopPropagation()
        const p = e.ray.intersectPlane(s.plane, new Vector3())
        if (!p) return
        s.object.parent?.worldToLocal(p)
        s.object.position.x =
          Math.max(s.min, Math.min(s.max, s.original + p.x - s.start.x + s.offset)) - s.offset
        invalidate()
      }}
      onPointerUp={(e) => {
        if (state.current) {
          e.stopPropagation()
          stop(true)
          capture(e, true)
        }
      }}
      onPointerCancel={(e) => {
        stop(false)
        capture(e, true)
      }}
    >
      {children}
    </group>
  )
}
