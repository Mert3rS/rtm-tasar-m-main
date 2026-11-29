'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Globe, { type GlobeMethods } from 'react-globe.gl'
import { MeshPhongMaterial } from 'three'

import type { GlobeCity } from '@/types/globe'
import { useTheme } from '@/components/theme/ThemeProvider'
import { useHomeMotion } from '@/components/home/HomeMotion'
import { ATLAS_CAMERA_DURATION_MS } from '@/lib/atlasMotion'

const INITIAL_VIEW = {
  altitude: 1.95,
  lat: 24,
  lng: 18,
}

const ATLAS_VIEW = {
  altitude: 2.05,
  lat: 18,
  lng: 18,
}

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg'

type GlobeCanvasProps = {
  cities: GlobeCity[]
  onSelectCity: (cityId: string) => void
  selectedCityId: string | null
  variant?: 'default' | 'atlas'
  onReady?: () => void
}

function escapeHtml(value: string) {
  return value.replace(
    /[&<>'"]/g,
    (character) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        "'": '&#039;',
        '"': '&quot;',
      })[character] ?? character,
  )
}

function findCity(point: object, cities: GlobeCity[]) {
  const pointId = Reflect.get(point, 'id')
  if (typeof pointId !== 'string') return undefined

  return cities.find((city) => city.id === pointId)
}

