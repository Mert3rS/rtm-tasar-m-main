'use client'

import { environmentFor, kelvinColors } from '@/lib/configurator/roomEnvironment'
import { ensureRoom } from '@/lib/configurator/workspace'
import type { Config } from '@/lib/configurator/config'
import { useReducedMotion } from './useReducedMotion'

export function KitchenReviewControls({
  config,
  edit,
  open,
  onOpen,
  rotating,
  onRotate,
  onExit,
}: {
  config: Config
  edit: (recipe: (draft: Config) => void) => void
  open: boolean
  onOpen: () => void
  rotating: boolean
  onRotate: () => void
  onExit: () => void
}) {
  const env = environmentFor(config)
  const reduced = useReducedMotion()
  function environment(patch: Partial<typeof env>) {
    edit((draft) => {
      ensureRoom(draft).environment = { ...environmentFor(draft), ...patch }
    })
  }
  return (
    <div className="dc-kitchen-review-controls" role="group" aria-label="Mutfak inceleme araçları">
      <span className="dc-review-hint">Kapağa dokunun: açılır</span>
      <div role="group" aria-label="Ortam ışığı">
        <button
          type="button"
          aria-pressed={env.light === 'day'}
          onClick={() => environment({ light: 'day' })}
        >
          Gündüz
        </button>
        <button
          type="button"
          aria-pressed={env.light === 'night'}
          onClick={() => environment({ light: 'night' })}
        >
          Gece
        </button>
      </div>
      <div role="group" aria-label="Işık sıcaklığı">
        {([2700, 4000, 6000] as const).map((kelvin) => (
          <button
            key={kelvin}
            type="button"
            aria-label={`${kelvin} K ${kelvin === 2700 ? 'sıcak' : kelvin === 4000 ? 'doğal' : 'soğuk'} ışık`}
            aria-pressed={env.kelvin === kelvin}
            onClick={() => environment({ kelvin })}
          >
            <i style={{ backgroundColor: kelvinColors[kelvin] }} />
          </button>
        ))}
      </div>
      <button type="button" aria-pressed={open} onClick={onOpen}>
        {open ? 'Tüm kapakları kapat' : 'Tüm kapakları aç'}
      </button>
      <button
        type="button"
        aria-pressed={rotating && !reduced}
        disabled={reduced}
        onClick={onRotate}
        title={reduced ? 'Hareket azaltma tercihiniz nedeniyle kapalı' : undefined}
      >
        Otomatik döndür
      </button>
      <button type="button" className="dc-review-return" onClick={onExit}>
        Düzenlemeye dön
      </button>
    </div>
  )
}
