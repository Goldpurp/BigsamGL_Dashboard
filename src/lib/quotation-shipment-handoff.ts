import type {
  Quotation,
  QuotationLine,
  SeaCargoSize,
  ServicePriceItem,
} from '../types'
import { isManagedAirBaseRate } from './commercial-rules'

export interface QuotationAirPackagePrefill {
  id: string
  description: string
  quantity: string
  actualWeightKg: string
  lengthCm: string
  widthCm: string
  heightCm: string
  discountAmount: string
}

export interface QuotationSeaEntryPrefill {
  id: string
  size: SeaCargoSize
  quantity: string
  amount: string
  description: string
  cataloguePriceId?: string
  discountAmount: string
}

export interface QuotationExtraChargePrefill {
  id: string
  description: string
  quantity: string
  unitPrice: string
  discountAmount: string
}

export interface QuotationShipmentPrefill {
  airPackages: QuotationAirPackagePrefill[]
  seaEntries: QuotationSeaEntryPrefill[]
  extraCharges: QuotationExtraChargePrefill[]
  catalogueQuantities: Record<string, string>
  catalogueAppliedPrices: Record<string, string>
  catalogueDiscounts: Record<string, string>
  estimateLines: Array<{
    code: string
    description: string
    quantity: number
    unit: string
    unitPrice: number
    discountAmount: number
    amount: number
  }>
  subtotalAfterItemDiscounts: number
  billableQuantity: number
  billableUnit: string
  hasAppliedPrice: boolean
}

function normalize(value: string) {
  return value.trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
}

function money(value: number) {
  return Math.round(Math.max(0, value) * 100) / 100
}

function lineTotal(line: QuotationLine) {
  return money((line.chargeableQuantity ?? line.quantity) * line.unitPrice -
    (line.discountAmount ?? 0))
}

function matchingPrice(line: QuotationLine, prices: ServicePriceItem[]) {
  const description = normalize(line.description)
  if (!description) return undefined
  return prices.find((item) => {
    const name = normalize(item.name)
    const code = normalize(item.code)
    return description === name || description === code ||
      (name.length >= 4 && (description.includes(name) || name.includes(description)))
  })
}

function seaSizeFromText(value: string): SeaCargoSize {
  const normalized = normalize(value)
  if (/\b(extra small|x small|xs)\b/.test(normalized)) return 'Extra small'
  if (/\b(extra large|x large|xl)\b/.test(normalized)) return 'Extra large'
  if (/\bsmall\b/.test(normalized)) return 'Small'
  if (/\bmedium\b/.test(normalized)) return 'Medium'
  if (/\blarge\b/.test(normalized)) return 'Large'
  return 'Other'
}

function seaSize(line: QuotationLine, price?: ServicePriceItem): SeaCargoSize {
  const fromPrice = price ? seaSizeFromText(`${price.code} ${price.name}`) : 'Other'
  return fromPrice !== 'Other' ? fromPrice : seaSizeFromText(line.description)
}

function looksLikeAdditionalCharge(line: QuotationLine) {
  return /\b(handling|fee|charge|nafdac|battery|pickup|collection|customs?)\b/i
    .test(line.description)
}

