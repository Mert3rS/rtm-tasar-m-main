import type { CameraView } from './workspaceSchema'

export type SceneExportAPI = {
  capture: (view: CameraView | 'front') => Promise<string>
  collada: () => Promise<string>
  groundPoint: (clientX: number, clientY: number) => { x: number; z: number } | null
}
