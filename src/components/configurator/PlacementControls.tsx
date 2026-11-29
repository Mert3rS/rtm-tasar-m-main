'use client'

import { useEffect, useRef, useState } from 'react'
import type { Config } from '@/lib/configurator/config'
import { catalogProduct } from '@/lib/configurator/catalog'
import { moduleWidths, roomFor, snapPosition } from '@/lib/configurator/workspace'
import { objectNames } from '@/lib/configurator/workspaceSchema'
import {
  kitchenKindNames,
  kitchenRowNames,
  type KitchenRowKey,
} from '@/lib/configurator/kitchenSchema'
import { kitchenSelectionUnit } from '@/lib/configurator/kitchen'
import { formatCentimetres } from '@/lib/configurator/measurements'
import { StudioIcon } from './StudioIcon'

export function PlacementControls({
  config,
  selectedObject,
  row,
  index,
  onNudge,
  onReorder,
  onRotate,
  onClose,
}: {
  config: Config
  selectedObject: string | null
  row: KitchenRowKey | 'main'
  index: number
  onNudge: (dx: number, dz: number) => void
  onReorder: (to: number) => void
  onRotate: () => void
  onClose: () => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [multiplier, setMultiplier] = useState(1)
  const object = config.studio?.objects.find((o) => o.id === selectedObject)
  const grid = roomFor(config).grid
  const step = grid * multiplier
  const widths = moduleWidths(config, row)
  const unit = config.k && row !== 'main' ? kitchenSelectionUnit(config, { row, index }) : undefined
  const title = object
    ? (catalogProduct(object.product)?.name ?? objectNames[object.kind])
    : `${config.k && row !== 'main' ? kitchenRowNames[row] : 'Dolap sırası'} · ${index + 1}. modül`
  const directions = [
    { label: 'Nesneyi sola kaydır', text: 'Sol', icon: 'back', dx: -step, dz: 0 },
    { label: 'Nesneyi sağa kaydır', text: 'Sağ', icon: 'arrow', dx: step, dz: 0 },
    { label: 'Nesneyi arkaya kaydır', text: 'Arka', icon: 'up', dx: 0, dz: -step },
    { label: 'Nesneyi öne kaydır', text: 'Ön', icon: 'down', dx: 0, dz: step },
  ] as const
  useEffect(() => {
    ref.current?.focus({ preventScroll: true })
  }, [selectedObject, row, index])
  return (
    <div
      ref={ref}
      className="dc-placement-dock"
      role="group"
      aria-label="Yerleşim kontrolleri"
      tabIndex={0}
      onKeyDown={(event) => {
        if (event.target instanceof HTMLElement && event.target.closest('input,select')) return
        const factor = event.shiftKey ? 5 : 1
        if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
          event.preventDefault()
          event.stopPropagation()
          if (object)
            onNudge(
              event.key === 'ArrowLeft'
                ? -step * factor
                : event.key === 'ArrowRight'
                  ? step * factor
                  : 0,
              event.key === 'ArrowUp'
                ? -step * factor
                : event.key === 'ArrowDown'
                  ? step * factor
                  : 0,
            )
          else if (event.key === 'ArrowLeft' && index > 0) onReorder(index - 1)
          else if (event.key === 'ArrowRight' && index + 1 < widths.length) onReorder(index + 1)
        }
      }}
    >
      <header>
        <div>
          <strong>{title}</strong>
          <small>
            {object
              ? `X ${formatCentimetres(object.x)} · Z ${formatCentimetres(object.z)}`
              : `${unit ? kitchenKindNames[unit.kind] + ' · ' : ''}${formatCentimetres(widths[index] ?? 0)} · Sıra içinde taşınır`}
          </small>
        </div>
        {object ? (
          <label className="dc-placement-step">
            <span>Adım</span>
            <select
              aria-label="Taşıma adımı"
              value={multiplier}
              onChange={(event) => setMultiplier(Number(event.target.value))}
            >
              {[1, 2, 5].map((value) => (
                <option key={value} value={value}>
                  {formatCentimetres(grid * value)}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <button type="button" aria-label="Nesne taşımayı bitir" onClick={onClose}>
          <StudioIcon name="close" />
        </button>
      </header>
      <div className="dc-placement-actions">
        {object ? (
          <>
            {directions.map((direction) => {
              const next = snapPosition(
                config,
                object,
                object.x + direction.dx,
                object.z + direction.dz,
              )
              return (
                <button
                  key={direction.label}
                  type="button"
                  aria-label={direction.label}
                  title={direction.label}
                  disabled={next.x === object.x && next.z === object.z}
                  onClick={() => onNudge(direction.dx, direction.dz)}
                >
                  <StudioIcon name={direction.icon} />
                  <span>{direction.text}</span>
                </button>
              )
            })}
            <button type="button" aria-label="Nesneyi 90 derece döndür" onClick={onRotate}>
              <StudioIcon name="reset" />
              <span>90°</span>
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              aria-label="Seçili modülü sola taşı"
              disabled={index <= 0 || !widths.length}
              onClick={() => onReorder(index - 1)}
            >
              <StudioIcon name="back" />
              Sola taşı
            </button>
            <button
              type="button"
              aria-label="Seçili modülü sağa taşı"
              disabled={index + 1 >= widths.length}
              onClick={() => onReorder(index + 1)}
            >
              <StudioIcon name="arrow" />
              Sağa taşı
            </button>
          </>
        )}
      </div>
      <p>
        {object
          ? 'Sürükleyin veya ok tuşlarını kullanın · Shift: 5 adım'
          : 'Sıradaki modülü seçip sürükleyin veya oklarla sıralayın.'}
      </p>
    </div>
  )
}