export function quotationShipmentPrefill(
  quotation: Quotation | null | undefined,
  routePrices: ServicePriceItem[],
): QuotationShipmentPrefill {
  if (!quotation) {
    return {
      airPackages:[], seaEntries:[], extraCharges:[], catalogueQuantities:{},
      catalogueAppliedPrices:{}, catalogueDiscounts:{}, estimateLines:[],
      subtotalAfterItemDiscounts:0, billableQuantity:0, billableUnit:'items',
      hasAppliedPrice:false,
    }
  }

  const catalogueQuantities: Record<string,string> = {}
  const catalogueAppliedPrices: Record<string,string> = {}
  const catalogueDiscounts: Record<string,string> = {}
  const extraCharges: QuotationExtraChargePrefill[] = []
  const airPackages: QuotationAirPackagePrefill[] = []
  const seaEntries: QuotationSeaEntryPrefill[] = []
  let hasAppliedPrice = false

  quotation.lines.forEach((line, index) => {
    const price = matchingPrice(line, routePrices)
    const discount = money(line.discountAmount ?? 0)
    if (quotation.mode === 'Sea') {
      if (line.entryKind === 'Charge') {
        extraCharges.push({
          id:`${line.id || quotation.id}-charge-${index + 1}`,
          description:line.description,
          quantity:String(line.quantity),
          unitPrice:String(line.unitPrice),
          discountAmount:String(discount),
        })
        return
      }
      const size = line.seaSize ?? seaSize(line, price)
      seaEntries.push({
        id:`${line.id || quotation.id}-${index + 1}`,
        size,
        quantity:String(line.quantity),
        amount:String(line.unitPrice),
        description:line.description,
        cataloguePriceId:price?.id,
        discountAmount:String(discount),
      })
      return
    }

    if (line.entryKind === 'AirPackage' ||
        (!line.entryKind && (Boolean(price && isManagedAirBaseRate(price)) ||
          (!price && !looksLikeAdditionalCharge(line))))) {
      airPackages.push({
        id:`${line.id || quotation.id}-package-${index + 1}`,
        description:line.entryKind === 'AirPackage' || !price ? line.description || 'Box' : 'Box',
        quantity:line.entryKind === 'AirPackage' || !price ? String(line.quantity) : '1',
        actualWeightKg:line.actualWeightKg == null
          ? price && isManagedAirBaseRate(price) ? String(line.quantity) : ''
          : String(line.actualWeightKg),
        lengthCm:line.lengthCm == null ? '' : String(line.lengthCm),
        widthCm:line.widthCm == null ? '' : String(line.widthCm),
        heightCm:line.heightCm == null ? '' : String(line.heightCm),
        discountAmount:String(discount),
      })
      const basePrice = price && isManagedAirBaseRate(price)
        ? price : routePrices.find(isManagedAirBaseRate)
      if (basePrice && line.unitPrice !== basePrice.price) {
        catalogueAppliedPrices[basePrice.id] = String(line.unitPrice)
        hasAppliedPrice = true
      }
      return
    }

    if (price) {
      catalogueQuantities[price.id] = String(line.quantity)
      catalogueDiscounts[price.id] = String(discount)
      if (line.unitPrice !== price.price) {
        catalogueAppliedPrices[price.id] = String(line.unitPrice)
        hasAppliedPrice = true
      }
      return
    }

    extraCharges.push({
      id:`${line.id || quotation.id}-charge-${index + 1}`,
      description:line.description,
      quantity:String(line.quantity),
      unitPrice:String(line.unitPrice),
      discountAmount:String(discount),
    })
  })

  const estimateLines = quotation.lines.map((line, index) => {
    const price = matchingPrice(line, routePrices)
    return {
      code:price?.code ?? `QUOTE-${index + 1}`,
      description:line.description,
      quantity:line.chargeableQuantity ?? line.chargeableWeightKg ?? line.quantity,
      unit:line.entryKind === 'AirPackage' ? 'kg'
        : price?.unit ?? (quotation.mode === 'Air' ? 'charge' : 'item'),
      unitPrice:line.unitPrice,
      discountAmount:money(line.discountAmount ?? 0),
      amount:lineTotal(line),
    }
  })
  const billableUnit = quotation.mode === 'Air' &&
    quotation.lines.some((line) => line.entryKind === 'AirPackage' ||
      Boolean(matchingPrice(line, routePrices) &&
        isManagedAirBaseRate(matchingPrice(line, routePrices)!)))
    ? 'kg' : 'items'
  const billableLines = quotation.lines.filter((line) =>
    line.entryKind === 'AirPackage' || line.entryKind === 'SeaEntry' ||
    (!line.entryKind && (quotation.mode === 'Sea' ||
      Boolean(matchingPrice(line, routePrices) &&
        isManagedAirBaseRate(matchingPrice(line, routePrices)!)))))

  return {
    airPackages,
    seaEntries,
    extraCharges,
    catalogueQuantities,
    catalogueAppliedPrices,
    catalogueDiscounts,
    estimateLines,
    subtotalAfterItemDiscounts:money(estimateLines.reduce((sum,line) => sum + line.amount, 0)),
    billableQuantity:money(billableLines.reduce((sum,line) =>
      sum + (line.chargeableQuantity ?? line.chargeableWeightKg ?? line.quantity), 0)),
    billableUnit,
    hasAppliedPrice,
  }
}
