'use client'

import 'pannellum/build/pannellum.css'

import { useConfig, useForm, useFormFields } from '@payloadcms/ui'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { hotspotRowState, type HotspotKind } from '@/lib/hotspotEditor'
import { readMediaId } from '@/lib/photoPlacements'

import './hotspot-panorama-editor.scss'

type EditorTool = 'info' | 'move' | 'navigate' | 'scene'

type EditorHotspot = {
  index: number
  label: string
  pitch: number
  type: HotspotKind
  yaw: number
}

type EditorState = {
  hfov: number
  mediaId?: number
  pitch: number
  spots: EditorHotspot[]
  yaw: number
}

type PanoramaMedia = {
  alt: string
  id: number
  url: string
}

function finiteNumber(value: unknown, fallback: number) {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

function parseEditorState(serialized: string): EditorState {
  const parsed: unknown = JSON.parse(serialized)
  if (!parsed || typeof parsed !== 'object')
    return { hfov: 90, pitch: 0, spots: [], yaw: 0 }

  const mediaId = 'mediaId' in parsed ? readMediaId(parsed.mediaId) : undefined
  const spots =
    'spots' in parsed && Array.isArray(parsed.spots)
      ? parsed.spots.flatMap((spot, index): EditorHotspot[] => {
          if (!spot || typeof spot !== 'object') return []
          const yaw = 'yaw' in spot ? finiteNumber(spot.yaw, Number.NaN) : Number.NaN
          const pitch = 'pitch' in spot ? finiteNumber(spot.pitch, Number.NaN) : Number.NaN
          if (!Number.isFinite(yaw) || !Number.isFinite(pitch)) return []
          return [
            {
              index,
              label:
                'label' in spot && typeof spot.label === 'string'
                  ? spot.label
                  : `Hotspot ${index + 1}`,
              pitch,
              type: 'type' in spot && spot.type === 'info' ? 'info' : 'scene',
              yaw,
            },
          ]
        })
      : []

  return {
    mediaId,
    yaw: 'yaw' in parsed ? finiteNumber(parsed.yaw, 0) : 0,
    pitch: 'pitch' in parsed ? finiteNumber(parsed.pitch, 0) : 0,
    hfov: 'hfov' in parsed ? finiteNumber(parsed.hfov, 90) : 90,
    spots,
  }
}

function roundedAngle(value: number) {
  return Math.round(value * 1000) / 1000
}

function focusHotspotRow(index: number) {
  window.setTimeout(() => {
    const input = document.getElementById(`field-hotspots__${index}__label`)
    input?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    input?.focus({ preventScroll: true })
  }, 180)
}

export function HiddenHotspotCoordinate() {
  return null
}

export function HotspotPanoramaEditor() {
  const { config } = useConfig()
  const { addFieldRow, dispatchFields, setModified } = useForm()
  const serialized = useFormFields(([fields]) => {
    const rows = fields.hotspots?.rows || []
    return JSON.stringify({
      mediaId: readMediaId(fields.panoramaImage?.value) ?? null,
      yaw: fields.initialYaw?.value,
      pitch: fields.initialPitch?.value,
      hfov: fields.initialHfov?.value,
      spots: rows.map((_, index) => ({
        label: fields[`hotspots.${index}.label`]?.value,
        type: fields[`hotspots.${index}.type`]?.value,
        yaw: fields[`hotspots.${index}.yaw`]?.value,
        pitch: fields[`hotspots.${index}.pitch`]?.value,
      })),
    })
  })
  const editor = useMemo(() => parseEditorState(serialized), [serialized])
  const containerRef = useRef<HTMLDivElement>(null)
  const viewerRef = useRef<Pannellum.Viewer | null>(null)
  const markerIdsRef = useRef<string[]>([])
  const pointerStartRef = useRef<{ x: number; y: number } | null>(null)
  const [media, setMedia] = useState<PanoramaMedia | null>(null)
  const [mediaErrorId, setMediaErrorId] = useState<number | null>(null)
  const [status, setStatus] = useState<'error' | 'loading' | 'ready'>('loading')
  const [tool, setTool] = useState<EditorTool>('navigate')
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null)
  const [viewerVersion, setViewerVersion] = useState(0)
  const [retry, setRetry] = useState(0)
  const [message, setMessage] = useState('Panoramayı sürükleyerek gezin; nokta eklemek için bir araç seçin.')

  useEffect(() => {
    if (!editor.mediaId) return
    const mediaId = editor.mediaId
    const controller = new AbortController()
    async function loadMedia() {
      try {
        const response = await fetch(`${config.routes.api}/media/${editor.mediaId}?depth=0`, {
          credentials: 'same-origin',
          signal: controller.signal,
        })
        if (!response.ok) throw new Error('Panorama bulunamadı')
        const data: unknown = await response.json()
        if (
          !data ||
          typeof data !== 'object' ||
          !('url' in data) ||
          typeof data.url !== 'string'
        )
          throw new Error('Panorama adresi bulunamadı')
        setMedia({
          id: mediaId,
          url: data.url,
          alt: 'alt' in data && typeof data.alt === 'string' ? data.alt : '360° panorama',
        })
        setMediaErrorId(null)
        setStatus('loading')
      } catch {
        if (!controller.signal.aborted) {
          setMediaErrorId(mediaId)
          setStatus('error')
        }
      }
    }
    void loadMedia()
    return () => controller.abort()
  }, [config.routes.api, editor.mediaId, retry])

  const activeMedia = media?.id === editor.mediaId ? media : null
  const displayStatus = !editor.mediaId
    ? 'empty'
    : mediaErrorId === editor.mediaId
      ? 'error'
      : activeMedia
        ? status
        : 'loading'

  useEffect(() => {
    const container = containerRef.current
    if (!container || !activeMedia) return
    const panorama = activeMedia
    let disposed = false
    let instance: Pannellum.Viewer | undefined
    let observer: ResizeObserver | undefined

    async function initialize() {
      try {
        await import('pannellum')
        if (disposed || !container) return
        instance = window.pannellum.viewer(container, {
          type: 'equirectangular',
          panorama: panorama.url,
          autoLoad: true,
          escapeHTML: true,
          showControls: true,
          showZoomCtrl: true,
          showFullscreenCtrl: true,
          keyboardZoom: true,
          mouseZoom: true,
          draggable: true,
          friction: 0.25,
          yaw: editor.yaw,
          pitch: editor.pitch,
          hfov: editor.hfov,
          minHfov: 50,
          maxHfov: 110,
          minPitch: -90,
          maxPitch: 90,
          hotSpots: [],
          strings: {
            loadingLabel: 'Panorama yükleniyor…',
            loadButtonLabel: 'Panoramayı aç',
            genericWebGLError: '360° görünüm bu cihazda açılamıyor.',
            fileAccessError: 'Panorama yüklenemedi.',
            unknownError: 'Panorama açılamadı.',
            noPanoramaError: 'Panorama bulunamadı.',
            textureSizeError: 'Bu cihaz görsel boyutunu desteklemiyor.',
          },
        })
        viewerRef.current = instance
        instance
          .on('load', () => {
            if (disposed) return
            setStatus('ready')
            setViewerVersion((value) => value + 1)
          })
          .on('error', () => {
            if (!disposed) setStatus('error')
          })
        observer = new ResizeObserver(() => instance?.resize())
        observer.observe(container)
      } catch {
        if (!disposed) setStatus('error')
      }
    }
    void initialize()
    return () => {
      disposed = true
      observer?.disconnect()
      markerIdsRef.current = []
      instance?.off()
      instance?.destroy()
      if (viewerRef.current === instance) viewerRef.current = null
    }
  }, [activeMedia, editor.hfov, editor.pitch, editor.yaw])

  useEffect(() => {
    const viewer = viewerRef.current
    if (!viewer || displayStatus !== 'ready') return
    for (const id of markerIdsRef.current) viewer.removeHotSpot(id)
    markerIdsRef.current = []

    for (const spot of editor.spots) {
      const id = `rtm-admin-hotspot-${spot.index}`
      markerIdsRef.current.push(id)
      viewer.addHotSpot({
        id,
        type: 'info',
        pitch: spot.pitch,
        yaw: spot.yaw,
        cssClass: `rtm-hotspot-editor__anchor${selectedIndex === spot.index ? ' rtm-hotspot-editor__anchor--selected' : ''}`,
        createTooltipFunc: (element) => {
          const button = document.createElement('button')
          button.type = 'button'
          button.className = 'rtm-hotspot-editor__marker'
          button.setAttribute('aria-label', `${spot.label} noktasını düzenle`)
          button.innerHTML = `<span aria-hidden="true">${spot.type === 'scene' ? '↗' : 'i'}</span><strong></strong>`
          const label = button.querySelector('strong')
          if (label) label.textContent = spot.label
          for (const eventName of ['pointerdown', 'mousedown', 'touchstart'])
            button.addEventListener(eventName, (event) => event.stopPropagation())
          button.addEventListener('click', (event) => {
            event.stopPropagation()
            setSelectedIndex(spot.index)
            setTool('navigate')
            setMessage(`${spot.label} seçildi. Taşımak için “Seçili noktayı taşı” düğmesini kullanın.`)
            focusHotspotRow(spot.index)
          })
          element.append(button)
        },
      })
    }
  }, [displayStatus, editor.spots, selectedIndex, viewerVersion])

  const placePoint = useCallback(
    (pitchValue: number, yawValue: number) => {
      const pitch = roundedAngle(Math.max(-90, Math.min(90, pitchValue)))
      const yaw = roundedAngle(((yawValue + 540) % 360) - 180)

      if (tool === 'move' && selectedIndex !== null) {
        dispatchFields({ type: 'UPDATE', path: `hotspots.${selectedIndex}.pitch`, value: pitch })
        dispatchFields({ type: 'UPDATE', path: `hotspots.${selectedIndex}.yaw`, value: yaw })
        setModified(true)
        setTool('navigate')
        setMessage('Seçili noktanın konumu güncellendi. Değişiklikleri kaydetmeyi unutmayın.')
        return
      }

      if (tool !== 'scene' && tool !== 'info') return
      if (editor.spots.length >= 40) {
        setTool('navigate')
        setMessage('Bir sahnede en fazla 40 nokta bulunabilir.')
        return
      }
      const index = editor.spots.length
      addFieldRow({
        path: 'hotspots',
        schemaPath: 'hotspots',
        subFieldState: hotspotRowState(tool, pitch, yaw),
      })
      setSelectedIndex(index)
      setTool('navigate')
      setMessage(
        tool === 'scene'
          ? 'Geçiş noktası eklendi. Aşağıdaki satırdan etiket ve hedef sahneyi seçin.'
          : 'Bilgi noktası eklendi. Aşağıdaki satırdan etiket ve bilgi metnini tamamlayın.',
      )
      focusHotspotRow(index)
    },
    [addFieldRow, dispatchFields, editor.spots.length, selectedIndex, setModified, tool],
  )

  const placeAtCenter = useCallback(() => {
    const viewer = viewerRef.current
    if (viewer) placePoint(viewer.getPitch(), viewer.getYaw())
  }, [placePoint])

  const handlePointerDown = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    pointerStartRef.current = { x: event.clientX, y: event.clientY }
  }, [])

  const handlePointerUp = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      const start = pointerStartRef.current
      pointerStartRef.current = null
      if (
        tool === 'navigate' ||
        !start ||
        Math.hypot(event.clientX - start.x, event.clientY - start.y) > 6 ||
        (event.target instanceof Element && event.target.closest('.pnlm-hotspot-base'))
      )
        return
      const viewer = viewerRef.current
      if (!viewer) return
      const [pitch, yaw] = viewer.mouseEventToCoords(event.nativeEvent)
      placePoint(pitch, yaw)
    },
    [placePoint, tool],
  )

  const selected =
    selectedIndex === null ? undefined : editor.spots.find(({ index }) => index === selectedIndex)
  const placementActive = tool === 'scene' || tool === 'info' || (tool === 'move' && Boolean(selected))

  return (
    <section className="rtm-hotspot-editor" aria-label="Görsel hotspot editörü">
      <header className="rtm-hotspot-editor__header">
        <div>
          <span>360° GÖRSEL NOKTA EDİTÖRÜ</span>
          <h3>Geçiş ve bilgi noktalarını görselden yerleştirin</h3>
          <p>
            Panoramayı sürükleyip döndürün. Bir araç seçtikten sonra istediğiniz konuma tıklayın;
            açı değerleri otomatik kaydedilir.
          </p>
        </div>
        <strong>{editor.spots.length} / 40 nokta</strong>
      </header>

      <div className="rtm-hotspot-editor__toolbar" role="toolbar" aria-label="Nokta ekleme araçları">
        <button
          aria-pressed={tool === 'navigate'}
          type="button"
          onClick={() => {
            setTool('navigate')
            setMessage('Gezinme modu açık. Panoramayı sürükleyerek inceleyebilirsiniz.')
          }}
        >
          Gez / incele
        </button>
        <button
          aria-pressed={tool === 'scene'}
          disabled={displayStatus !== 'ready' || editor.spots.length >= 40}
          type="button"
          onClick={() => {
            setTool('scene')
            setMessage('Geçiş noktasını yerleştirmek için panorama üzerinde bir konuma tıklayın.')
          }}
        >
          + Geçiş noktası
        </button>
        <button
          aria-pressed={tool === 'info'}
          disabled={displayStatus !== 'ready' || editor.spots.length >= 40}
          type="button"
          onClick={() => {
            setTool('info')
            setMessage('Bilgi noktasını yerleştirmek için panorama üzerinde bir konuma tıklayın.')
          }}
        >
          + Bilgi noktası
        </button>
        <button
          aria-pressed={tool === 'move'}
          disabled={!selected || displayStatus !== 'ready'}
          type="button"
          onClick={() => {
            setTool('move')
            setMessage('Seçili noktayı taşımak için panorama üzerinde yeni konuma tıklayın.')
          }}
        >
          Seçili noktayı taşı
        </button>
        {placementActive ? (
          <button type="button" disabled={displayStatus !== 'ready'} onClick={placeAtCenter}>
            Görüş merkezine yerleştir
          </button>
        ) : null}
      </div>

      <div
        aria-label={`${activeMedia?.alt || '360° panorama'}. Ok tuşlarıyla bakış açısını değiştirebilirsiniz.`}
        className="rtm-hotspot-editor__viewport"
        data-placement-active={String(placementActive)}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        ref={containerRef}
        role="group"
      >
        {displayStatus === 'empty' ? (
          <div className="rtm-hotspot-editor__empty">
            Önce yukarıdaki <strong>360° panorama</strong> alanından bir görsel seçin.
          </div>
        ) : null}
        {displayStatus === 'loading' ? (
          <div className="rtm-hotspot-editor__empty">Panorama hazırlanıyor…</div>
        ) : null}
        {displayStatus === 'error' ? (
          <div className="rtm-hotspot-editor__empty" role="alert">
            <span>Panorama görsel editörde açılamadı.</span>
            <button
              type="button"
              onClick={() => {
                setMediaErrorId(null)
                setRetry((value) => value + 1)
              }}
            >
              Tekrar dene
            </button>
          </div>
        ) : null}
        {placementActive && displayStatus === 'ready' ? (
          <div className="rtm-hotspot-editor__crosshair" aria-hidden="true">
            <span />
          </div>
        ) : null}
      </div>

      <footer className="rtm-hotspot-editor__footer">
        <p aria-live="polite">{message}</p>
        {selected ? (
          <button type="button" onClick={() => focusHotspotRow(selected.index)}>
            “{selected.label}” ayrıntılarına git
          </button>
        ) : null}
      </footer>
    </section>
  )
}
