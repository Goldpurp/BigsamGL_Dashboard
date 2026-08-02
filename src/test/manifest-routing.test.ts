import { describe, expect, it } from 'vitest'
import { serviceRouteOptions } from '../data/service-routes'
import {
  estimatedManifestArrival,
  publishedManifestDirection,
  routeCorridorCountryDisplay,
  routeOriginHubName,
} from '../lib/manifest-routing'

function route(id: string) {
  const match = serviceRouteOptions.find((item) => item.id === id)
  if (!match) throw new Error(`Missing route fixture: ${id}`)
  return match
}

describe('manifest route presentation', () => {
  it('presents the UK to Nigeria corridor as its actual hubs', () => {
    const service = route('uk-ng-air-mainland')
    expect(publishedManifestDirection(service)).toBe('Manchester, UK → Lagos, NG')
    expect(routeOriginHubName(service)).toBe('Manchester')
    expect(routeCorridorCountryDisplay(service)).toBe('Nigeria, NG')
  })

  it('presents reverse and China corridors using their operational hubs', () => {
    expect(publishedManifestDirection(route('ng-uk-air-man')))
      .toBe('Lagos, NG → Manchester, UK')
    expect(publishedManifestDirection(route('cn-ng-sea-lagos')))
      .toBe('Guangzhou, CN → Lagos, NG')
  })

  it('uses the selected final country for direct grouped routes', () => {
    expect(publishedManifestDirection(route('uk-usca-air'), 'CA'))
      .toBe('Manchester, UK → Canada, CA')
  })
})

describe('manifest expected arrival', () => {
  it('uses the latest working-day estimate and skips weekends', () => {
    expect(estimatedManifestArrival('2026-08-04', '5–7 working days to Lagos'))
      .toBe('2026-08-13')
  })

  it('uses the latest week estimate', () => {
    expect(estimatedManifestArrival('2026-08-04', '6–8 weeks to Lagos'))
      .toBe('2026-09-29')
  })
})
