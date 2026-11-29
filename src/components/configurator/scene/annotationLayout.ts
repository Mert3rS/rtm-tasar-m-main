import type { Camera } from 'three'

// One collision budget shared by all measurement layers in this canvas frame.
// Weak keys let replaced cameras be collected; no DOM layout reads are needed.
const layouts = new WeakMap<
  Camera,
  { time: number; boxes: { x: number; y: number; width: number }[] }
>()
export function reserveAnnotation(
  camera: Camera,
  time: number,
  x: number,
  y: number,
  width: number,
  screenWidth: number,
  screenHeight: number,
) {
  let layout = layouts.get(camera)
  if (!layout || layout.time !== time) {
    layout = { time, boxes: [] }
    layouts.set(camera, layout)
  }
  if (
    x < width / 2 + 4 ||
    x > screenWidth - width / 2 - 4 ||
    y < 12 ||
    y > screenHeight - 12 ||
    layout.boxes.some(
      (box) => Math.abs(box.y - y) < 25 && Math.abs(box.x - x) < (box.width + width) / 2 + 6,
    )
  )
    return false
  layout.boxes.push({ x, y, width })
  return true
}
