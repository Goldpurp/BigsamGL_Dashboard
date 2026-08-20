import { describe, expect, it } from 'vitest'
import { purchaseTransactionFingerprint, type PurchaseTransactionFingerprintInput } from '../lib/purchase-duplicate'

const purchase: PurchaseTransactionFingerprintInput = {
  purchaseKind:'Goods',
  counterparty:'Acme Supplies',
  amount:125.5,
  currency:'GBP',
  branch:'Manchester',
  paymentMethod:'Bank transfer',
  reference:'BANK-001',
  description:'Packaging materials',
  vatRate:20,
  vatTreatment:'StandardRate',
  freightMode:'Other',
}

describe('purchaseTransactionFingerprint', () => {
  it('matches the same transaction despite harmless casing and spacing differences', () => {
    const repeated = {
      ...purchase,
      counterparty:'  ACME   SUPPLIES ',
      reference:'bank 001',
      description:' packaging   MATERIALS ',
      branch:'MANCHESTER',
    }

    expect(purchaseTransactionFingerprint(repeated)).toBe(purchaseTransactionFingerprint(purchase))
  })

  it.each([
    ['amount', { amount:125.51 }],
    ['counterparty', { counterparty:'Another supplier' }],
    ['branch', { branch:'Lagos' }],
    ['reference', { reference:'BANK-002' }],
    ['description', { description:'Different materials' }],
    ['VAT rate', { vatRate:5 }],
    ['freight mode', { freightMode:'Air' as const }],
  ])('does not match when the %s changes', (_label, change) => {
    expect(purchaseTransactionFingerprint({ ...purchase, ...change })).not.toBe(purchaseTransactionFingerprint(purchase))
  })
})
