import type { CustomerShipment, SeaCargoEntry } from '../types'

export type SeaChargeBasis = 'Box sizes' | 'Items' | 'Box sizes and items' | 'Not recorded'

interface RoutePriceIdentity {
  serviceRouteId?: string | null
  route?: string | null
  destinationZone?: string | null
}

interface ServiceRouteIdentity {
  id: string
  label: string
  destinationCity?: string | null
}

function normalizedRouteText(value?: string | null) {
  return (value ?? '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('en-GB')
}

/**
 * Associates a catalogue price with exactly one selectable service-route variant.
 * Current records use the route id. The destination-area check keeps old, unlinked
 * price rows from being repeated across every route in the same country corridor.
 */
export function servicePriceMatchesRoute(
  price: RoutePriceIdentity,
  route: ServiceRouteIdentity,
) {
  const linkedRouteId = price.serviceRouteId?.trim()
  if (linkedRouteId) return linkedRouteId === route.id

  if (normalizedRouteText(price.route) !== normalizedRouteText(route.label)) return false

  const priceArea = normalizedRouteText(price.destinationZone)
  const routeArea = normalizedRouteText(route.destinationCity)
  return !priceArea || !routeArea || priceArea === routeArea
}

function seaEntryKind(entry: SeaCargoEntry) {
  if (entry.chargeType) return entry.chargeType
  return entry.size === 'Other' ? 'Item' : 'BoxSize'
}

export function seaShipmentChargeBasis(shipment: CustomerShipment): SeaChargeBasis {
  const entries = shipment.seaEntries ?? []
  const hasBoxes = entries.some((entry) => seaEntryKind(entry) === 'BoxSize') ||
    (entries.length === 0 && Boolean(shipment.boxes?.length))
  const hasItems = entries.some((entry) => seaEntryKind(entry) === 'Item')

  if (hasBoxes && hasItems) return 'Box sizes and items'
  if (hasBoxes) return 'Box sizes'
  if (hasItems) return 'Items'
  return shipment.pricingMethod === 'Box sizes and items' ? 'Box sizes and items' : 'Not recorded'
}

export function seaShipmentChargeUnit(shipment?: CustomerShipment) {
  if (!shipment) return 'shipment'
  const basis = seaShipmentChargeBasis(shipment)
  if (basis === 'Box sizes') return 'box'
  if (basis === 'Items') return 'item'
  if (basis === 'Box sizes and items') return 'box / item'
  return 'shipment'
}

export function shipmentLineGross(quantity: number, unitPrice: number) {
  return Math.round(Math.max(0, quantity) * Math.max(0, unitPrice) * 100) / 100
}

export function shipmentLineNet(quantity: number, unitPrice: number, discountAmount = 0) {
  const gross = shipmentLineGross(quantity, unitPrice)
  return Math.round(Math.max(0, gross - Math.max(0, discountAmount)) * 100) / 100
}

export function shipmentLineDiscountIsValid(
  quantity: number,
  unitPrice: number,
  discountAmount = 0,
) {
  return Number.isFinite(discountAmount) && discountAmount >= 0 &&
    discountAmount <= shipmentLineGross(quantity, unitPrice)
}
