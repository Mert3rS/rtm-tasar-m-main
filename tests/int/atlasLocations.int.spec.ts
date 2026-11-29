import { describe, expect, it } from 'vitest'
import { atlasEntries } from '@/lib/atlasLocations'
import type { GlobeCity } from '@/types/globe'
import type { ProjectCardData } from '@/types/portfolio'

describe('requested atlas locations', () => {
  it('keeps Turkish cities and the three countries selectable without manufacturing portfolio content', () => {
    const entries = atlasEntries([], [])
    expect(entries.map(({ city }) => city.name)).toEqual([
      'İstanbul',
      'İzmir',
      'Hollanda',
      'Suudi Arabistan',
      'Katar',
    ])
    expect(entries.map(({ city }) => city.countryCode)).toEqual(['TR', 'TR', 'NL', 'SA', 'QA'])
    for (const entry of entries) {
      expect(entry.project).toBeUndefined()
      expect(entry.city.projects).toEqual([])
      expect(entry.city.projectCount).toBe(0)
    }
  })

  it('replaces a country placeholder with its public featured project and exact project position', () => {
    const project: ProjectCardData = {
      id: '42',
      title: 'DEMO published project',
      slug: 'demo-published',
      categories: [],
      featured: true,
      coverImage: { url: '/api/media/file/demo.jpg', alt: 'DEMO test image' },
    }
    const city: GlobeCity = {
      id: 'project-42',
      name: 'DEMO city',
      countryName: 'Hollanda',
      countryCode: 'NL',
      lat: 52.1,
      lng: 4.3,
      projects: [project],
      projectCount: 1,
    }
    const entries = atlasEntries([city], [project])
    expect(entries).toHaveLength(5)
    expect(entries[0]).toEqual({ city, project })
    expect(entries.some(({ city }) => city.id === 'country-nl')).toBe(false)
    expect(city.projects).toEqual([project])
  })

  it.each(['İstanbul', 'Istanbul', 'İSTANBUL'])(
    'replaces only the matching Turkish city placeholder for %s',
    (name) => {
      const project: ProjectCardData = {
        id: '43',
        title: 'DEMO Turkish project',
        slug: 'demo-turkish',
        categories: [],
        featured: true,
      }
      const city: GlobeCity = {
        id: 'project-43',
        name,
        slug: 'custom-city-slug',
        countryName: 'Türkiye',
        countryCode: 'TR',
        lat: 41.1,
        lng: 29.2,
        projects: [project],
        projectCount: 1,
      }
      const entries = atlasEntries([city], [project])
      expect(entries[0]).toEqual({ city, project })
      expect(entries.some(({ city }) => city.id === 'location-istanbul')).toBe(false)
      expect(entries.some(({ city }) => city.id === 'location-izmir')).toBe(true)
      expect(entries.filter(({ city }) => city.countryCode !== 'TR')).toHaveLength(3)
    },
  )

  it('does not use a city project outside the public homepage selection', () => {
    const city: GlobeCity = {
      id: 'city-1',
      name: 'DEMO city',
      countryName: 'Katar',
      countryCode: 'QA',
      lat: 25.3,
      lng: 51.5,
      projectCount: 1,
      projects: [{ id: '7', title: 'DEMO not featured', slug: 'demo-not-featured' }],
    }
    const entries = atlasEntries([city], [])
    expect(entries.every((entry) => !entry.project)).toBe(true)
    expect(entries.find(({ city }) => city.countryCode === 'QA')?.city.id).toBe('country-qa')
  })
})
