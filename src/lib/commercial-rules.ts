export interface CommercialLine {
  quantity: number
  unitPrice: number
}

export function quotationTotals(lines: CommercialLine[], discountAmount: number) {
  const subtotal = lines.reduce((sum, line) =>
    sum + Math.max(0, line.quantity) * Math.max(0, line.unitPrice), 0)
  const discount = Math.max(0, discountAmount)
  return {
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
