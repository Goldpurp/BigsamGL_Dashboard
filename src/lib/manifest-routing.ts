import type { ServiceRouteOption } from '../data/service-routes'
import type { Manifest } from '../types'
import { countryCodeFromText, countryNameFromCode } from './manifest-corridor'

const originCountryByHub: Record<ServiceRouteOption['origin'], string> = {
  manchester:'GB',
  lagos:'NG',
  guangzhou:'CN',
}

const hubCityByCountry: Record<string, string> = {
  GB:'Manchester',
  NG:'Lagos',
  CN:'Guangzhou',
}

const shortCode = (code: string) => code === 'GB' ? 'UK' : code

export function countryWithCode(value: string) {
  const code = countryCodeFromText(value)
  return code ? `${countryNameFromCode(code)}, ${shortCode(code)}` : value
}

function cityFromPlace(value: string, countryCode: string) {
  const normalized = value.toLowerCase()
  if (normalized.includes('manchester')) return 'Manchester'
  if (normalized.includes('lagos')) return 'Lagos'
  if (normalized.includes('guangzhou')) return 'Guangzhou'
  return hubCityByCountry[countryCode]
}

export function routeOriginHubName(route: ServiceRouteOption) {
  return hubCityByCountry[originCountryByHub[route.origin]]
}

export function routeOriginDisplay(route: ServiceRouteOption) {
  const code = originCountryByHub[route.origin]
  return `${routeOriginHubName(route)}, ${shortCode(code)}`
}

export function routeCorridorCountryCode(route: ServiceRouteOption,
  selectedDestination?: string) {
  if (route.manifestDestinationUsesFinalCountry)
    return countryCodeFromText(selectedDestination ?? route.destinationCountries?.[0] ??
      route.destinationCountry)
  return countryCodeFromText(route.manifestDestinationCountry ?? route.destinationCountry)
}

export function routeCorridorCountryDisplay(route: ServiceRouteOption,
  selectedDestination?: string) {
  return countryWithCode(routeCorridorCountryCode(route, selectedDestination))
}

export function routeDestinationDisplay(route: ServiceRouteOption,
  selectedDestination?: string) {
  const code = routeCorridorCountryCode(route, selectedDestination)
  if (route.manifestDestinationUsesFinalCountry) return countryWithCode(code)
  const city = hubCityByCountry[code]
  return city ? `${city}, ${shortCode(code)}` : countryWithCode(code)
}

export function publishedManifestDirection(route: ServiceRouteOption,
  selectedDestination?: string) {
  return `${routeOriginDisplay(route)} → ${routeDestinationDisplay(route, selectedDestination)}`
}

export function manifestDirection(manifest: Manifest) {
  const originCode = countryCodeFromText(manifest.portOfLoading)
  const destinationCode = countryCodeFromText(manifest.portOfDischarge)
  const originCity = cityFromPlace(manifest.portOfLoading, originCode)
  const destinationCity = cityFromPlace(manifest.portOfDischarge, destinationCode)
  const origin = originCity
    ? `${originCity}, ${shortCode(originCode)}`
    : countryWithCode(originCode)
  const destination = destinationCity
    ? `${destinationCity}, ${shortCode(destinationCode)}`
    : countryWithCode(destinationCode)
  return `${origin} → ${destination}`
}

function localDate(value: string) {
  const [year, month, day] = value.split('-').map(Number)
  if (!year || !month || !day) return null
  const date = new Date(year, month - 1, day, 12)
  return Number.isNaN(date.getTime()) ? null : date
}

function isoDate(value: Date) {
  const year = value.getFullYear()
  const month = String(value.getMonth() + 1).padStart(2, '0')
  const day = String(value.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

/** Uses the upper end of the published timeline so the operational ETA is not understated. */
export function estimatedManifestArrival(manifestDate: string, timeline: string) {
  const date = localDate(manifestDate)
  if (!date) return ''
  const match = timeline.match(
    /(\d+)(?:\s*[-–—]\s*(\d+))?\s*(working\s+days?|business\s+days?|days?|weeks?)/i)
  if (!match) return ''
  const amount = Number(match[2] ?? match[1])
  const unit = match[3].toLowerCase()
  if (unit.startsWith('week')) {
    date.setDate(date.getDate() + amount * 7)
    return isoDate(date)
  }
  if (unit.startsWith('working') || unit.startsWith('business')) {
    let remaining = amount
    while (remaining > 0) {
      date.setDate(date.getDate() + 1)
      if (date.getDay() !== 0 && date.getDay() !== 6) remaining -= 1
    }
    return isoDate(date)
  }
  date.setDate(date.getDate() + amount)
  return isoDate(date)
}