export default function GlobeCanvas({
  cities,
  onSelectCity,
  selectedCityId,
  variant = 'default',
  onReady,
}: GlobeCanvasProps) {
  const { theme } = useTheme()
  const homeMotion = useHomeMotion()
  const containerRef = useRef<HTMLDivElement>(null)
  const globeRef = useRef<GlobeMethods | undefined>(undefined)
  const previousAtlasCityRef = useRef<GlobeCity | undefined>(undefined)
  const restartTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const [dimensions, setDimensions] = useState({ height: 0, width: 0 })
  const [isReady, setIsReady] = useState(false)
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false)
  const [visibleAtlasCityId, setVisibleAtlasCityId] = useState<string | null>(null)

  const globeMaterial = useMemo(
    () =>
      new MeshPhongMaterial({
        color: variant === 'atlas' ? '#ffffff' : '#a7aaa5',
        emissive: variant === 'atlas' ? '#071525' : '#070909',
        emissiveIntensity: variant === 'atlas' ? 0.1 : 0.38,
        shininess: variant === 'atlas' ? 6 : 4,
        specular: variant === 'atlas' ? '#9eb4c7' : '#111111',
      }),
    [variant],
  )

  useEffect(() => () => globeMaterial.dispose(), [globeMaterial])

  useEffect(() => {
    const tokens = getComputedStyle(document.documentElement)
    // three-globe may clear material.color when applying its globe texture.
    // The existing material and texture stay attached across theme changes.
    const earthTint = tokens.getPropertyValue('--earth-tint').trim()
    const earthEmissive = tokens.getPropertyValue('--earth-emissive').trim()
    if (variant === 'atlas') {
      globeMaterial.color?.set('#ffffff')
      globeMaterial.emissive.set('#071525')
    } else {
      if (earthTint) globeMaterial.color?.set(earthTint)
      if (earthEmissive) globeMaterial.emissive.set(earthEmissive)
    }
  }, [globeMaterial, theme, variant])

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    const updateMotionPreference = () => setPrefersReducedMotion(mediaQuery.matches)

    updateMotionPreference()
    mediaQuery.addEventListener('change', updateMotionPreference)

    return () => mediaQuery.removeEventListener('change', updateMotionPreference)
  }, [])

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const updateDimensions = () => {
      const rect = container.getBoundingClientRect()
      setDimensions({
        height: Math.max(1, Math.round(rect.height)),
        width: Math.max(1, Math.round(rect.width)),
      })
    }

    updateDimensions()
    const resizeObserver = new ResizeObserver(updateDimensions)
    resizeObserver.observe(container)

    return () => resizeObserver.disconnect()
  }, [])

  useEffect(() => {
    if (!isReady || !globeRef.current) return

    const globe = globeRef.current
    const controls = globe.controls()

    // Orbit damping otherwise keeps moving the camera after the programmed arrival.
    controls.enableDamping = variant !== 'atlas' && !prefersReducedMotion && homeMotion
    controls.dampingFactor = 0.08
    controls.autoRotateSpeed = 0.34
    controls.enablePan = false
    // The globe must never trap page scrolling when the pointer happens to be over it.
    // Drag rotation remains available; zoom is handled by the programmed city camera moves.
    controls.enableZoom = false
    controls.minDistance = globe.getGlobeRadius() * (variant === 'atlas' ? 2.25 : 2.4)
    // pointOfView altitude is measured above the surface, while these limits are
    // measured from the centre. Leave room for the complete mobile camera view.
    controls.maxDistance = globe.getGlobeRadius() * (variant === 'atlas' ? 4.2 : 4.5)
    globe.renderer().setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5))
    controls.autoRotate =
      variant !== 'atlas' && !selectedCityId && !prefersReducedMotion && homeMotion

    const stopAutomaticRotation = () => {
      controls.autoRotate = false
      if (restartTimerRef.current) clearTimeout(restartTimerRef.current)
    }

    const scheduleAutomaticRotation = () => {
      if (variant === 'atlas' || selectedCityId || prefersReducedMotion || !homeMotion) return

      restartTimerRef.current = setTimeout(() => {
        controls.autoRotate = true
      }, 2600)
    }

    controls.addEventListener('start', stopAutomaticRotation)
    controls.addEventListener('end', scheduleAutomaticRotation)

    return () => {
      controls.removeEventListener('start', stopAutomaticRotation)
      controls.removeEventListener('end', scheduleAutomaticRotation)
      if (restartTimerRef.current) clearTimeout(restartTimerRef.current)
    }
  }, [homeMotion, isReady, prefersReducedMotion, selectedCityId, variant])

  useEffect(() => {
    if (!isReady || !globeRef.current) return

    if (variant === 'atlas') {
      const nextCity = cities.find((city) => city.id === selectedCityId)
      if (!nextCity) return

      const previousCity = previousAtlasCityRef.current
      const reduced = prefersReducedMotion || !homeMotion
      previousAtlasCityRef.current = nextCity
      const duration =
        reduced || !previousCity || previousCity.id === nextCity.id ? 0 : ATLAS_CAMERA_DURATION_MS
      const destination = {
        altitude: dimensions.width < 520 ? 2.35 : ATLAS_VIEW.altitude,
        lat: nextCity.lat,
        lng: nextCity.lng,
      }
      const startTimer = window.setTimeout(() => {
        if (duration) setVisibleAtlasCityId(null)
      }, 0)
      globeRef.current.pointOfView(destination, duration)
      const pinTimer = window.setTimeout(
        () => {
          // Finish at the exact destination before displaying its surface-anchored pin.
          globeRef.current?.pointOfView(destination, 0)
          setVisibleAtlasCityId(nextCity.id)
        },
        duration ? duration + 120 : 0,
      )

      return () => {
        window.clearTimeout(startTimer)
        window.clearTimeout(pinTimer)
      }
    }

    const selectedCity = cities.find((city) => city.id === selectedCityId)

    globeRef.current.pointOfView(
      selectedCity
        ? {
            altitude: 1.55,
            lat: selectedCity.lat,
            lng: selectedCity.lng,
          }
        : INITIAL_VIEW,
      prefersReducedMotion || !homeMotion ? 0 : selectedCity ? 1400 : 1100,
    )
  }, [cities, dimensions.width, homeMotion, isReady, prefersReducedMotion, selectedCityId, variant])

  const visibleAtlasCities = useMemo(
    () =>
      variant === 'atlas' && visibleAtlasCityId
        ? cities.filter((city) => city.id === visibleAtlasCityId)
        : [],
    [cities, variant, visibleAtlasCityId],
  )

  const handleGlobeReady = useCallback(() => {
    setIsReady(true)
    onReady?.()
  }, [onReady])

  const handlePointClick = useCallback(
    (point: object) => {
      const city = findCity(point, cities)
      if (city) onSelectCity(city.id)
    },
    [cities, onSelectCity],
  )

  const pointLabel = useCallback(
    (point: object) => {
      const city = findCity(point, cities)
      if (!city) return ''

      const detail = city.projectCount
        ? `${escapeHtml(city.countryName)} · ${city.projectCount} proje`
        : 'Öne çıkan proje henüz yayınlanmadı'
      return `<div class="globe-tooltip"><strong>${escapeHtml(city.name)}</strong><span>${detail}</span></div>`
    },
    [cities],
  )

  const atlasMarker = useCallback(
    (point: object) => {
      const city = findCity(point, cities)
      const marker = document.createElement('button')
      marker.type = 'button'
      marker.className = 'atlas-globe-location'

      if (!city) {
        marker.hidden = true
        return marker
      }

      if (city.id === selectedCityId) marker.classList.add('is-active')
      marker.setAttribute('aria-pressed', String(city.id === selectedCityId))
      marker.setAttribute(
        'aria-label',
        `${city.name === city.countryName ? city.name : `${city.name}, ${city.countryName}`}: ${city.projectCount} proje`,
      )
      marker.dataset.latitude = String(city.lat)
      marker.dataset.longitude = String(city.lng)

      const icon = document.createElement('span')
      icon.className = 'atlas-globe-location-icon'
      icon.setAttribute('aria-hidden', 'true')

      const svg = document.createElementNS(SVG_NAMESPACE, 'svg')
      svg.setAttribute('viewBox', '0 0 32 40')
      svg.setAttribute('focusable', 'false')

      const pin = document.createElementNS(SVG_NAMESPACE, 'path')
      pin.setAttribute(
        'd',
        'M16 1.5C8.3 1.5 2 7.7 2 15.4c0 10.1 12.4 21.8 13 22.3a1.5 1.5 0 0 0 2 0c.6-.5 13-12.2 13-22.3C30 7.7 23.7 1.5 16 1.5Z',
      )
      const center = document.createElementNS(SVG_NAMESPACE, 'circle')
      center.setAttribute('cx', '16')
      center.setAttribute('cy', '15.5')
      center.setAttribute('r', '5')
      svg.append(pin, center)
      icon.append(svg)
      const target = document.createElement('span')
      target.className = 'atlas-globe-location-target'
      target.setAttribute('aria-hidden', 'true')
      const label = document.createElement('span')
      label.className = 'atlas-globe-location-label'
      label.setAttribute('aria-hidden', 'true')
      const title = document.createElement('strong')
      title.textContent = city.name
      const subtitle = document.createElement('span')
      subtitle.textContent = city.name === city.countryName ? 'Ülke konumu' : city.countryName
      label.append(title, subtitle)
      marker.append(target, icon, label)

      marker.addEventListener('click', (event) => {
        event.stopPropagation()
        onSelectCity(city.id)
      })

      return marker
    },
    [cities, onSelectCity, selectedCityId],
  )

  return (
    <div
      ref={containerRef}
      aria-label="Konumları gösteren etkileşimli dünya küresi"
      className="globe-canvas w-full cursor-grab active:cursor-grabbing"
      data-atlas-city={variant === 'atlas' ? visibleAtlasCityId || undefined : undefined}
      data-atlas-travelling={
        variant === 'atlas' ? String(visibleAtlasCityId !== selectedCityId) : undefined
      }
      aria-busy={variant === 'atlas' ? visibleAtlasCityId !== selectedCityId : undefined}
      role="img"
    >
      {dimensions.width > 0 && dimensions.height > 0 ? (
        <Globe
          ref={globeRef}
          // Atlas markers must start on a full-size, unrotated globe. The library's
          // entrance spin otherwise runs after onGlobeReady and offsets arrivals.
          animateIn={variant !== 'atlas' && !prefersReducedMotion && homeMotion}
          atmosphereAltitude={variant === 'atlas' ? 0.11 : theme === 'dark' ? 0.11 : 0.075}
          atmosphereColor={
            variant === 'atlas' ? '#8cb9dc' : theme === 'dark' ? '#c39a63' : '#b4aa91'
          }
          backgroundColor="rgba(0,0,0,0)"
          globeImageUrl="/assets/globe/earth-blue-marble-2048.jpg"
          globeMaterial={globeMaterial}
          height={dimensions.height}
          htmlAltitude={variant === 'atlas' ? 0 : 0.025}
          htmlElement={atlasMarker}
          htmlElementsData={visibleAtlasCities}
          htmlLat="lat"
          htmlLng="lng"
          htmlTransitionDuration={0}
          onGlobeReady={handleGlobeReady}
          onPointClick={handlePointClick}
          pointAltitude={(point) => (findCity(point, cities)?.id === selectedCityId ? 0.12 : 0.075)}
          pointColor={(point) =>
            findCity(point, cities)?.id === selectedCityId
              ? variant === 'atlas'
                ? '#f7f8f7'
                : '#f4d4a7'
              : variant === 'atlas'
                ? '#8e9494'
                : '#c47f51'
          }
          pointLabel={pointLabel}
          pointLat="lat"
          pointLng="lng"
          pointRadius={(point) => (findCity(point, cities)?.id === selectedCityId ? 1.1 : 0.85)}
          pointResolution={18}
          pointsData={variant === 'atlas' ? [] : cities}
          pointsTransitionDuration={prefersReducedMotion || !homeMotion ? 0 : 650}
          showAtmosphere
          showGraticules={false}
          width={dimensions.width}
        />
      ) : null}
    </div>
  )
}
