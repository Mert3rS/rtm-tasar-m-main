export type GlobeCoordinates = {
  lat: number
  lng: number
  source: 'city' | 'project'
}

type CoordinateSource = {
  cityLatitude: number | null | undefined
  cityLongitude: number | null | undefined
  projectLatitude?: number | null
  projectLongitude?: number | null
}

function isLatitude(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= -90 && value <= 90
}

function isLongitude(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= -180 && value <= 180
}

export function resolveGlobeCoordinates({
  cityLatitude,
  cityLongitude,
  projectLatitude,
  projectLongitude,
}: CoordinateSource): GlobeCoordinates | undefined {
  if (isLatitude(projectLatitude) && isLongitude(projectLongitude)) {
    return { lat: projectLatitude, lng: projectLongitude, source: 'project' }
  }

  if (isLatitude(cityLatitude) && isLongitude(cityLongitude)) {
    return { lat: cityLatitude, lng: cityLongitude, source: 'city' }
  }

  return undefined
}
