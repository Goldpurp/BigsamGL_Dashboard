import type { Currency, PaymentMethod } from '../types'
import type { PurchaseVatTreatment } from './purchase-vat'

export interface PurchaseTransactionFingerprintInput {
  purchaseKind: 'Goods' | 'Service' | 'Running cost'
  counterparty: string
  amount: number
  currency: Currency
  branch: string
  paymentMethod: PaymentMethod
  reference: string
  description: string
  vatRate: number
  vatTreatment: PurchaseVatTreatment
  freightMode: 'Air' | 'Sea' | 'Other'
}

function normalizeText(value: string) {
  return value.trim().toLocaleLowerCase('en').replace(/\s+/g, ' ')
}

function normalizeReference(value: string) {
  return normalizeText(value).replace(/[^a-z0-9]/g, '')
}

function normalizeDecimal(value: number, precision: number) {
  if (!Number.isFinite(value)) return String(value)
  return value.toFixed(precision)
}

/**
 * Identifies the business meaning of a purchase payment. The entry timestamp,
 * receipt file and operator are intentionally excluded so a second submission
 * of the same transaction is still detected after the form resets.
 */
export function purchaseTransactionFingerprint(input: PurchaseTransactionFingerprintInput) {
  return JSON.stringify({
    purchaseKind:input.purchaseKind,
    counterparty:normalizeText(input.counterparty),
    amount:normalizeDecimal(input.amount, 2),
    currency:input.currency,
    branch:normalizeText(input.branch),
    paymentMethod:input.paymentMethod,
    reference:normalizeReference(input.reference),
    description:normalizeText(input.description),
    vatRate:normalizeDecimal(input.vatRate, 4),
    vatTreatment:input.vatTreatment,
    freightMode:input.freightMode,
  })
}
