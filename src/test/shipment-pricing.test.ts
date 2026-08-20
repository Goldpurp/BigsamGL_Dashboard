import { describe, expect, it } from 'vitest'
import {
  servicePriceMatchesRoute,
  shipmentLineGross,
  shipmentLineNet,
} from '../lib/shipment-pricing'

const mainlandRoute = {
  id:'route-mainland',
  label:'United Kingdom → Nigeria',
  destinationCity:'Lagos Mainland',
}

const islandRoute = {
  id:'route-island',
  label:'United Kingdom → Nigeria',
  destinationCity:'Lagos Island',
}

describe('service route pricing', () => {
  it('uses the displayed per-kilogram rate in the exact shipment calculation', () => {
    expect(shipmentLineGross(45, 6.5)).toBe(292.5)
    expect(shipmentLineNet(45, 6.5, 12.5)).toBe(280)
  })

  it('does not apply a linked destination price to another route in the corridor', () => {
    const islandPrice = {
      serviceRouteId:'route-island',
      route:'United Kingdom → Nigeria',
      destinationZone:'Lagos Island',
    }

    expect(servicePriceMatchesRoute(islandPrice, islandRoute)).toBe(true)
    expect(servicePriceMatchesRoute(islandPrice, mainlandRoute)).toBe(false)
  })

  it('uses the destination area to disambiguate legacy unlinked prices', () => {
    const legacyIslandPrice = {
      route:'  United Kingdom   → Nigeria ',
      destinationZone:'LAGOS ISLAND',
    }

    expect(servicePriceMatchesRoute(legacyIslandPrice, islandRoute)).toBe(true)
    expect(servicePriceMatchesRoute(legacyIslandPrice, mainlandRoute)).toBe(false)
  })
})
