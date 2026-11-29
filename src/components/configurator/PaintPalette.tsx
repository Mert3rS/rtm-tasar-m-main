'use client'

import { paintName, roomPaintGroups } from '@/lib/configurator/roomEnvironment'

export function PaintPalette({
  label,
  value,
  onChange,
  id,
}: {
  label: string
  value: string | null
  onChange: (hex: string) => void
  id?: string
}) {
  return (
    <fieldset id={id} className="dc-environment-field dc-environment-paints" aria-label={label}>
      <legend>{label}</legend>
      <output>{paintName(value)}</output>
      {roomPaintGroups.map((group) => (
        <div key={group.group}>
          <p>{group.group}</p>
          <div className="dc-environment-swatches">
            {group.colors.map((paint) => (
              <button
                type="button"
                key={paint.code}
                aria-label={`${label}: RAL ${paint.code} ${paint.name}`}
                aria-pressed={value?.toLowerCase() === paint.hex}
                title={`RAL ${paint.code} ${paint.name}`}
                onClick={() => onChange(paint.hex)}
              >
                <i style={{ backgroundColor: paint.hex }} />
                <span>{paint.code}</span>
              </button>
            ))}
          </div>
        </div>
      ))}
    </fieldset>
  )
}
