import type { FieldState, FormState } from 'payload'

export type HotspotKind = 'info' | 'scene'

function fieldState(value: unknown): FieldState {
  return {
    initialValue: undefined,
    isModified: true,
    passesCondition: true,
    valid: true,
    value,
  }
}

export function hotspotRowState(type: HotspotKind, pitch: number, yaw: number): FormState {
  return {
    label: fieldState(type === 'scene' ? 'Yeni sahne geçişi' : 'Yeni bilgi noktası'),
    type: fieldState(type),
    pitch: fieldState(pitch),
    yaw: fieldState(yaw),
    targetScene: fieldState(null),
    informationText: fieldState(''),
  }
}
