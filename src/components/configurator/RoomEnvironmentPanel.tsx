'use client'

import type { Config } from '@/lib/configurator/config'
import { ensureRoom } from '@/lib/configurator/workspace'
import { environmentFor, kelvinColors, woodFinishes } from '@/lib/configurator/roomEnvironment'
import { PaintPalette } from './PaintPalette'
import type { RoomEnvironment } from '@/lib/configurator/workspaceSchema'

function Choices<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: T
  options: readonly { value: T; label: string }[]
  onChange: (value: T) => void
}) {
  return (
    <fieldset className="dc-environment-field">
      <legend>{label}</legend>
      <div className="dc-environment-choices">
        {options.map((option) => (
          <button
            type="button"
            key={option.value}
            aria-pressed={value === option.value}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </fieldset>
  )
}
export function RoomEnvironmentPanel({
  config: c,
  edit,
}: {
  config: Config
  edit: (recipe: (draft: Config) => void) => boolean
}) {
  const environment = environmentFor(c)
  function update(recipe: (next: RoomEnvironment) => void) {
    edit((draft) => {
      const room = ensureRoom(draft)
      room.environment ??= structuredClone(environmentFor(draft))
      recipe(room.environment)
    })
  }
  const fixtureOptions = [
    ['recessed', 'Tavanda gömme spot'],
    ['track', 'Ray spot'],
    ['pendant', 'Sarkıt lamba'],
    ['underCabinet', 'Üst dolap altı LED'],
  ] as const
  return (
    <section className="dc-environment" aria-label="Ortam tasarımı">
      <Choices
        label="Işık"
        value={environment.light}
        options={[
          { value: 'day', label: 'Gündüz' },
          { value: 'night', label: 'Gece (lambalar yanık)' },
        ]}
        onChange={(value) =>
          update((next) => {
            next.light = value
          })
        }
      />
      <fieldset className="dc-environment-field">
        <legend>Gece ışık rengi</legend>
        <div className="dc-environment-choices">
          {([2700, 4000, 6000] as const).map((kelvin) => (
            <button
              key={kelvin}
              type="button"
              aria-pressed={environment.kelvin === kelvin}
              onClick={() =>
                update((next) => {
                  next.kelvin = kelvin
                })
              }
            >
              <i className="dc-light-sample" style={{ backgroundColor: kelvinColors[kelvin] }} />
              {kelvin === 2700
                ? 'Sıcak beyaz'
                : kelvin === 4000
                  ? 'Doğal beyaz'
                  : 'Soğuk beyaz'} · {kelvin} K
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset className="dc-environment-field">
        <legend>Aydınlatma</legend>
        <p>Armatürleri seçin. Gece görünümünde ışıklarını inceleyin.</p>
        <div className="dc-environment-choices">
          {fixtureOptions.map(([key, label]) => (
            <button
              type="button"
              key={key}
              aria-pressed={environment.fixtures.includes(key)}
              onClick={() =>
                update((next) => {
                  next.fixtures = next.fixtures.includes(key)
                    ? next.fixtures.filter((item) => item !== key)
                    : [...next.fixtures, key]
                })
              }
            >
              {environment.fixtures.includes(key) ? '✓ ' : '+ '}
              {label}
            </button>
          ))}
        </div>
      </fieldset>
      <Choices
        label="Tavan"
        value={environment.ceiling}
        options={[
          { value: 'flat', label: 'Düz tavan' },
          { value: 'tray', label: 'Asma tavan + gizli LED' },
          { value: 'cornice', label: 'Kartonpiyer' },
        ]}
        onChange={(value) =>
          update((next) => {
            next.ceiling = value
          })
        }
      />
      <Choices
        label="Dolapların üstü"
        value={environment.closeUpper ? 'closed' : 'open'}
        options={[
          { value: 'open', label: 'Açık' },
          { value: 'closed', label: 'Tavana kadar kapalı' },
        ]}
        onChange={(value) =>
          update((next) => {
            next.closeUpper = value === 'closed'
          })
        }
      />
      <PaintPalette
        label="Duvar boyası"
        value={environment.wallPaint}
        onChange={(hex) =>
          update((next) => {
            next.wallPaint = hex
          })
        }
      />
      <button
        type="button"
        className="dc-environment-reset"
        onClick={() =>
          update((next) => {
            next.wallPaint = null
          })
        }
      >
        Duvar boyasını sıfırla
      </button>
      <Choices
        label="Vurgu duvarı"
        value={environment.accentWall}
        options={[
          { value: 'none', label: 'Yok' },
          { value: 'back', label: 'Arka duvar' },
          { value: 'left', label: 'Sol duvar' },
          { value: 'right', label: 'Sağ duvar' },
          { value: 'front', label: 'Ön duvar' },
        ]}
        onChange={(value) =>
          update((next) => {
            next.accentWall = value
          })
        }
      />
      {environment.accentWall !== 'none' ? (
        <PaintPalette
          label="Vurgu duvarı rengi"
          value={environment.accentPaint}
          onChange={(hex) =>
            update((next) => {
              next.accentPaint = hex
            })
          }
        />
      ) : null}
      <details className="dc-environment-door">
        <summary>Kapı: kanat ve kasa</summary>
        <PaintPalette
          label="Kapı rengi"
          value={environment.doorWood === 'none' ? environment.doorPaint : null}
          onChange={(hex) =>
            update((next) => {
              next.doorPaint = hex
              next.doorWood = 'none'
            })
          }
        />
        <fieldset className="dc-environment-field">
          <legend>Ahşap desen</legend>
          <div className="dc-environment-choices">
            {woodFinishes.map((wood) => (
              <button
                key={wood.value}
                type="button"
                aria-pressed={environment.doorWood === wood.value}
                onClick={() =>
                  update((next) => {
                    next.doorWood = wood.value
                  })
                }
              >
                <i className="dc-light-sample" style={{ backgroundColor: wood.hex }} />
                {wood.label}
              </button>
            ))}
          </div>
        </fieldset>
      </details>
      <Choices
        label="Perde"
        value={environment.curtain}
        options={[
          { value: 'none', label: 'Yok' },
          { value: 'roller', label: 'Stor' },
          { value: 'sheer', label: 'Tül perde' },
        ]}
        onChange={(value) =>
          update((next) => {
            next.curtain = value
          })
        }
      />
      <p className="dc-hint">Kapı rengini görmek için kapı, perdeyi görmek için pencere ekleyin.</p>
      <fieldset className="dc-environment-field">
        <legend>Dekor</legend>
        <div className="dc-environment-choices">
          <button
            type="button"
            aria-pressed={environment.decor}
            onClick={() =>
              update((next) => {
                next.decor = !next.decor
              })
            }
          >
            Tezgâh üstünde dekor eşyaları
          </button>
        </div>
      </fieldset>
      <p className="dc-hint">
        Ortam seçimleri sunum içindir; dekor ve tavan parçaları mobilya kesim listesine girmez.
        Renkler ekran önizlemesidir. Zemin ve duvar kaplamaları Seramik sekmesinden seçilir.
      </p>
    </section>
  )
}
