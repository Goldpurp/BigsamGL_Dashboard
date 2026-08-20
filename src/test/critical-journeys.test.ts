import { describe, expect, it, vi } from 'vitest'
import {
  airPackageWeights,
  invoicePaymentDraft,
  managedAirBaseRate,
  paymentPosition,
  quotationTotals,
} from '../lib/commercial-rules'
import { isValidMscContainerNumber } from '../lib/integration-adapters'
import { ApiProblem, userFacingError } from '../lib/api-client'
import { money } from '../lib/format'
import { linkedInvoiceEditorPath } from '../lib/invoice-editor'
import { quotationMatchesManifest, shipmentMatchesManifest } from '../lib/manifest-corridor'
import { quotationShipmentPrefill } from '../lib/quotation-shipment-handoff'
import {
  seaShipmentChargeBasis,
  seaShipmentChargeUnit,
  shipmentLineDiscountIsValid,
  shipmentLineGross,
  shipmentLineNet,
} from '../lib/shipment-pricing'
import { createUuid } from '../lib/uuid'
import type { CustomerShipment, Manifest, Quotation, ServicePriceItem } from '../types'

const manifest = {
  id:'manifest-id', mode:'Air', portOfLoading:'United Kingdom',
  portOfDischarge:'Nigeria', lineItems:[],
} as unknown as Manifest

