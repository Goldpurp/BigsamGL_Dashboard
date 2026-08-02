import { describe, expect, it } from 'vitest'
import { airPackageWeights, paymentPosition, quotationTotals } from '../lib/commercial-rules'
import { isValidMscContainerNumber } from '../lib/integration-adapters'
import { ApiProblem, userFacingError } from '../lib/api-client'
import { money } from '../lib/format'
import { quotationMatchesManifest, shipmentMatchesManifest } from '../lib/manifest-corridor'
import type { CustomerShipment, Manifest, Quotation } from '../types'

const manifest = {
  id:'manifest-id', mode:'Air', portOfLoading:'United Kingdom',
  portOfDischarge:'Nigeria', lineItems:[],
} as unknown as Manifest

describe('critical commercial journeys', () => {
  it('keeps quotation rows, discount and final amount consistent', () => {
    expect(quotationTotals([
      { quantity:2, unitPrice:40 },
      { quantity:1, unitPrice:25 },
    ], 5)).toEqual({ subtotal:105, discount:5, total:100, discountValid:true })
  })

  it('charges each air package by the greater rounded weight', () => {
    expect(airPackageWeights({
      quantity:3, actualWeightKg:8.4, lengthCm:50, widthCm:40, heightCm:30,
    })).toEqual({ quantity:3, actualWeightKg:24, volumetricWeightKg:36, chargeableWeightKg:36 })
  })

  it('only accepts matching shipment and quotation manifest corridors', () => {
    const shipment = { route:'United Kingdom → Nigeria', service:'Air freight', destinationCountry:'Nigeria' } as CustomerShipment
    const quotation = { route:'United Kingdom → Nigeria', mode:'Air' } as Quotation
    expect(shipmentMatchesManifest(shipment, manifest)).toBe(true)
    expect(quotationMatchesManifest(quotation, manifest, [])).toBe(true)
    expect(shipmentMatchesManifest({ ...shipment, service:'Sea freight' }, manifest)).toBe(false)
  })

  it('tracks repeated payments until the invoice closes', () => {
    expect(paymentPosition(150, 60)).toMatchObject({ balance:90, status:'Partial' })
    expect(paymentPosition(150, 140, 10)).toMatchObject({ balance:0, status:'Paid' })
  })

  it('uses the plain dollar sign for USD throughout the dashboard', () => {
    expect(money(0, 'USD')).toBe('$0.00')
    expect(money(1250.5, 'USD')).toBe('$1,250.50')
  })

  it('accepts an MSC container number and rejects internal-looking references', () => {
    expect(isValidMscContainerNumber('DFSU7298082')).toBe(true)
    expect(isValidMscContainerNumber('BGL-UEND9-DHID')).toBe(false)
  })

  it('turns API failures into clear prompts for staff', () => {
    expect(userFacingError(new ApiProblem({
      title:'Shipment rule was not satisfied',
      status:422,
      detail:'The selected manifest does not use the shipment route.',
      errors:{ manifestId:['Choose a manifest for the same route and method.'] },
    }))).toBe('Choose a manifest for the same route and method.')
    expect(userFacingError(new TypeError('Failed to fetch')))
      .toBe('The server could not be reached. Check the connection, then try again.')
  })
})
