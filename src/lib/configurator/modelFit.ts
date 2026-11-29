import { Box3, Vector3 } from 'three'

/** Clone-local translation happens before the enclosing group scale. */
export function modelFit(bounds: Box3, dimensions: { w: number; h: number; d: number }) {
  const size = bounds.getSize(new Vector3()),
    center = bounds.getCenter(new Vector3())
  const scale: [number, number, number] = [
    dimensions.w / 100 / Math.max(size.x, 0.01),
    dimensions.h / 100 / Math.max(size.y, 0.01),
    dimensions.d / 100 / Math.max(size.z, 0.01),
  ]
  const position: [number, number, number] = [-center.x, -bounds.min.y, -center.z]
  return { scale, position }
}
