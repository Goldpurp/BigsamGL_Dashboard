import { describe, expect, it } from 'vitest'
import {
  buildInvoiceFreightModeIndex,
  freightModeFromShipment,
  matchesFreightMode,
  transportCategoryLabel,
} from '../lib/freight-mode'

describe('freight mode filtering', () => {
  it('classifies Air and Sea shipments while leaving Road unclassified', () => {
    expect(freightModeFromShipment({ service:'Air freight' })).toBe('Air')
    expect(freightModeFromShipment({ service:'Sea freight' })).toBe('Sea')
    expect(freightModeFromShipment({ service:'Road freight' })).toBeUndefined()
  })

  it('matches All without hiding unclassified records', () => {
    expect(matchesFreightMode(undefined, 'All')).toBe(true)
    expect(matchesFreightMode(undefined, 'Air')).toBe(false)
    expect(matchesFreightMode('Sea', 'Sea')).toBe(true)
  })

  it('indexes every invoice reference attached to a shipment', () => {
    const index = buildInvoiceFreightModeIndex([
      {
        id:'BGL100INV',
        invoiceId:'invoice-api-id',
        invoiceNumber:'BGL100INV',
        service:'Air freight',
      },
      {
        id:'BGL200INV',
        invoiceNumber:'BGL200INV',
        service:'Sea freight',
      },
    ])

    expect(index.get('BGL100INV')).toBe('Air')
    expect(index.get('invoice-api-id')).toBe('Air')
    expect(index.get('BGL200INV')).toBe('Sea')
  })

  it('uses clear labels for transaction transport categories', () => {
    expect(transportCategoryLabel('Air')).toBe('Air freight')
    expect(transportCategoryLabel('Sea')).toBe('Sea freight')
    expect(transportCategoryLabel('Other')).toBe('Other / non-freight')
  })
})
