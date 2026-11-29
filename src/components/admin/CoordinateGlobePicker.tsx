'use client'

import { useField } from '@payloadcms/ui'
import dynamic from 'next/dynamic'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import type { GlobeMethods } from 'react-globe.gl'

import './coordinate-globe-picker.scss'

const Globe = dynamic(() => import('react-globe.gl'), { ssr: false })

type CoordinateGlobePickerProps = {
  allowClear?: boolean
  description: string
  label: string
  latitudePath: string
  longitudePath: string
}

type GlobePoint = {
  lat: number
  lng: number
}

function finiteCoordinate(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function roundedCoordinate(value: number) {
  return Math.round(value * 1_000_000) / 1_000_000
}

export function CoordinateGlobePicker({
  allowClear = false,
  description,
  label,
  latitudePath,
  longitudePath,
}: CoordinateGlobePickerProps) {
  const latitude = useField<number | null | undefined>({ path: latitudePath })
  const longitude = useField<number | null | undefined>({ path: longitudePath })
  const containerRef = useRef<HTMLDivElement>(null)
  const globeRef = useRef<GlobeMethods | undefined>(undefined)
  const pointerStartRef = useRef<{ x: number; y: number } | null>(null)
  const [dimensions, setDimensions] = useState({ height: 0, width: 0 })
  const [ready, setReady] = useState(false)
  const point = useMemo<GlobePoint | null>(
    () =>
      finiteCoordinate(latitude.value) && finiteCoordinate(longitude.value)
        ? { lat: latitude.value, lng: longitude.value }
        : null,
    [latitude.value, longitude.value],
  )

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const measure = () => {
      const bounds = container.getBoundingClientRect()
      setDimensions({
        height: Math.max(1, Math.round(bounds.height)),
        width: Math.max(1, Math.round(bounds.width)),
      })
    }

    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(container)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!ready || !globeRef.current) return
    globeRef.current.pointOfView(
      point
        ? { altitude: 1.75, lat: point.lat, lng: point.lng }
        : { altitude: 2.25, lat: 24, lng: 18 },
      500,
    )
  }, [point, ready])

  useEffect(() => {
    if (!ready) return
    const globe = globeRef.current
    if (!globe) return
    const controls = globe.controls()
    controls.autoRotate = false
    controls.enablePan = false
    controls.enableDamping = true
    controls.dampingFactor = 0.08
    controls.minDistance = globe.getGlobeRadius() * 1.45
    controls.maxDistance = globe.getGlobeRadius() * 4
    globe.renderer().setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5))
  }, [ready])

  const handleReady = useCallback(() => {
    setReady(true)
  }, [])

  const handleGlobeClick = useCallback(
    ({ lat, lng }: GlobePoint) => {
      latitude.setValue(roundedCoordinate(lat))
      longitude.setValue(roundedCoordinate(lng))
    },
    [latitude, longitude],
  )

  const handlePointerDown = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    pointerStartRef.current = { x: event.clientX, y: event.clientY }
  }, [])

  const handlePointerUp = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      const pointerStart = pointerStartRef.current
      pointerStartRef.current = null

      if (
        !pointerStart ||
        Math.hypot(event.clientX - pointerStart.x, event.clientY - pointerStart.y) > 6
      ) {
        return
      }

      const globe = globeRef.current
      if (!globe) return

      const canvasBounds = globe.renderer().domElement.getBoundingClientRect()
      const coordinates = globe.toGlobeCoords(
        event.clientX - canvasBounds.left,
        event.clientY - canvasBounds.top,
      )

      if (coordinates) handleGlobeClick(coordinates)
    },
    [handleGlobeClick],
  )

  const marker = useCallback(() => {
    const element = document.createElement('span')
    element.className = 'rtm-coordinate-globe__marker'
    element.setAttribute('aria-hidden', 'true')
    const dot = document.createElement('span')
    element.append(dot)
    return element
  }, [])

  return (
    <section className="rtm-coordinate-picker" aria-label={label}>
      <header className="rtm-coordinate-picker__header">
        <div>
          <span className="rtm-coordinate-picker__eyebrow">GÖRSEL KONUM SEÇİCİ</span>
          <h3>{label}</h3>
          <p>{description}</p>
        </div>
        <div className="rtm-coordinate-picker__coordinates" aria-live="polite">
          {point ? (
            <>
              <span>Enlem {point.lat.toFixed(6)}</span>
              <span>Boylam {point.lng.toFixed(6)}</span>
            </>
          ) : (
            <span>Henüz nokta seçilmedi</span>
          )}
        </div>
      </header>
      <div
        className="rtm-coordinate-globe"
        data-ready={String(ready)}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        ref={containerRef}
      >
        {dimensions.width > 0 && dimensions.height > 0 ? (
          <Globe
            ref={globeRef}
            animateIn={false}
            atmosphereAltitude={0.12}
            atmosphereColor="#9dc9ef"
            backgroundColor="rgba(0,0,0,0)"
            globeImageUrl="/assets/globe/earth-blue-marble-2048.jpg"
            height={dimensions.height}
            htmlAltitude={0.02}
            htmlElement={marker}
            htmlElementsData={point ? [point] : []}
            htmlLat="lat"
            htmlLng="lng"
            htmlTransitionDuration={0}
            onGlobeReady={handleReady}
            showAtmosphere
            showGraticules
            width={dimensions.width}
          />
        ) : null}
        <div className="rtm-coordinate-globe__hint">
          Dünya üzerinde bir noktaya tıklayın · sürükleyerek döndürün
        </div>
      </div>
      <footer className="rtm-coordinate-picker__footer">
        <p>İsterseniz aşağıdaki enlem ve boylam alanlarına koordinatları elle de girebilirsiniz.</p>
        {allowClear && point ? (
          <button
            type="button"
            onClick={() => {
              latitude.setValue(null)
              longitude.setValue(null)
            }}
          >
            Özel konumu temizle
          </button>
        ) : null}
      </footer>
    </section>
  )
}
