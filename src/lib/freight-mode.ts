import type { CustomerShipment } from '../types'

export const freightModeFilterOptions = ['All', 'Air', 'Sea'] as const

export type FreightMode = Exclude<(typeof freightModeFilterOptions)[number], 'All'>
export type FreightModeFilter = (typeof freightModeFilterOptions)[number]
export type TransportCategory = FreightMode | 'Other'

export const transportCategoryOptions: ReadonlyArray<{
  value: TransportCategory
  label: string
}> = [
  { value:'Air', label:'Air freight' },
  { value:'Sea', label:'Sea freight' },
  { value:'Other', label:'Other / non-freight' },
]

export function transportCategoryLabel(value: TransportCategory) {
  return transportCategoryOptions.find((option) => option.value === value)?.label ?? value
}

export function freightModeFromShipment(
  shipment?: Pick<CustomerShipment, 'service'>,
): FreightMode | undefined {
  if (shipment?.service === 'Air freight') return 'Air'
  if (shipment?.service === 'Sea freight') return 'Sea'
  return undefined
}

export function buildInvoiceFreightModeIndex(
  shipments: ReadonlyArray<Pick<CustomerShipment, 'id' | 'invoiceId' | 'invoiceNumber' | 'service'>>,
) {
  const index = new Map<string, FreightMode>()

  shipments.forEach((shipment) => {
    const mode = freightModeFromShipment(shipment)
    if (!mode) return
    ;[shipment.id, shipment.invoiceId, shipment.invoiceNumber]
      .filter((reference): reference is string => Boolean(reference))
      .forEach((reference) => index.set(reference, mode))
  })

  return index
}

export function matchesFreightMode(
  actualMode: FreightMode | undefined,
  filter: FreightModeFilter,
) {
  return filter === 'All' || actualMode === filter
}
