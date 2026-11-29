import { describe, expect, it } from 'vitest'
import { resolveGlobeCoordinates } from '@/lib/globeCoordinates'

describe('globe coordinate selection', () => {
  it('uses the project-specific point when both coordinates are valid', () => {
    expect(
      resolveGlobeCoordinates({
        cityLatitude: 41,
        cityLongitude: 29,
        projectLatitude: 38.4237,
        projectLongitude: 27.1428,
      }),
    ).toEqual({ lat: 38.4237, lng: 27.1428, source: 'project' })
  })

  it('falls back to the city without rejecting valid zero coordinates', () => {
    expect(
      resolveGlobeCoordinates({
        cityLatitude: 0,
        cityLongitude: 0,
        projectLatitude: 91,
        projectLongitude: 27,
      }),
    ).toEqual({ lat: 0, lng: 0, source: 'city' })
  })

  it('omits a marker when neither coordinate pair is complete and valid', () => {
    expect(
      resolveGlobeCoordinates({
        cityLatitude: 95,
        cityLongitude: 29,
        projectLatitude: 38,
      }),
    ).toBeUndefined()
  })
})
