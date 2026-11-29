'use client'

import { resize, type Config } from '@/lib/configurator/config'
import { useMemo, useState } from 'react'
import {
  kitchenDefaults,
  kitchenGeometry,
  kitchenLayouts,
  setKitchenLength,
  type KitchenOptions,
} from '@/lib/configurator/kitchen'
import { FieldGroup, NumberField, Toggle } from './Fields'
import {
  activeKitchenStart,
  applyKitchenStart,
  kitchenStarts,
  setKitchenLayout,
} from '@/lib/configurator/kitchenPlanning'

export function KitchenPanel({
  config: c,
  edit,
}: {
  config: Config
  edit: (fn: (c: Config) => void) => void
}) {
  const k = c.k ?? kitchenDefaults()
  const activeStart = useMemo(() => activeKitchenStart(c), [c])
  const [failureState, setFailureState] = useState<{ config: Config; text: string } | null>(null)
  const error = failureState?.config === c ? failureState.text : ''
  function change(recipe: (draft: Config) => void) {
    let failure = ''
    edit((draft) => {
      try {
        recipe(draft)
      } catch (cause) {
        failure =
          cause instanceof Error && !('issues' in cause)
            ? cause.message
            : 'Bu düzen bu ölçülere sığmıyor. Ölçü ve kilitleri kontrol edin.'
        throw cause
      }
    })
    setFailureState(failure ? { config: c, text: failure } : null)
  }
  function option<K extends keyof KitchenOptions>(key: K, value: KitchenOptions[K]) {
    edit((draft) => {
      if (!draft.k) {
        draft.k = kitchenDefaults()
        if (draft.d.h > 110) resize(draft, 'h', 88)
      }
      draft.k[key] = value
      if (key === 'length') setKitchenLength(draft, draft.k.length)
    })
  }
  const { hob, sink, oven } = kitchenGeometry(c)
  return (
    <>
      <FieldGroup title="Mutfak yerleşimi">
        <div className="dc-kitchen-picker">
          <div className="dc-kitchen-picker-heading">
            <h3>Başlangıç düzeni</h3>
            <span>{activeStart ? 'Hazır düzen' : 'Özel düzen'}</span>
          </div>
          <div className="dc-kitchen-presets" role="group" aria-label="Başlangıç düzenleri">
            {kitchenStarts.map((start) => (
              <button
                key={start.id}
                type="button"
                className="dc-kitchen-preset"
                aria-pressed={activeStart === start.id}
                onClick={() => change((draft) => applyKitchenStart(draft, start.id))}
              >
                <svg viewBox="0 0 48 48" aria-hidden="true" className="dc-kitchen-preset-icon">
                  {start.layout === 'right' ? (
                    <path d="M5 9h38v31H31V21H5z" />
                  ) : (
                    <path d="M5 15h38v18H5z" />
                  )}
                  <path
                    d={
                      start.layout === 'right'
                        ? 'M13 9v12m10-12v12m8-12v12m0 9h12'
                        : 'M14 15v18m10-18v18m10-18v18'
                    }
                  />
                </svg>
                <span className="dc-kitchen-preset-copy">
                  <strong>{start.name}</strong>
                  <small>
                    {start.dimensions} · {start.layout === 'right' ? 'Sağ L plan' : 'Düz plan'}
                  </small>
                  <span>{start.detail}</span>
                </span>
                <i className="dc-kitchen-choice-mark" aria-hidden="true">
                  {activeStart === start.id ? '✓' : ''}
                </i>
              </button>
            ))}
          </div>
          <p className="dc-kitchen-picker-note">
            Başlangıç seçimi ölçü ve modülleri yeniler. Önceki tasarımınıza Geri al ile
            dönebilirsiniz.
          </p>
          <div className="dc-kitchen-picker-heading">
            <h3>Mutfak planı</h3>
            <span>Duvar yönü</span>
          </div>
          <div className="dc-kitchen-layouts" role="group" aria-label="Mutfak planı">
            {kitchenLayouts.map(({ value, label, path }) => (
              <button
                key={value}
                type="button"
                aria-pressed={Boolean(c.k) && k.layout === value}
                aria-label={label}
                onClick={() => change((draft) => setKitchenLayout(draft, value))}
              >
                <svg viewBox="0 0 40 40" aria-hidden="true">
                  <path d={path} />
                </svg>
                <span>
                  <strong>{value === 'straight' ? 'Düz mutfak' : 'L mutfak'}</strong>
                  <small>
                    {value === 'straight'
                      ? 'Tek duvar'
                      : value === 'left'
                        ? 'Sola dönüş'
                        : 'Sağa dönüş'}
                  </small>
                </span>
              </button>
            ))}
          </div>
          <p className="dc-kitchen-picker-note">
            L planda dönüş uzunluğu köşeyi içerir. Cihazlar ve oda öğeleri plan değişiminde korunur.
          </p>
          {error ? (
            <p className="dc-kitchen-picker-error" role="alert">
              {error}
            </p>
          ) : null}
          {c.k && k.layout !== 'straight' ? (
            <>
              <NumberField
                label="Dönüş duvarı uzunluğu"
                value={k.length}
                min={Math.max(120, c.d.d + 60)}
                max={400}
                slider
                onChange={(value) => option('length', value)}
              />
              <p className="dc-hint">
                Köşe sabittir; dönüşteki kapaklı modüller uzunluğa göre eşit dağılır. Ana duvardaki
                köşe alanı kör köşe olarak ayrılır.
              </p>
            </>
          ) : null}
        </div>
      </FieldGroup>
      {c.k ? (
        <FieldGroup title="Üst dolap ve çalışma alanı">
          <Toggle
            label="Üst dolaplar"
            checked={c.o.ust}
            onChange={() =>
              edit((draft) => {
                draft.o.ust = !draft.o.ust
              })
            }
          />
          {c.o.ust ? (
            <>
              <NumberField
                label="Üst dolap yüksekliği"
                value={k.upperHeight}
                min={40}
                max={100}
                onChange={(value) => option('upperHeight', value)}
              />
              <NumberField
                label="Tezgâh arası yükseklik"
                value={k.gap}
                min={45}
                max={80}
                onChange={(value) => option('gap', value)}
              />
            </>
          ) : null}
          <Toggle
            label="Evye ve batarya"
            checked={k.sink}
            onChange={() => option('sink', !k.sink)}
          />
          <Toggle label="Ocak" checked={k.hob} onChange={() => option('hob', !k.hob)} />
          {k.hob ? (
            <Toggle
              label="Ankastre fırın"
              checked={k.oven}
              onChange={() => option('oven', !k.oven)}
            />
          ) : null}
          {(k.hob && !hob) || (k.sink && !sink) ? (
            <p className="dc-hint">
              Cihazlar için en az 50 cm genişliğinde ayrı modüller gerekir. Sığmayan cihaz çizime ve
              teklife eklenmez.
            </p>
          ) : null}
          {k.oven && k.hob && hob && !oven ? (
            <p className="dc-hint">Fırın için baza hariç en az 60 cm dolap yüksekliği gerekir.</p>
          ) : null}
          <p className="dc-hint">
            Cihazlar ve kör köşe yerleşim önizlemesidir. Üretim ölçüleri, tesisat ve cihaz uyumu
            teknik incelemede netleştirilir.
          </p>
        </FieldGroup>
      ) : null}
    </>
  )
}