describe('critical commercial journeys', () => {
  it('keeps quotation rows, discount and final amount consistent', () => {
    expect(quotationTotals([
      { quantity:2, unitPrice:40, discountAmount:10 },
      { quantity:1, unitPrice:25 },
    ], 5)).toEqual({
      grossSubtotal:105,
      itemDiscount:10,
      subtotal:95,
      discount:5,
      total:90,
      discountValid:true,
    })
  })

  it('restores every agreed Sea quotation row in the shipment editor', () => {
    const quotation = {
      id:'BGL0001QTE', mode:'Sea', currency:'GBP', lines:[
        { id:'large-box', description:'Large box — clothes', quantity:2, unitPrice:90, discountAmount:10 },
        { id:'machine', description:'Loaded salon machine', quantity:1, unitPrice:250, discountAmount:25 },
      ],
    } as Quotation
    const prices = [{
      id:'large-price', code:'UK-NG-SEA-LARGE', name:'Large box', unit:'box', price:95,
    }] as ServicePriceItem[]

    const prefill = quotationShipmentPrefill(quotation, prices)

    expect(prefill.airPackages).toHaveLength(0)
    expect(prefill.seaEntries).toMatchObject([
      { size:'Large', quantity:'2', amount:'90', description:'Large box — clothes', discountAmount:'10' },
      { size:'Other', quantity:'1', amount:'250', description:'Loaded salon machine', discountAmount:'25' },
    ])
    expect(prefill.subtotalAfterItemDiscounts).toBe(395)
  })

  it('restores an agreed Air rate without turning kilograms into package rows', () => {
    const quotation = {
      id:'BGL0002QTE', mode:'Air', currency:'GBP', lines:[
        { id:'air-rate', description:'Lagos Mainland air freight', quantity:34, unitPrice:5.5, discountAmount:2 },
        { id:'handling', description:'Special handling', quantity:1, unitPrice:20, discountAmount:5 },
      ],
    } as Quotation
    const prices = [{
      id:'air-base', code:'UK-NG-AIR-MAINLAND-BASE', name:'Lagos Mainland air freight',
      method:'Air', status:'Active', unit:'kg', group:'Base rate', price:6,
    }] as ServicePriceItem[]

    const prefill = quotationShipmentPrefill(quotation, prices)

    expect(prefill.airPackages).toHaveLength(1)
    expect(prefill.airPackages[0]).toMatchObject({
      description:'Box', quantity:'1', actualWeightKg:'34', discountAmount:'2',
    })
    expect(prefill.catalogueAppliedPrices).toEqual({ 'air-base':'5.5' })
    expect(prefill.extraCharges).toMatchObject([
      { description:'Special handling', quantity:'1', unitPrice:'20', discountAmount:'5' },
    ])
    expect(prefill.subtotalAfterItemDiscounts).toBe(200)
  })

  it('transfers structured quotation package counts and measurements unchanged', () => {
    const quotation = {
      id:'BGL0003QTE', mode:'Air', currency:'GBP', goodsType:'Mixed',
      contents:'Clothes and electronics', lines:[{
        id:'package-row', entryKind:'AirPackage', description:'Box', quantity:3,
        actualWeightKg:8.4, lengthCm:50, widthCm:40, heightCm:30,
        volumetricWeightKg:36, chargeableWeightKg:36, chargeableQuantity:36,
        unitPrice:6, discountAmount:12,
      }],
    } as Quotation
    const prices = [{
      id:'air-base', code:'UK-NG-AIR-BASE', name:'Air freight',
      method:'Air', status:'Active', unit:'kg', group:'Base rate', price:6,
    }] as ServicePriceItem[]

    const prefill = quotationShipmentPrefill(quotation, prices)

    expect(prefill.airPackages).toEqual([expect.objectContaining({
      description:'Box', quantity:'3', actualWeightKg:'8.4',
      lengthCm:'50', widthCm:'40', heightCm:'30', discountAmount:'12',
    })])
    expect(prefill.extraCharges).toHaveLength(0)
    expect(prefill.billableQuantity).toBe(36)
    expect(prefill.subtotalAfterItemDiscounts).toBe(204)
  })

  it('uses the active managed kilogram price as the quotation Air rate', () => {
    const selected = managedAirBaseRate([
      { id:'inactive', method:'Air', status:'Inactive', group:'Base rate', unit:'kg', price:4 },
      { id:'charge', method:'Air', status:'Active', group:'Surcharge', unit:'service', price:20 },
      { id:'base', method:'Air', status:'Active', group:'Base rate', unit:'kg', price:6 },
    ] as ServicePriceItem[])

    expect(selected?.id).toBe('base')
    expect(selected?.price).toBe(6)
  })

  it('restores Sea packaging charges separately from physical cargo rows', () => {
    const quotation = {
      id:'BGL0004QTE', mode:'Sea', currency:'GBP', lines:[
        { id:'box', entryKind:'SeaEntry', seaSize:'Large', description:'Clothes',
          quantity:2, unitPrice:90, discountAmount:10 },
        { id:'barrel', entryKind:'Charge', description:'Packaging barrel',
          quantity:1, unitPrice:25, discountAmount:5 },
        { id:'bag', entryKind:'Charge', description:'Amazon bag',
          quantity:3, unitPrice:4, discountAmount:0 },
      ],
    } as Quotation

    const prefill = quotationShipmentPrefill(quotation, [])

    expect(prefill.seaEntries).toMatchObject([
      { size:'Large', quantity:'2', amount:'90', description:'Clothes', discountAmount:'10' },
    ])
    expect(prefill.extraCharges).toMatchObject([
      { description:'Packaging barrel', quantity:'1', unitPrice:'25', discountAmount:'5' },
      { description:'Amazon bag', quantity:'3', unitPrice:'4', discountAmount:'0' },
    ])
    expect(prefill.billableQuantity).toBe(2)
    expect(prefill.subtotalAfterItemDiscounts).toBe(202)
  })

  it('applies a row discount before the final shipment discount', () => {
    expect(shipmentLineGross(2, 40)).toBe(80)
    expect(shipmentLineNet(2, 40, 12.5)).toBe(67.5)
    expect(shipmentLineDiscountIsValid(2, 40, 80)).toBe(true)
    expect(shipmentLineDiscountIsValid(2, 40, 80.01)).toBe(false)
  })

  it('creates request identifiers when mobile LAN HTTP has no randomUUID', () => {
    vi.stubGlobal('crypto', {
      getRandomValues: (values: Uint8Array) => {
        values.fill(7)
        return values
      },
    })
    try {
      expect(createUuid()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
    } finally {
      vi.unstubAllGlobals()
    }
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

  it('allows unpaid and part-paid invoices to receive only their outstanding balance', () => {
    expect(invoicePaymentDraft(2090, '600')).toMatchObject({
      amount:600, remaining:1490, valid:true,
    })
    expect(invoicePaymentDraft(1490, '1490')).toMatchObject({
      amount:1490, remaining:0, valid:true,
    })
    expect(invoicePaymentDraft(1490, '1490.01')).toMatchObject({
      remaining:1490, valid:false,
      error:'The payment cannot be greater than the outstanding balance.',
    })
  })

  it('uses the plain dollar sign for USD throughout the dashboard', () => {
    expect(money(0, 'USD')).toBe('$0.00')
    expect(money(1250.5, 'USD')).toBe('$1,250.50')
  })

  it('accepts an MSC container number and rejects internal-looking references', () => {
    expect(isValidMscContainerNumber('DFSU7298082')).toBe(true)
    expect(isValidMscContainerNumber('BGL-UEND9-DHID')).toBe(false)
  })

  it('labels Sea pricing from the exact saved entry types', () => {
    const sea = { service:'Sea freight', pricingMethod:'Box sizes and items' } as CustomerShipment
    const box = { id:'box', size:'Large', quantity:1, amount:100, chargeType:'BoxSize' } as const
    const item = { id:'item', size:'Other', quantity:1, amount:80, chargeType:'Item' } as const

    expect(seaShipmentChargeBasis({ ...sea, seaEntries:[box] })).toBe('Box sizes')
    expect(seaShipmentChargeUnit({ ...sea, seaEntries:[box] })).toBe('box')
    expect(seaShipmentChargeBasis({ ...sea, seaEntries:[item] })).toBe('Items')
    expect(seaShipmentChargeUnit({ ...sea, seaEntries:[item] })).toBe('item')
    expect(seaShipmentChargeBasis({ ...sea, seaEntries:[box, item] })).toBe('Box sizes and items')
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

  it('opens shipment-created invoices in the full confirmed editor and returns to the invoice', () => {
    const path = linkedInvoiceEditorPath('BGL1022INV', 'BGL1022INV')
    const url = new URL(path, 'https://dashboard.bigsamgl.test')

    expect(url.pathname).toBe('/shipments')
    expect(url.searchParams.get('edit')).toBe('BGL1022INV')
    expect(url.searchParams.get('source')).toBe('invoice')
    expect(url.searchParams.get('return')).toBe('/sales/invoices?invoice=BGL1022INV')
  })
})
