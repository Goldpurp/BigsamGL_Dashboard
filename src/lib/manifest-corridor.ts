import type { ServiceRouteOption } from '../data/service-routes'
import type { CustomerShipment, Manifest, Quotation } from '../types'

const originCountryByHub: Record<ServiceRouteOption['origin'], string> = {
  manchester:'GB',
  lagos:'NG',
  guangzhou:'CN',
}

const regionDisplayNames = typeof Intl.DisplayNames === 'function'
  ? new Intl.DisplayNames(['en'], { type:'region' })
  : null

export function countryCodeFromText(value?: string | null) {
  const normalized = (value ?? '').trim().toUpperCase().replace(/[^A-Z]/g, '')
  if (normalized.includes('USA') && normalized.includes('CANADA')) return 'USCA'
  if (normalized.includes('EUROPE')) return 'EU'
  if (['NIGERIA','NGA'].includes(normalized)) return 'NG'
  if (['UNITEDKINGDOM','GREATBRITAIN','BRITAIN','UK','GBR'].includes(normalized)) return 'GB'
  if (['CHINA','CHN'].includes(normalized)) return 'CN'
  if (['UNITEDSTATES','UNITEDSTATESOFAMERICA','USA'].includes(normalized) ||
      normalized.includes('UNITEDSTATES')) return 'US'
  if (['CANADA','CAN'].includes(normalized) || normalized.includes('CANADA')) return 'CA'
  if (['IRELAND','IRL'].includes(normalized)) return 'IE'
  if (normalized.includes('NIGERIA') || normalized.includes('LAGOS') ||
      normalized.includes('ABUJA') || normalized.includes('PORTHARCOURT')) return 'NG'
  if (normalized.includes('UNITEDKINGDOM') || normalized.includes('MANCHESTER') ||
      normalized.includes('LIVERPOOL')) return 'GB'
  if (normalized.includes('CHINA') || normalized.includes('GUANGZHOU')) return 'CN'
  return normalized.length <= 5 ? normalized : normalized.slice(-5)
}

export function countryNameFromCode(value: string) {
  const code = countryCodeFromText(value)
  if (code === 'GB') return 'United Kingdom'
  if (code === 'NG') return 'Nigeria'
  if (code === 'CN') return 'China'
  if (code === 'US') return 'United States'
  if (code === 'CA') return 'Canada'
  if (code === 'IE') return 'Ireland'
  if (code === 'USCA') return 'USA / Canada'
  if (code === 'EU') return 'Europe'
  if (code.length === 2) return regionDisplayNames?.of(code) ?? value
  return value
}

export function countryRouteFromText(value: string) {
  const [origin = '', destination = ''] = value.split(/\s*(?:→|->|\bto\b)\s*/i)
  const originCode = countryCodeFromText(origin)
  const destinationCode = countryCodeFromText(destination)
  if (!originCode || !destinationCode) return value
  return `${countryNameFromCode(originCode)} → ${countryNameFromCode(destinationCode)}`
}

export function serviceRouteCorridorKey(route: ServiceRouteOption) {
  const destination = route.manifestDestinationUsesFinalCountry
    ? route.destinationCountry
    : route.manifestDestinationCountry ?? route.destinationCountry
  return `${originCountryByHub[route.origin]}-${countryCodeFromText(destination)}-${route.mode}`
}

export function serviceRouteBookingKey(route: ServiceRouteOption) {
  const serviceCode = (route.serviceCode ?? route.id).toUpperCase()
  const variant = serviceCode.includes('BATTERY')
      ? 'battery-goods'
      : 'standard-cargo'
  return `${originCountryByHub[route.origin]}-${countryCodeFromText(route.destinationCountry)}-` +
    `${route.mode}-${variant}`
}

export function serviceRouteCountryLabel(route: ServiceRouteOption) {
  return `${countryNameFromCode(originCountryByHub[route.origin])} → ` +
    `${countryNameFromCode(countryCodeFromText(route.destinationCountry))}`
}

