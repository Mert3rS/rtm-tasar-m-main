'use client'

import { useMemo } from 'react'
import type { Config } from '@/lib/configurator/config'
import { cabinetDimensions, formatCentimetres, workTriangle } from '@/lib/configurator/measurements'
import { StudioIcon } from './StudioIcon'
import { useMobileStudio } from './useMobileStudio'

export function WorkspaceTools({
  config,
  triangle,
  dimensions,
  placement,
  measure,
  onTriangle,
  onDimensions,
  onPlacement,
  onMeasure,
  onAddFridge,
}: {
  config: Config
  triangle: boolean
  dimensions: boolean
  placement: boolean
  measure: boolean
  onTriangle: () => void
  onDimensions: () => void
  onPlacement: () => void
  onMeasure: () => void
  onAddFridge: () => void
}) {
  const work = useMemo(() => workTriangle(config), [config])
  const mobile = useMobileStudio()
  const spans = useMemo(() => (dimensions ? cabinetDimensions(config) : []), [config, dimensions])
  return (
    <>
      {triangle || measure || dimensions ? (
        <details
          key={measure ? 'measure' : 'analysis'}
          className="dc-analysis-readout"
          open={!mobile && (triangle || measure)}
          aria-live="polite"
        >
          <summary>
            <strong>
              {measure ? 'Mesafe ölçümü' : triangle ? 'Çalışma üçgeni' : 'Ölçü listesi'}
            </strong>
            <small>
              {measure
                ? 'İki nokta seçin'
                : triangle
                  ? work.complete
                    ? '3 mesafe'
                    : 'Eksik köşe'
                  : `${spans.length} ölçü`}
            </small>
          </summary>
          {triangle ? (
            <>
              <p>Yatay merkez mesafeleri</p>
              <div>
                {work.edges.map((edge) => (
                  <span key={edge.id} data-edge={edge.id}>
                    {edge.title}
                    <b>{formatCentimetres(edge.distance)}</b>
                  </span>
                ))}
              </div>
              {!work.complete ? (
                <p>
                  {!work.stations.some((station) => station.key === 'fridge') ? (
                    <>
                      Üçüncü köşe için buzdolabı ekleyin.{' '}
                      <button type="button" onClick={onAddFridge}>
                        Buzdolabı ekle
                      </button>
                    </>
                  ) : (
                    'Üçgeni tamamlamak için evye ve ocak içeren modülleri seçin.'
                  )}
                </p>
              ) : null}
            </>
          ) : null}
          {measure ? (
            <p>
              Üstten görünümde zemine iki kez dokunun. Yeni ölçüm için tekrar başlayın; çıkmak için
              Esc.
            </p>
          ) : null}
          {dimensions ? (
            <details className="dc-dimension-list" open={!triangle && !measure}>
              <summary>Modül ve toplam ölçüler</summary>
              <dl>
                {spans.map((span) => (
                  <div key={span.id}>
                    <dt>{span.title}</dt>
                    <dd>{span.label}</dd>
                  </div>
                ))}
              </dl>
            </details>
          ) : null}
        </details>
      ) : null}
      <div className="dc-workspace-tools" role="toolbar" aria-label="Ölçüm ve yerleşim araçları">
        {config.k ? (
          <button type="button" aria-pressed={triangle} onClick={onTriangle}>
            <StudioIcon name="triangle" />
            <span>Çalışma üçgeni</span>
          </button>
        ) : null}
        <button type="button" aria-pressed={dimensions} onClick={onDimensions}>
          <StudioIcon name="measure" />
          <span>Ölçüler</span>
        </button>
        <button type="button" aria-pressed={placement} onClick={onPlacement}>
          <StudioIcon name="move" />
          <span>Nesne taşı</span>
        </button>
        <button type="button" aria-pressed={measure} onClick={onMeasure}>
          <StudioIcon name="ruler" />
          <span>Mesafe ölç</span>
        </button>
      </div>
      {dimensions ? (
        <div className="sr-only" aria-live="polite">
          Santimetre cinsinden ölçüler:{' '}
          {spans.map((span) => `${span.title}: ${span.label}`).join('; ')}
        </div>
      ) : null}
    </>
  )
}
