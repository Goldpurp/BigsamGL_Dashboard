import { describe, expect, it } from 'vitest'
import {
  calculateInclusivePurchaseVat,
  calculatePurchaseSubmissionAmounts,
  purchaseVatOptions,
  resolvedPurchaseVatRate,
} from '../lib/purchase-vat'

describe('purchase VAT catalogue', () => {
  it('keeps the plain-English VAT choices in their approved display order', () => {
    expect(purchaseVatOptions.map((option) => option.label)).toEqual([
      'Enter a VAT rate',
      'EU goods · 20%',
      'EU purchase · 0%',
      'VAT exempt',
      'Imported goods reverse charge · 20%',
      'No VAT',
      'Supplier not VAT registered · 0%',
      'Reduced VAT rate · 5%',
      'Services reverse charge · 20%',
      'Standard VAT rate · 20%',
      'VAT on imported goods',
      'Zero-rated · 0%',
    ])
  })

  it('uses protected fixed rates and accepts only valid custom rates', () => {
    expect(resolvedPurchaseVatRate('StandardRate', '7')).toBe(20)
    expect(resolvedPurchaseVatRate('ReducedRate', '20')).toBe(5)
    expect(resolvedPurchaseVatRate('CustomVat', '17.5')).toBe(17.5)
    expect(resolvedPurchaseVatRate('VatOnImports', '12.5')).toBe(12.5)
    expect(resolvedPurchaseVatRate('NoVat', '20')).toBe(0)
    expect(resolvedPurchaseVatRate('CustomVat', '125')).toBe(100)
  })
})

describe('inclusive purchase VAT calculations', () => {
  it.each([
    [100, 20, 83.33, 16.67],
    [120, 20, 100, 20],
    [99.99, 20, 83.33, 16.66],
    [105, 5, 100, 5],
    [100, 0, 100, 0],
  ])(
    'splits %p gross at %p%% into %p net and %p VAT',
    (gross, rate, expectedNet, expectedVat) => {
      const result = calculateInclusivePurchaseVat(gross, rate)
      expect(result).toMatchObject({
        grossAmount:gross,
        netAmount:expectedNet,
        vatAmount:expectedVat,
        vatRate:rate,
      })
      expect(result.netAmount + result.vatAmount).toBe(result.grossAmount)
    },
  )

  it('protects the UI from invalid and negative monetary inputs', () => {
    expect(calculateInclusivePurchaseVat(Number.NaN, 20).grossAmount).toBe(0)
    expect(calculateInclusivePurchaseVat(-25, 20).grossAmount).toBe(0)
    expect(calculateInclusivePurchaseVat(100, 200).vatRate).toBe(100)
  })

  it('sends the gross amount to the VAT-inclusive purchasing API contract', () => {
    const result = calculatePurchaseSubmissionAmounts(100, 20)

    expect(result).toMatchObject({
      grossAmount:100,
      netAmount:83.33,
      vatAmount:16.67,
      apiGrossUnitPrice:100,
    })
  })
})
