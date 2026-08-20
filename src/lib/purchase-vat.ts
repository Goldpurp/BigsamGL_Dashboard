export type PurchaseVatTreatment =
  | 'NoVat'
  | 'CustomVat'
  | 'EuGoods'
  | 'EuZeroRated'
  | 'Exempt'
  | 'ImportReverseCharge'
  | 'NotRegistered'
  | 'ReducedRate'
  | 'ReverseChargeServices'
  | 'StandardRate'
  | 'VatOnImports'
  | 'ZeroRated'

export type PurchaseVatOption = {
  value: PurchaseVatTreatment
  label: string
  fixedRate?: number
  allowsCustomRate?: boolean
  description: string
}

// This is the purchase VAT catalogue used by BiGSAM's accounting workflow.
// The order and short labels intentionally follow the familiar Capium list.
export const purchaseVatOptions: readonly PurchaseVatOption[] = [
  { value:'CustomVat', label:'Enter a VAT rate', allowsCustomRate:true, description:'Enter the VAT percentage shown on the supplier document.' },
  { value:'EuGoods', label:'EU goods · 20%', fixedRate:20, description:'Goods bought from the EU with 20% VAT.' },
  { value:'EuZeroRated', label:'EU purchase · 0%', fixedRate:0, description:'EU purchase with no VAT charged.' },
  { value:'Exempt', label:'VAT exempt', fixedRate:0, description:'This purchase is exempt from VAT.' },
  { value:'ImportReverseCharge', label:'Imported goods reverse charge · 20%', fixedRate:20, description:'Imported goods handled under the VAT reverse-charge rule.' },
  { value:'NoVat', label:'No VAT', fixedRate:0, description:'No VAT applies to this purchase.' },
  { value:'NotRegistered', label:'Supplier not VAT registered · 0%', fixedRate:0, description:'The supplier is not registered for VAT.' },
  { value:'ReducedRate', label:'Reduced VAT rate · 5%', fixedRate:5, description:'UK purchase charged at the reduced 5% VAT rate.' },
  { value:'ReverseChargeServices', label:'Services reverse charge · 20%', fixedRate:20, description:'Services handled under the VAT reverse-charge rule.' },
  { value:'StandardRate', label:'Standard VAT rate · 20%', fixedRate:20, description:'UK purchase charged at the standard 20% VAT rate.' },
  { value:'VatOnImports', label:'VAT on imported goods', allowsCustomRate:true, description:'Use the VAT rate shown on the customs document.' },
  { value:'ZeroRated', label:'Zero-rated · 0%', fixedRate:0, description:'UK purchase charged at 0% VAT.' },
]

export function getPurchaseVatOption(value: PurchaseVatTreatment | '') {
  return purchaseVatOptions.find((option) => option.value === value)
}

export function resolvedPurchaseVatRate(treatment: PurchaseVatTreatment | '', enteredRate: string) {
  const option = getPurchaseVatOption(treatment)
  if (!option) return 0
  if (option.fixedRate !== undefined) return option.fixedRate
  const rate = Number(enteredRate)
  return Number.isFinite(rate) ? Math.min(100, Math.max(0, rate)) : 0
}

export type InclusivePurchaseVatCalculation = {
  grossAmount: number
  netAmount: number
  vatAmount: number
  vatRate: number
}

export type PurchaseSubmissionAmounts = InclusivePurchaseVatCalculation & {
  /**
   * The purchasing API accepts a VAT-inclusive unit price and performs the same
   * extraction on the server. Sending the net value here would deduct VAT twice.
   */
  apiGrossUnitPrice: number
}

/**
 * Rounds a monetary value to the nearest penny using commercial half-away-from-zero
 * rounding. This mirrors the API and avoids JavaScript's binary floating-point edges.
 */
export function roundPurchaseMoney(value: number) {
  if (!Number.isFinite(value)) return 0
  const sign = value < 0 ? -1 : 1
  return sign * Math.floor(Math.abs(value) * 100 + 0.5 + Number.EPSILON) / 100
}

/**
 * Purchase entry amounts are gross (VAT-inclusive). Extract VAT once; never add it
 * again to the cash amount that left the company account.
 */
export function calculateInclusivePurchaseVat(
  grossInput: number,
  rateInput: number,
): InclusivePurchaseVatCalculation {
  const grossAmount = roundPurchaseMoney(Math.max(0, Number.isFinite(grossInput) ? grossInput : 0))
  const vatRate = Math.min(100, Math.max(0, Number.isFinite(rateInput) ? rateInput : 0))

  if (vatRate === 0) {
    return { grossAmount, netAmount:grossAmount, vatAmount:0, vatRate }
  }

  const netAmount = roundPurchaseMoney(grossAmount / (1 + vatRate / 100))
  const vatAmount = roundPurchaseMoney(grossAmount - netAmount)
  return { grossAmount, netAmount, vatAmount, vatRate }
}

export function calculatePurchaseSubmissionAmounts(
  grossInput: number,
  rateInput: number,
): PurchaseSubmissionAmounts {
  const calculation = calculateInclusivePurchaseVat(grossInput, rateInput)
  return { ...calculation, apiGrossUnitPrice:calculation.grossAmount }
}
