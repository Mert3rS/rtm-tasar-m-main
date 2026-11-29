'use client'

import { EditableRegion } from '@/components/site/EditableRegion'
import dynamic from 'next/dynamic'
import Image from 'next/image'
import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { GlobeErrorBoundary } from '@/components/globe/GlobeErrorBoundary'
import { projectHref } from '@/lib/portfolioQuery'
import type { GlobeCity } from '@/types/globe'
import type { ProjectCardData } from '@/types/portfolio'
import { TextAnimate } from '@/components/site/TextAnimate'
import { useHomeMotion } from './HomeMotion'
import type { HomepageCopy } from '@/lib/homepageContent'
import { atlasEntries } from '@/lib/atlasLocations'
import { ATLAS_ROTATION_INTERVAL_MS } from '@/lib/atlasMotion'

const AtlasGlobeCanvas = dynamic(() => import('@/components/globe/GlobeCanvas'), {
  ssr: false,
  loading: () => (
    <div className="featured-atlas-globe-loading" role="status">
      <span />
      Dünya hazırlanıyor
    </div>
  ),
})

function AtlasGlobeFallback() {
  return (
    <div className="featured-atlas-globe-fallback" role="img" aria-label="Dünya küresi">
      <span />
    </div>
  )
}

export function FeaturedAtlas({
  cities,
  projects,
  copy,
}: {
  cities: GlobeCity[]
  projects: ProjectCardData[]
  copy: HomepageCopy
}) {
  const motion = useHomeMotion()
  const entries = useMemo(() => atlasEntries(cities, projects), [cities, projects])
  const visibleCities = useMemo(
    () => Array.from(new Map(entries.map(({ city }) => [city.id, city])).values()),
    [entries],
  )
  const [active, setActive] = useState(0)
  const [playing, setPlaying] = useState(true)
  const [globeReady, setGlobeReady] = useState(false)
  const [visible, setVisible] = useState(false)
  const sectionRef = useRef<HTMLElement>(null)
  const globeStageRef = useRef<HTMLDivElement>(null)
  const cityListRef = useRef<HTMLDivElement>(null)
  const handleGlobeReady = useCallback(() => setGlobeReady(true), [])
  const activeIndex = active % Math.max(entries.length, 1)
  const entry = entries[activeIndex]

  useEffect(() => {
    const section = sectionRef.current
    if (!section) return
    if (typeof IntersectionObserver === 'undefined') {
      const timer = window.setTimeout(() => setVisible(true), 0)
      return () => window.clearTimeout(timer)
    }
    const observer = new IntersectionObserver(
      ([observedEntry]) => setVisible(observedEntry.isIntersecting),
      { rootMargin: '120px 0px', threshold: 0 },
    )
    observer.observe(section)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!motion || !playing || !globeReady || !visible || entries.length < 2) return
    const timer = window.setTimeout(() => {
      setActive((current) => (current + 1) % entries.length)
    }, ATLAS_ROTATION_INTERVAL_MS)
    return () => window.clearTimeout(timer)
  }, [active, entries.length, globeReady, motion, playing, visible])

  useEffect(() => {
    const list = cityListRef.current
    if (!list || !entry) return
    const activeButton = Array.from(list.querySelectorAll<HTMLButtonElement>('button')).find(
      (button) => button.dataset.locationId === entry.city.id,
    )
    if (!activeButton) return
    const target = activeButton.offsetLeft - (list.clientWidth - activeButton.offsetWidth) / 2
    list.scrollTo({
      behavior: motion ? 'smooth' : 'auto',
      left: Math.max(0, target),
    })
  }, [entry, motion])

  function selectCity(cityId: string) {
    const next = entries.findIndex((candidate) => candidate.city.id === cityId)
    if (next >= 0) {
      setPlaying(false)
      setActive(next)
      const stage = globeStageRef.current
      if (stage) {
        const bounds = stage.getBoundingClientRect()
        const centre = bounds.top + bounds.height / 2
        const headerBottom =
          document.querySelector('.site-header')?.getBoundingClientRect().bottom ?? 0
        if (centre < headerBottom + 80 || centre > window.innerHeight - 120) {
          stage.scrollIntoView({ block: 'center', behavior: motion ? 'smooth' : 'instant' })
        }
      }
    }
  }

  return (
    <section
      className="section-space featured-atlas"
      aria-labelledby="featured-atlas-heading"
      data-active-entry={entry?.project?.id ?? entry?.city.id}
      id="one-cikan"
      ref={sectionRef}
    >
      <div className="site-shell">
        <EditableRegion
          as="div"
          className="section-heading"
          data-rtm-edit="site-settings"
          data-rtm-field="homepage__atlasHeading"
          data-rtm-label="Proje rotası başlık ve açıklaması"
        >
          <div>
            <p className="eyebrow">02 / PROJE ROTASI</p>
            <h2 id="featured-atlas-heading">
              <TextAnimate animation="slideUp" as="span" by="word" duration={0.56}>
                {copy.atlasHeading}
              </TextAnimate>{' '}
              <em>
                <TextAnimate
                  animation="blurInUp"
                  as="span"
                  by="character"
                  delay={0.12}
                  duration={0.48}
                  stagger={0.022}
                >
                  {copy.atlasEmphasis}
                </TextAnimate>
              </em>
            </h2>
          </div>
          <TextAnimate animation="fadeIn" as="p" by="line" className="section-intro" delay={0.16}>
            {copy.atlasDescription}
          </TextAnimate>
        </EditableRegion>
        {entry ? (
          <div className="featured-atlas-layout">
            <div className="featured-atlas-map">
              <div className="featured-atlas-map-heading">
                <span className="micro-label">SEÇİLİ KONUM</span>
                <p>
                  {entry.city.name}
                  <span>
                    {entry.city.name === entry.city.countryName
                      ? 'Ülke konumu'
                      : entry.city.countryName}
                  </span>
                </p>
                <span className="micro-label">
                  {String(activeIndex + 1).padStart(2, '0')} /{' '}
                  {String(entries.length).padStart(2, '0')}
                </span>
              </div>
              <div
                className="featured-atlas-globe-stage"
                ref={globeStageRef}
                onPointerDown={() => setPlaying(false)}
              >
                <div className="featured-atlas-globe-orbit" aria-hidden="true" />
                <GlobeErrorBoundary fallback={<AtlasGlobeFallback />}>
                  <AtlasGlobeCanvas
                    cities={visibleCities}
                    onSelectCity={selectCity}
                    selectedCityId={entry.city.id}
                    variant="atlas"
                    onReady={handleGlobeReady}
                  />
                </GlobeErrorBoundary>
                <div className="featured-atlas-globe-meta" aria-hidden="true">
                  <span>
                    <i /> {entry.project ? 'CANLI PROJE ROTASI' : 'KONUM ROTASI'}
                  </span>
                  <span>SÜRÜKLE / DÖNDÜR</span>
                </div>
              </div>
              <div
                className="featured-atlas-city-list"
                aria-label="Harita konumları"
                ref={cityListRef}
              >
                {visibleCities.map((city) => (
                  <button
                    type="button"
                    key={city.id}
                    data-location-id={city.id}
                    aria-pressed={city.id === entry.city.id}
                    onClick={() => selectCity(city.id)}
                  >
                    {city.name}
                  </button>
                ))}
              </div>
              {motion && entries.length > 1 ? (
                <div className="atlas-playback">
                  <button
                    className="atlas-play-control"
                    type="button"
                    aria-label={playing ? 'Otomatik geçişi durdur' : 'Otomatik geçişi başlat'}
                    onClick={() => setPlaying((value) => !value)}
                  >
                    <span aria-hidden="true">{playing ? 'Ⅱ' : '▶'}</span>
                    {playing ? 'Otomatik keşif' : 'Keşfe devam et'}
                  </button>
                  <span className="atlas-playback-note">
                    {playing ? '3 saniyede bir proje' : 'Seçtiğiniz konumda duraklatıldı'}
                  </span>
                </div>
              ) : null}
            </div>
            {entry.project ? (
              <EditableRegion
                as="article"
                className="atlas-project-card"
                key={entry.project.id}
                data-rtm-edit={`projects:${entry.project.id}`}
                data-rtm-field="coverImage"
                data-rtm-label={`${entry.project.title} · Küre proje kartı`}
              >
                <Link
                  className="atlas-project-image"
                  href={projectHref(entry.project.slug)}
                  aria-label={`${entry.project.title} projesini incele`}
                >
                  {entry.project.coverImage ? (
                    <Image
                      src={entry.project.coverImage.url}
                      alt={entry.project.coverImage.alt}
                      fill
                      sizes="(min-width: 900px) 48vw, 92vw"
                      className="object-cover"
                    />
                  ) : (
                    <span className="image-placeholder micro-label">Görsel hazırlanıyor</span>
                  )}
                  <span className="atlas-project-index">
                    {String(activeIndex + 1).padStart(2, '0')}
                  </span>
                </Link>
                <div className="atlas-project-copy">
                  <p className="eyebrow">
                    {entry.city.name.toLocaleUpperCase('tr-TR')} /{' '}
                    {entry.city.countryName.toLocaleUpperCase('tr-TR')}
                  </p>
                  <h3>{entry.project.title}</h3>
                  {entry.project.description ? <p>{entry.project.description}</p> : null}
                  <Link className="text-link" href={projectHref(entry.project.slug)}>
                    Projeyi incele <span aria-hidden="true">↗</span>
                  </Link>
                </div>
              </EditableRegion>
            ) : (
              <article className="atlas-project-card atlas-location-card" key={entry.city.id}>
                <div className="atlas-project-image atlas-location-placeholder" aria-hidden="true">
                  {entry.city.countryCode}
                </div>
                <div className="atlas-project-copy">
                  <p className="eyebrow">
                    {entry.city.name === entry.city.countryName
                      ? 'HARİTA KONUMU'
                      : entry.city.countryName}
                  </p>
                  <h3>{entry.city.name}</h3>
                  <p>Bu konum için henüz öne çıkan bir proje yayınlanmadı.</p>
                  <Link className="text-link" href="/projeler">
                    Projeleri incele <span aria-hidden="true">↗</span>
                  </Link>
                </div>
              </article>
            )}
          </div>
        ) : (
          <div className="featured-atlas-empty">
            <p className="eyebrow">PROJE ROTASI</p>
            <h3>Öne çıkan projeler yayınlandığında burada yer alacak.</h3>
          </div>
        )}
      </div>
    </section>
  )
}
