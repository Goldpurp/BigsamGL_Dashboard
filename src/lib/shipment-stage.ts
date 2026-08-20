import type { CustomerShipment, CustomerShipmentStatus, Manifest } from '../types'

export const shipmentStageFilterOptions = [
  'All',
  'At warehouse',
  'On the move',
  'Arrived',
  'Delivered',
  'Cancelled',
] as const

export type ShipmentStageFilter = (typeof shipmentStageFilterOptions)[number]

const stageByParameter: Record<string, ShipmentStageFilter> = {
  warehouse: 'At warehouse',
  'on-the-move': 'On the move',
  arrived: 'Arrived',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
}

export function shipmentStageFilterFromParameter(value: string | null): ShipmentStageFilter {
  return value ? stageByParameter[value.trim().toLowerCase()] ?? 'All' : 'All'
}

export function shipmentStageParameter(value: ShipmentStageFilter): string | null {
  return Object.entries(stageByParameter).find(([, label]) => label === value)?.[0] ?? null
}

export function matchesShipmentStage(
  status: CustomerShipmentStatus,
  filter: ShipmentStageFilter,
): boolean {
  if (filter === 'All') return true
  if (filter === 'At warehouse') return ['New', 'At hub', 'Ready to send'].includes(status)
  if (filter === 'On the move') return status === 'On the way'
  return status === filter
}

/**
 * A departed manifest is the authoritative warehouse boundary. This protects
 * list filters from legacy/imported shipment rows whose movement label has not
 * yet caught up with the manifest tracking event.
 */
export function shipmentIsOnClosedManifest(
  shipment: Pick<CustomerShipment, 'id' | 'invoiceNumber'>,
  manifests: ReadonlyArray<Pick<Manifest, 'operationalStatus' | 'lineItems'>>,
): boolean {
  const references = new Set(
    [shipment.id, shipment.invoiceNumber]
      .filter((value): value is string => Boolean(value))
      .map((value) => value.trim().toUpperCase()),
  )

  return manifests.some((manifest) =>
    manifest.operationalStatus === 'Closed' && manifest.lineItems.some((line) =>
      [line.trackingNumber, line.shipmentNumber, line.invoiceNumber]
        .filter((value): value is string => Boolean(value))
        .some((value) => references.has(value.trim().toUpperCase())),
    ),
  )
}

/**
 * Origin-hub inventory is a physical, mutually exclusive bucket: a booking is
 * active only while it has not crossed the manifest departure boundary.
 */
export function shipmentIsAtOriginWarehouse(
  shipment: Pick<CustomerShipment, 'id' | 'invoiceNumber' | 'status'>,
  manifests: ReadonlyArray<Pick<Manifest, 'operationalStatus' | 'lineItems'>>,
): boolean {
  return ['New', 'At hub', 'Ready to send'].includes(shipment.status) &&
    !shipmentIsOnClosedManifest(shipment, manifests)
}
