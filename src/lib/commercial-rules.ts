import type { ServicePriceItem } from '../types'

export interface CommercialLine {
  quantity: number
  chargeableQuantity?: number
  unitPrice: number
  discountAmount?: number
}

/**
 * Air quotations and shipments share one catalogue-owned price per kilogram.
 * Keeping the lookup here prevents each commercial screen from interpreting
 * the managed price list differently.
 */
export function isManagedAirBaseRate(item: ServicePriceItem) {
  return item.status === 'Active' && item.method === 'Air' && item.price > 0 &&
    (item.group?.trim().toLowerCase() === 'base rate' ||
      item.unit.trim().toLowerCase() === 'kg')
}

export function managedAirBaseRate(items: ServicePriceItem[]) {
  return [...items]
    .filter(isManagedAirBaseRate)
    .sort((first, second) =>
      (first.displayOrder ?? 0) - (second.displayOrder ?? 0) ||
      first.name.localeCompare(second.name))[0]
}

function commercialQuantity(line: CommercialLine) {
  return Math.max(0, line.chargeableQuantity ?? line.quantity)
}

export function quotationTotals(lines: CommercialLine[], discountAmount: number) {
  const grossSubtotal = lines.reduce((sum, line) =>
    sum + commercialQuantity(line) * Math.max(0, line.unitPrice), 0)
  const itemDiscount = lines.reduce((sum, line) => {
    const gross = commercialQuantity(line) * Math.max(0, line.unitPrice)
    return sum + Math.min(gross, Math.max(0, line.discountAmount ?? 0))
  }, 0)
  const subtotal = Math.max(0, grossSubtotal - itemDiscount)
  const discount = Math.max(0, discountAmount)
  return {
    grossSubtotal,
    itemDiscount,
    subtotal,
    discount,
    total:Math.max(0, subtotal - discount),
    discountValid:discount < subtotal,
  }
}

export function airPackageWeights(input: {
  quantity: number
  actualWeightKg: number
  lengthCm: number
  widthCm: number
  heightCm: number
  volumetricDivisor?: number
}) {
  const quantity = Math.max(0, Math.trunc(input.quantity))
  const actualPerItem = Math.max(0, Math.round(input.actualWeightKg))
  const divisor = input.volumetricDivisor && input.volumetricDivisor > 0
    ? input.volumetricDivisor
    : 5000
  const volumetricPerItem = input.lengthCm > 0 && input.widthCm > 0 && input.heightCm > 0
    ? Math.round((input.lengthCm * input.widthCm * input.heightCm) / divisor)
    : 0
  return {
    quantity,
    actualWeightKg:actualPerItem * quantity,
    volumetricWeightKg:volumetricPerItem * quantity,
    chargeableWeightKg:Math.max(actualPerItem, volumetricPerItem) * quantity,
  }
}

export function paymentPosition(invoiceTotal: number, amountPaid: number, creditApplied = 0) {
  const total = Math.max(0, invoiceTotal)
  const received = Math.max(0, amountPaid)
  const credit = Math.max(0, creditApplied)
  const balance = Math.max(0, total - received - credit)
  return {
    total,
    received,
    credit,
    balance,
    status:balance === 0 ? 'Paid' as const : received + credit > 0 ? 'Partial' as const : 'Unpaid' as const,
  }
}

function currencyAmount(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

export function invoicePaymentDraft(balanceDue: number, enteredAmount: string | number) {
  const balance = currencyAmount(Math.max(0, Number(balanceDue) || 0))
  const amount = typeof enteredAmount === 'string' && enteredAmount.trim() === ''
    ? 0
    : currencyAmount(Number(enteredAmount))

  if (!Number.isFinite(amount) || amount <= 0) {
    return {
      amount:0,
      balance,
      remaining:balance,
      valid:false,
      error:'Enter a payment amount greater than zero.',
    }
  }
  if (amount > balance) {
    return {
      amount,
      balance,
      remaining:balance,
      valid:false,
      error:'The payment cannot be greater than the outstanding balance.',
    }
  }

  return {
    amount,
    balance,
    remaining:currencyAmount(balance - amount),
    valid:true,
    error:'',
  }
}
