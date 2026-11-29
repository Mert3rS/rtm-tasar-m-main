'use client'

import { useEffect, type RefObject } from 'react'
import { useThree } from '@react-three/fiber'
import {
  Box3,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  PerspectiveCamera,
  Plane,
  Raycaster,
  Vector2,
  Vector3,
  type Object3D,
} from 'three'
import { cameraFit } from '@/lib/configurator/cameraFit'
import type { SceneExportAPI } from '@/lib/configurator/sceneExport'

const yieldFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
async function collada(roots: Object3D[]) {
  const meshes: Mesh[] = []
  for (const root of roots)
    root.traverseVisible((o) => {
      if (o instanceof Mesh && !Array.isArray(o.material) && o.material.depthTest) meshes.push(o)
    })
  const geometries: string[] = [],
    nodes: string[] = []
  let vertices = 0
  const point = new Vector3(),
    matrix = new Matrix4(),
    instance = new Matrix4()
  for (let i = 0; i < meshes.length; i++) {
    const mesh = meshes[i],
      geometry = mesh.geometry,
      attribute = geometry.getAttribute('position')
    if (!attribute) continue
    const count = mesh instanceof InstancedMesh ? mesh.count : 1
    for (let n = 0; n < count; n++) {
      vertices += attribute.count
      if (vertices > 1500000)
        throw new Error('3B çıktı çok büyük. Daha az üretici modeliyle tekrar deneyin.')
      matrix.copy(mesh.matrixWorld)
      if (mesh instanceof InstancedMesh) {
        mesh.getMatrixAt(n, instance)
        matrix.multiply(instance)
      }
      const positions: number[] = []
      for (let j = 0; j < attribute.count; j++) {
        point.fromBufferAttribute(attribute, j).applyMatrix4(matrix)
        positions.push(
          Number(point.x.toFixed(6)),
          Number(point.y.toFixed(6)),
          Number(point.z.toFixed(6)),
        )
      }
      const index = geometry.getIndex(),
        indices = index
          ? Array.from(index.array)
          : Array.from({ length: attribute.count }, (_, j) => j)
      const id = `part-${i}-${n}`
      geometries.push(
        `<geometry id="${id}"><mesh><source id="${id}-positions"><float_array id="${id}-array" count="${positions.length}">${positions.join(' ')}</float_array><technique_common><accessor source="#${id}-array" count="${attribute.count}" stride="3"><param name="X" type="float"/><param name="Y" type="float"/><param name="Z" type="float"/></accessor></technique_common></source><vertices id="${id}-vertices"><input semantic="POSITION" source="#${id}-positions"/></vertices><triangles count="${Math.floor(indices.length / 3)}"><input semantic="VERTEX" source="#${id}-vertices" offset="0"/><p>${indices.join(' ')}</p></triangles></mesh></geometry>`,
      )
      nodes.push(`<node id="node-${id}" name="${id}"><instance_geometry url="#${id}"/></node>`)
    }
    if (i % 20 === 0) await yieldFrame()
  }
  return `<?xml version="1.0" encoding="utf-8"?><COLLADA xmlns="http://www.collada.org/2005/11/COLLADASchema" version="1.4.1"><asset><contributor><authoring_tool>RTM Tasarım</authoring_tool></contributor><created>${new Date().toISOString()}</created><modified>${new Date().toISOString()}</modified><unit name="meter" meter="1"/><up_axis>Y_UP</up_axis></asset><library_geometries>${geometries.join('')}</library_geometries><library_visual_scenes><visual_scene id="rtm-scene" name="RTM">${nodes.join('')}</visual_scene></library_visual_scenes><scene><instance_visual_scene url="#rtm-scene"/></scene></COLLADA>`
}

export function SceneExports({
  product,
  onReady,
}: {
  product: RefObject<Group | null>
  onReady?: (api: SceneExportAPI | null) => void
}) {
  const { get, invalidate } = useThree()
  useEffect(() => {
    if (!onReady) return
    const api: SceneExportAPI = {
      async capture(view) {
        await yieldFrame()
        const { gl, scene, camera } = get(),
          size = gl.getSize(new Vector2()),
          ratio = gl.getPixelRatio()
        const bounds = product.current
          ? new Box3().setFromObject(product.current)
          : new Box3(new Vector3(-2, 0, -0.4), new Vector3(2, 2.8, 2))
        const direction =
          view === 'top'
            ? new Vector3(0, 1, 0.001)
            : view === 'front'
              ? new Vector3(0, 0, 1)
              : view === 'left'
                ? new Vector3(-1, 0.04, 0.02)
                : view === 'right'
                  ? new Vector3(1, 0.04, 0.02)
                  : view === 'ceiling'
                    ? new Vector3(0.1, 1, 1)
                    : new Vector3(0.2, 0.38, 1)
        const framing = cameraFit(bounds, direction.normalize(), 1600, 1000, 40),
          output = new PerspectiveCamera(40, 1.6, 0.01, 200)
        output.position.copy(framing.position)
        output.lookAt(framing.center)
        if (view === 'ceiling') {
          const ceiling = scene.getObjectByName('rtm-ceiling')
          if (ceiling) {
            const roomBounds = new Box3().setFromObject(ceiling),
              center = roomBounds.getCenter(new Vector3())
            output.fov = 70
            output.position.set(
              center.x,
              Math.min(0.9, roomBounds.max.y - 0.5),
              roomBounds.max.z - 0.2,
            )
            output.lookAt(center.x, roomBounds.max.y - 0.02, center.z - 0.25)
          }
        }
        output.updateProjectionMatrix()
        try {
          gl.setPixelRatio(1)
          gl.setSize(1600, 1000, false)
          gl.render(scene, output)
          return gl.domElement.toDataURL('image/png')
        } finally {
          gl.setPixelRatio(ratio)
          gl.setSize(size.x, size.y, false)
          gl.render(scene, camera)
          invalidate()
        }
      },
      async collada() {
        const { scene } = get()
        scene.updateMatrixWorld(true)
        const room = scene.getObjectByName('rtm-room')
        return collada([...(product.current ? [product.current] : []), ...(room ? [room] : [])])
      },
      groundPoint(clientX, clientY) {
        const { gl, camera } = get(),
          rect = gl.domElement.getBoundingClientRect(),
          ray = new Raycaster()
        ray.setFromCamera(
          new Vector2(
            ((clientX - rect.left) / rect.width) * 2 - 1,
            (-(clientY - rect.top) / rect.height) * 2 + 1,
          ),
          camera,
        )
        const point = ray.ray.intersectPlane(new Plane(new Vector3(0, 1, 0), 0), new Vector3())
        return point ? { x: point.x * 100, z: point.z * 100 } : null
      },
    }
    onReady(api)
    return () => onReady(null)
  }, [get, invalidate, onReady, product])
  return null
}
