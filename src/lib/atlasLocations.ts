import type { GlobeCity } from '@/types/globe'
import type { ProjectCardData } from '@/types/portfolio'

export type AtlasEntry = {
  city: GlobeCity
  project?: ProjectCardData
}

// User-requested geographic placeholders, never portfolio or service-coverage claims.
// Approximate country reference points: archived CIA World Factbook geography data.
// https://thefactbook.org/fields/geographic-coordinates
const additionalCountries = [
  { name: 'Hollanda', slug: 'hollanda', code: 'NL', lat: 52.5167, lng: 5.7667 },
  { name: 'Suudi Arabistan', slug: 'suudi-arabistan', code: 'SA', lat: 25, lng: 45 },
  { name: 'Katar', slug: 'katar', code: 'QA', lat: 25.5, lng: 51.25 },
]

const additionalCities = [
  { name: 'İstanbul', slug: 'istanbul', lat: 41.0082, lng: 28.9784 },
  { name: 'İzmir', slug: 'izmir', lat: 38.4237, lng: 27.1428 },
]

function cityKey(value: string) {
  return value.trim().replaceAll('İ', 'I').replaceAll('ı', 'i').toLowerCase()
}

export function atlasEntries(cities: GlobeCity[], projects: ProjectCardData[]): AtlasEntry[] {
  const entries: AtlasEntry[] = projects.flatMap((project) => {
    const city = cities.find((candidate) =>
      candidate.projects.some((item) => item.id === project.id),
    )
    return city ? [{ project, city }] : []
  })

  for (const city of additionalCities) {
    const hasProject = entries.some(
      (entry) =>
        entry.city.countryCode.toUpperCase() === 'TR' &&
        (entry.city.slug === city.slug || cityKey(entry.city.name) === cityKey(city.name)),
    )
    if (hasProject) continue
    entries.push({
      city: {
        id: `location-${city.slug}`,
        name: city.name,
        slug: city.slug,
        countryName: 'Türkiye',
        countrySlug: 'turkiye',
        countryCode: 'TR',
        lat: city.lat,
        lng: city.lng,
        projectCount: 0,
        projects: [],
      },
    })
  }

  for (const country of additionalCountries) {
    if (entries.some(({ city }) => city.countryCode.toUpperCase() === country.code)) continue
    entries.push({
      city: {
        id: `country-${country.code.toLowerCase()}`,
        name: country.name,
        slug: country.slug,
        countryName: country.name,
        countrySlug: country.slug,
        countryCode: country.code,
        lat: country.lat,
        lng: country.lng,
        projectCount: 0,
        projects: [],
      },
    })
  }

  return entries
}