export interface ServiceRouteCorridor {
  key: string
  label: string
  mode: ServiceRouteOption['mode']
  origin: ServiceRouteOption['origin']
  destinationCountry: string
  routes: ServiceRouteOption[]
}

export function groupServiceRoutesByCountry(routes: ServiceRouteOption[]) {
  const corridors = new Map<string, ServiceRouteCorridor>()
  for (const route of routes) {
    const serviceCode = (route.serviceCode ?? route.id).toUpperCase()
    const variant = serviceCode.includes('BATTERY')
        ? 'battery-goods'
        : 'standard-cargo'
    const key = serviceRouteBookingKey(route)
    const current = corridors.get(key)
    if (current) {
      current.routes.push(route)
      continue
    }
    const variantLabel = variant === 'battery-goods'
        ? ' · Battery goods'
        : ''
    corridors.set(key, {
      key,
      label:`${serviceRouteCountryLabel(route)}${variantLabel}`,
      mode:route.mode,
      origin:route.origin,
      destinationCountry:route.manifestDestinationUsesFinalCountry
        ? route.destinationCountry
        : route.manifestDestinationCountry ?? route.destinationCountry,
      routes:[route],
    })
  }
  return [...corridors.values()].sort((first, second) =>
    first.label.localeCompare(second.label) || first.mode.localeCompare(second.mode))
}

export function manifestCorridorKey(manifest: Manifest) {
  return `${countryCodeFromText(manifest.portOfLoading)}-${countryCodeFromText(manifest.portOfDischarge)}-${manifest.mode}`
}

export function countryRouteLabel(manifest: Manifest) {
  return `${countryNameFromCode(countryCodeFromText(manifest.portOfLoading))} → ` +
    `${countryNameFromCode(countryCodeFromText(manifest.portOfDischarge))}`
}

export function shipmentMatchesManifest(shipment: CustomerShipment, manifest: Manifest,
  routes: ServiceRouteOption[] = []) {
  const managedRoute = routes.find((route) =>
    route.serviceCode === shipment.serviceCode || route.id === shipment.serviceCode)
  if (managedRoute?.manifestDestinationUsesFinalCountry) {
    const origin = originCountryByHub[managedRoute.origin]
    const destination = countryCodeFromText(shipment.destinationCountry)
    const mode = shipment.service === 'Sea freight' ? 'Sea' : 'Air'
    return manifestCorridorKey(manifest) === `${origin}-${destination}-${mode}`
  }
  if (managedRoute)
    return serviceRouteCorridorKey(managedRoute) === manifestCorridorKey(manifest)
  const [routeOrigin = '', routeDestination = ''] = shipment.route.split('→').map((part) => part.trim())
  const origin = countryCodeFromText(routeOrigin || shipment.originHub || shipment.branch)
  const destination = countryCodeFromText(
    shipment.destinationCountry || routeDestination || shipment.city)
  const mode = shipment.service === 'Sea freight' ? 'Sea' : 'Air'
  return manifest.mode === mode &&
    countryCodeFromText(manifest.portOfLoading) === origin &&
    countryCodeFromText(manifest.portOfDischarge) === destination
}

export function quotationMatchesManifest(quotation: Quotation, manifest: Manifest,
  routes: ServiceRouteOption[]) {
  const route = routes.find((item) => item.id === quotation.serviceRouteId)
  if (route?.manifestDestinationUsesFinalCountry) {
    const destination = countryCodeFromText(
      quotation.destinationCountry ?? route.destinationCountry)
    return manifestCorridorKey(manifest) ===
      `${originCountryByHub[route.origin]}-${destination}-${route.mode}`
  }
  if (route) return serviceRouteCorridorKey(route) === manifestCorridorKey(manifest)
  const [origin = '', destination = ''] = quotation.route.split('→').map((part) => part.trim())
  return manifest.mode === quotation.mode &&
    countryCodeFromText(manifest.portOfLoading) === countryCodeFromText(origin) &&
    countryCodeFromText(manifest.portOfDischarge) === countryCodeFromText(destination)
}
