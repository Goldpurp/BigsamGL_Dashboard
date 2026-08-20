import { describe, expect, it } from 'vitest'
import {
  matchesShipmentStage,
  shipmentIsAtOriginWarehouse,
  shipmentIsOnClosedManifest,
  shipmentStageFilterFromParameter,
  shipmentStageParameter,
} from '../lib/shipment-stage'
import type { CustomerShipment, Manifest } from '../types'

describe('shipment stage drill-down', () => {
  it('maps overview URLs to their exact operational subsets', () => {
    expect(shipmentStageFilterFromParameter('warehouse')).toBe('At warehouse')
    expect(shipmentStageFilterFromParameter('on-the-move')).toBe('On the move')
    expect(shipmentStageParameter('On the move')).toBe('on-the-move')
  })

  it('keeps warehouse bookings separate from departed shipments', () => {
    expect(matchesShipmentStage('New', 'At warehouse')).toBe(true)
    expect(matchesShipmentStage('At hub', 'At warehouse')).toBe(true)
    expect(matchesShipmentStage('Ready to send', 'At warehouse')).toBe(true)
    expect(matchesShipmentStage('On the way', 'At warehouse')).toBe(false)
    expect(matchesShipmentStage('On the way', 'On the move')).toBe(true)
    expect(matchesShipmentStage('Arrived', 'On the move')).toBe(false)
    expect(matchesShipmentStage('Arrived', 'Arrived')).toBe(true)
    expect(matchesShipmentStage('Arrived', 'At warehouse')).toBe(false)
    expect(matchesShipmentStage('Delivered', 'Delivered')).toBe(true)
    expect(matchesShipmentStage('Delivered', 'Arrived')).toBe(false)
  })
})

describe('shipmentIsOnClosedManifest', () => {
  it('removes a manifest shipment from warehouse views only after departure closes the manifest', () => {
    const shipment = { id: 'shipment-id', invoiceNumber: 'BGL123INV' } as CustomerShipment
    const manifest = {
      operationalStatus: 'Pending',
      lineItems: [{ trackingNumber: 'shipment-id', invoiceNumber: 'BGL123INV' }],
    } as Manifest

    expect(shipmentIsOnClosedManifest(shipment, [manifest])).toBe(false)
    expect(shipmentIsOnClosedManifest(shipment, [
      { ...manifest, operationalStatus: 'Closed' },
    ])).toBe(true)
  })

  it('counts only bookings that are physically still at the origin hub', () => {
    const pendingShipment = {
      id: 'BGL-PENDING',
      invoiceNumber: 'BGL100INV',
      status: 'Ready to send',
    } as CustomerShipment
    const departedLegacyShipment = {
      id: 'BGL-DEPARTED',
      invoiceNumber: 'BGL200INV',
      status: 'Ready to send',
    } as CustomerShipment
    const manifests = [{
      operationalStatus: 'Closed',
      lineItems: [{
        trackingNumber: 'legacy-reference',
        invoiceNumber: 'BGL200INV',
      }],
    }] as Manifest[]

    expect(shipmentIsAtOriginWarehouse(pendingShipment, manifests)).toBe(true)
    expect(shipmentIsAtOriginWarehouse(departedLegacyShipment, manifests)).toBe(false)
    expect(shipmentIsAtOriginWarehouse({
      ...pendingShipment,
      status: 'On the way',
    }, manifests)).toBe(false)
  })
})
