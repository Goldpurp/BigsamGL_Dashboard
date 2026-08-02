import { useQuery } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, type ReactNode } from 'react'
import { ApiProblem, apiClient } from '../lib/api-client'
import { branchCurrencies, branchIdFromText, branchName, type OperatingBranchId } from '../lib/branch-scope'
import type {
  AppNotification,
  AuditEvent,
  CargoAllocation,
  CargoIssue,
  ClientHistoryItem,
  Currency,
  Customer,
  CustomerShipment,
  FinancialTransaction,
  Invoice,
  LegacyImportBatch,
  Manifest,
  ManifestLineItem,
  PaymentMethod,
  PickupBooking,
  Quotation,
  Receipt,
  ServicePriceItem,
  Shipment,
  StaffMember,
} from '../types'
import { useApp } from './AppContext'
import { useAuth } from './AuthContext'
import type { ServiceRouteOption } from '../data/service-routes'
import {
  OperationsContext,
  type CargoIssueUpdateInput,
  type CorrectReceiptInput,
  type CreateCustomerInput,
  type ClientDuplicateCandidate,
  type ClientDuplicateReview,
  type CustomerCreateResult,
  type CustomerShipmentCreateResult,
  type CustomerShipmentUpdateInput,
  type InvoiceUpdateInput,
  type MoneyRecordResult,
  type OperationsValue,
  type PublishUpdateInput,
  type RecordInflowInput,
  type RecordPaymentInput,
  type RecordPurchaseInput,
  type ShipmentCustomerInput,
  type StaffCreateInput,
  type StaffResult,
} from './OperationsContext'

type JsonRecord = Record<string, unknown>

interface Paged<T> {
  items: T[]
  page?: number
  pageSize?: number
  hasNext?: boolean
  hasNextPage?: boolean
  total?: number
  totalPages?: number
}

interface BranchApi {
  id: string
  code: string
  name: string
  countryCode: string
  timeZone: string
  address: string
}

interface ClientApi {
  id: string
  name: string
  phone: string
  email?: string | null
  addedAt: string
  hubId: string
  hub?: string
  clientNumber: string
  patronageCount?: number
  referralCount?: number
  loyaltyPoints?: number
  lastShipmentAt?: string | null
}

interface CustomerShipmentApi {
  id: string
  shipmentNumber: string
  invoiceNumber?: string | null
  invoiceId?: string | null
  hasInvoice: boolean
  rowVersion: number
  serviceCode?: string | null
  branchId: string
  branch: string
  currency: Currency
  clientId: string
  clientNumber: string
  clientName: string
  clientPhone: string
  clientEmail?: string | null
  receiverName: string
  method: 'Air' | 'Sea'
  originCountryCode: string
  originCity: string
  destinationCountryCode: string
  destinationCityOrState: string
  deliveryAddress?: string | null
  onwardCarrierName?: string | null
  onwardTrackingReference?: string | null
  handoverMethod: 'Pickup' | 'Delivery'
  goodsType: 'Fragile' | 'NonFragile' | 'Mixed'
  description: string
  contents?: string | null
  pieceCount: number
  pricingMethod: 'Weight' | 'BoxSizesAndItems'
  actualWeightKg?: number | null
  chargeableWeightKg?: number | null
  movementState: 'New' | 'ReadyForManifest' | 'AssignedToManifest' | 'OnTheWay' | 'Delivered' | 'Cancelled'
  paymentState: 'Paid' | 'Partial' | 'Unpaid'
  subtotal: number
  tax: number
  discount: number
  total: number
  paid: number
  creditApplied: number
  balance: number
  paymentMethod?: ApiPaymentMethod | null
  referredByClientId?: string | null
  createdAt: string
  lastModifiedAt?: string | null
  invoiceDueDate?: string | null
  appliedPriceReason?: string | null
  pricing: Array<{
    id: string
    cataloguePriceId?: string | null
    type: string
    code: string
    description: string
    unit: string
    quantity: number
    unitPrice: number
    lineAmount: number
    actualWeightKg?: number | null
    lengthCm?: number | null
    widthCm?: number | null
    heightCm?: number | null
    volumetricWeightKg?: number | null
    chargeableWeightKg?: number | null
    itemQuantity?: number
    size?: string | null
  }>
  invoiceLines: Array<{
    id: string
    description: string
    quantity: number
    unit: string
    unitPrice: number
    taxRate: number
    lineTotal: number
  }>
}

interface ManifestLineApi {
  id: string
  rowVersion: number
  customerShipmentId: string
  invoiceNumber: string
  clientId: string
  clientNumber: string
  clientName: string
  customerPhone?: string
  customerEmail?: string | null
  senderName: string
  receiverName: string
  receiverPhone?: string | null
  receiverEmail?: string | null
  description: string
  contents?: string | null
  pieces: number
  actualWeightKg: number
  chargeableWeightKg?: number | null
  handoverMethod: 'Pickup' | 'Delivery'
  destinationCity: string
  deliveryAddress?: string | null
  addedAt: string
  lastModifiedAt?: string | null
  amount?: number
  deliveryCategory?: 'HubCollection' | 'HubDelivery' | 'OnwardDelivery'
  outstanding?: number
  currency?: Currency
  paymentMethod?: ApiPaymentMethod
  chargeBasis?: 'AirWeightAndDimensions' | 'SeaBoxesAndItems'
}

interface ManifestApi {
  id: string
  manifestNumber: string
  rowVersion: number
  branchId: string
  branch: string
  serviceRouteId?: string | null
  manifestDate: string
  clearedDate?: string | null
  method: 'Air' | 'Sea'
  originCountryCode: string
  originCity: string
  destinationCountryCode: string
  destinationCity: string
  carrierName?: string | null
  carrierReference?: string | null
  trackingProvider?: string | null
  containerOrFlightNumber?: string | null
  containerNumber?: string | null
  airWaybillNumber?: string | null
  billOfLadingNumber?: string | null
  flightNumber?: string | null
  vesselName?: string | null
  voyageNumber?: string | null
  notes?: string | null
  lineCount: number
  createdAt: string
  lastModifiedAt?: string | null
  lines?: ManifestLineApi[] | null
  totalAmount?: number
  totalOutstanding?: number
  totalItemsOrBoxes?: number
}

interface ServiceRouteApi {
  id: string
  rowVersion: number
  serviceCode: string
  originHubId: string
  originHubCode: string
  originHubName: string
  originCity: string
  originCountryCode: string
  destinationCountryCode: string
  destinationCity: string
  destinationRegion?: string | null
  method: 'Air' | 'Sea'
  displayName: string
  estimatedTimeline: string
  isActive: boolean
  manifestCorridorCode?: string
  manifestCorridorName?: string
  manifestDestinationCountryCode?: string
  manifestDestinationCountryName?: string
  manifestDestinationUsesFinalCountry?: boolean
  originCountryName?: string
  hubCurrency?: Currency
  destinationCountryName?: string
  destinationCountryCodes?: string[]
  routeName?: string
  destinationLocation?: string | null
}

interface InvoiceApi {
  id: string
  invoiceNumber: string
  customerId: string
  customerName: string
  type: 'Sales' | 'CreditNote'
  originalInvoiceId?: string | null
  issuerBranchCode: string
  issueDate: string
  dueDate: string
  status: 'Draft' | 'Issued' | 'PartiallyPaid' | 'Paid' | 'Overdue' | 'Void'
  paymentStatus: 'Unpaid' | 'PartiallyPaid' | 'Paid' | 'Overdue' | 'NotApplicable'
  preferredPaymentMethod?: ApiPaymentMethod | null
  currency: Currency
  subtotal: number
  taxAmount: number
  discountAmount: number
  totalAmount: number
  amountPaid: number
  appliedCreditAmount: number
  balanceDue: number
  notes?: string | null
  lastModifiedAt?: string | null
  shipment?: {
    customerPhone: string
    description: string
    contents?: string | null
    quantity: number
    actualWeightKg?: number | null
    averageWeightKg?: number | null
    costWeightKg?: number | null
    destinationCity: string
    destinationCountryCode?: string | null
    deliveryAddress?: string | null
  } | null
  lines?: Array<{ id: string; description: string; quantity: number; unit: string; unitPrice: number; taxRate: number; lineTotal: number }>
}

type ApiPaymentMethod = 'Cash' | 'Card' | 'BankTransfer' | 'Wallet' | 'Other'

interface TransactionApi {
  id: string
  transactionNumber: string
  direction: 'Credit' | 'Debit'
  type: string
  status: 'Posted' | 'Reversed'
  sourceType: string
  sourceId: string
  counterpartyName: string
  amount: number
  currency: Currency
  method: ApiPaymentMethod
  settlementAccountCode: string
  externalReference: string
  occurredAt: string
  branchCode: string
  freightClassification: 'Air' | 'Sea' | 'Other'
}

interface ReceiptApi {
  id: string
  documentNumber: string
  type: 'Receipt' | 'PaymentVoucher'
  status: 'Issued' | 'Voided'
  financialTransactionId: string
  transactionNumber: string
  invoiceId?: string | null
  counterpartyName: string
  customerNumber?: string | null
  description?: string | null
  amount: number
  currency: Currency
  method: ApiPaymentMethod
  paymentReference: string
  issuedAt: string
  invoiceNumber?: string | null
  invoiceTotal?: number | null
  invoiceBalanceAfter?: number | null
  currentInvoiceBalance?: number | null
  revisionNumber: number
  replacesDocumentId?: string | null
  revisionReason?: string | null
}

interface ShippingPriceApi {
  id: string
  rowVersion: number
  branchId: string
  branch: string
  currency: Currency
  serviceCode: string
  code: string
  category: string
  group: string
  name: string
  description: string
  serviceArea: string
  destinationCountryCodes: string
  destinationZone: string
  method: 'Air' | 'Sea' | 'Road' | 'Other'
  unit: string
  priceKind: 'Fixed' | 'From' | 'Range' | 'CustomQuote'
  lowerPrice?: number | null
  upperPrice?: number | null
  handlingFee?: number | null
  documentationFee?: number | null
  minimumCharge?: number | null
  minimumQuantity?: number | null
  maximumQuantity?: number | null
  dispatchSchedule?: string | null
  estimatedDelivery?: string | null
  source: 'PublishedWebsite' | 'Staff'
  state: 'Active' | 'Inactive'
  isPublic: boolean
  displayOrder: number
  createdAt: string
  lastModifiedAt?: string | null
  serviceRouteId?: string | null
}

interface PickupApi {
  id: string
  pickupNumber: string
  rowVersion: number
  branchId: string
  branch: string
  currency: Currency
  clientId?: string | null
  name: string
  phone: string
  email?: string | null
  address: string
  city: string
  scheduledAt: string
  timeZone: string
  goodsType: 'Fragile' | 'NonFragile'
  contents?: string | null
  handlingNote?: string | null
  expectedPieceCount?: number | null
  actualWeightKg?: number | null
  chargeableWeightKg?: number | null
  boxSizes: Array<{ code: string; quantity: number }>
  price: number
  paymentState: 'Unpaid' | 'PartPaid' | 'Paid'
  amountPaid: number
  paymentMethod?: ApiPaymentMethod | null
  paymentReference?: string | null
  state: 'Booked' | 'DriverAssigned' | 'Collected' | 'Cancelled'
  assignedTeam?: string | null
  createdAt: string
  lastModifiedAt?: string | null
}

interface StaffApi {
  userId: string
  fullName: string
  email: string
  role: string
  accountStatus: 'Active' | 'Suspended' | 'Disabled' | 'PendingVerification'
  employeeNumber: string
  jobTitle: string
  department: string
  branchCode: string
  hireDate: string
  staffStatus: string
  statusReason?: string | null
  archivedAt?: string | null
}

interface NotificationApi {
  id: string
  title: string
  message: string
  category: string
  actionPath?: string | null
  isUrgent: boolean
  readAt?: string | null
  createdAt: string
}

interface AuditApi {
  id: string
  actorId: string
  actorName?: string | null
  action: string
  entityType: string
  entityId: string
  createdAt: string
  metadata?: string | null
}

interface CargoIssueApi {
  id: string
  issueNumber: string
  rowVersion: number
  type: string
  severity: string
  state: string
  customerShipmentId?: string | null
  invoiceNumber?: string | null
  manifestId?: string | null
  expectedDetails: string
  foundDetails: string
  lastSeenPlace?: string | null
  lastSeenAt?: string | null
  internalNote: string
  customerVisible: boolean
  resolvedAt?: string | null
  resolution?: string | null
  createdAt: string
  lastModifiedAt?: string | null
}

interface LegacyImportBatchApi {
  id: string
  fileName: string
  status: 'Previewed' | 'Committing' | 'Completed' | 'CompletedWithErrors' | 'Failed'
  totalRows: number
  validRows: number
  duplicateRows: number
  errorRows: number
  importedRows: number
  createdAt: string
  committedAt?: string | null
  importedBy: string
  createdClients: number
  createdInvoices: number
  createdCargo: number
  skipped: number
}

interface OperationsSnapshot {
  customerShipments: CustomerShipment[]
  customers: Customer[]
  manifests: Manifest[]
  invoices: Invoice[]
  quotations: Quotation[]
  transactions: FinancialTransaction[]
  receipts: Receipt[]
  servicePriceItems: ServicePriceItem[]
  serviceRoutes: ServiceRouteOption[]
  pickupBookings: PickupBooking[]
  staffMembers: StaffMember[]
  notifications: AppNotification[]
  auditEvents: AuditEvent[]
  cargoIssues: CargoIssue[]
  shipments: Shipment[]
  legacyImportBatches: LegacyImportBatch[]
}

const emptySnapshot: OperationsSnapshot = {
  customerShipments: [],
  customers: [],
  manifests: [],
  invoices: [],
  quotations: [],
  transactions: [],
  receipts: [],
  servicePriceItems: [],
  serviceRoutes: [],
  pickupBookings: [],
  staffMembers: [],
  notifications: [],
  auditEvents: [],
  cargoIssues: [],
  shipments: [],
  legacyImportBatches: [],
}

function pageItems<T>(value: Paged<T> | T[]): T[] {
  return Array.isArray(value) ? value : value.items
}

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || 'BG'
}

function dateLabel(value?: string | null, includeTime = false) {
  if (!value) return 'Not recorded'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('en-GB', includeTime
    ? { day:'2-digit', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit' }
    : { day:'2-digit', month:'short', year:'numeric' }).format(date).replace(',', ' ·')
}

function dateInput(value?: string | null) {
  if (!value) return ''
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value.slice(0, 10) : date.toISOString().slice(0, 10)
}

function paymentMethod(value?: ApiPaymentMethod | null): PaymentMethod {
  return value === 'Cash' ? 'Cash' : value === 'Card' ? 'Card' : 'Bank transfer'
}

function apiPaymentMethod(value: PaymentMethod): ApiPaymentMethod {
  return value === 'Cash' ? 'Cash' : value === 'Card' ? 'Card' : 'BankTransfer'
}

function branchFromCode(value?: string | null) {
  const normalized = value?.trim().toUpperCase()
  if (normalized === 'UK-MAN') return 'Manchester'
  if (normalized === 'NG-LOS') return 'Lagos'
  if (normalized === 'CN-GZ') return 'Guangzhou'
  const id = branchIdFromText(value)
  return id ? branchName(id) : (value || 'All branches')
}

function branchCode(value?: string | null) {
  const id = branchIdFromText(value)
  return id === 'lagos' ? 'NG-LOS' : id === 'guangzhou' ? 'CN-GZ' : 'UK-MAN'
}

function branchCurrency(value?: string | null): Currency {
  const id = branchIdFromText(value) ?? 'manchester'
  return branchCurrencies[id]
}

function shipmentStatus(value: CustomerShipmentApi['movementState']): CustomerShipment['status'] {
  if (value === 'ReadyForManifest') return 'Ready to send'
  if (value === 'AssignedToManifest') return 'At hub'
  if (value === 'OnTheWay') return 'On the way'
  if (value === 'Delivered') return 'Delivered'
  if (value === 'Cancelled') return 'Cancelled'
  return 'New'
}

function defaultDestinationCity(countryCode: string) {
  const code = countryCode.trim().toUpperCase()
  if (code === 'NG') return 'Lagos'
  if (code === 'GB') return 'Manchester'
  if (code === 'CN') return 'Guangzhou'
  return countryName(code)
}

function formatShipmentDestination(city: string | null | undefined, countryCode: string,
  originCity?: string) {
  const code = countryCode.trim().toUpperCase()
  const country = code ? countryName(code) : ''
  const supplied = city?.trim() ?? ''
  const repeatsOrigin = Boolean(originCity && supplied &&
    supplied.localeCompare(originCity, undefined, { sensitivity:'accent' }) === 0)
  const destinationCity = !supplied || repeatsOrigin
    ? defaultDestinationCity(code)
    : supplied
  if (!country || destinationCity.toLowerCase().includes(country.toLowerCase()))
    return destinationCity
  return `${destinationCity}, ${country}`
}

function mapCustomerShipment(value: CustomerShipmentApi): CustomerShipment {
  const pricingMethod = value.pricingMethod === 'BoxSizesAndItems'
    ? 'Box sizes and items'
    : 'Weight'
  const mappedAirPackages = value.pricing.filter((item) => item.type === 'AirPackage').map((item) => ({
    id:item.id,
    description:item.description,
    actualWeightKg:item.actualWeightKg ?? 0,
    lengthCm:item.lengthCm ?? 0,
    widthCm:item.widthCm ?? 0,
    heightCm:item.heightCm ?? 0,
    volumetricWeightKg:item.volumetricWeightKg ?? 0,
    chargeableWeightKg:item.chargeableWeightKg ?? item.quantity,
    quantity:item.itemQuantity ?? 1,
  }))
  if (value.method === 'Air' && mappedAirPackages.length === 0 && value.pieceCount > 0) {
    mappedAirPackages.push({
      id:`${value.id}-legacy-air-package`,
      description:value.description || 'Box',
      actualWeightKg:value.actualWeightKg ?? 0,
      lengthCm:0,
      widthCm:0,
      heightCm:0,
      volumetricWeightKg:0,
      chargeableWeightKg:value.chargeableWeightKg ?? value.actualWeightKg ?? 0,
      quantity:value.pieceCount,
    })
  }
  const mappedSeaEntries = value.method === 'Sea'
    ? value.pricing.filter((item) =>
      item.type === 'CatalogueBox' || item.type === 'CatalogueItem').map((item) => ({
      id:item.id,
      size:(item.size ?? 'Other') as NonNullable<CustomerShipment['seaEntries']>[number]['size'],
      quantity:item.itemQuantity ?? item.quantity,
      amount:item.unitPrice,
      description:item.description || undefined,
      cataloguePriceId:item.cataloguePriceId ?? undefined,
    }))
    : []
  const mappedExtraCharges = value.pricing.filter((item) =>
    item.type === 'ServiceFee' &&
    !['HANDLING', 'DOCUMENTATION'].includes(item.code.toUpperCase())).map((item) => ({
      id:item.id,
      description:item.description,
      quantity:item.itemQuantity || Math.max(1, Math.trunc(item.quantity)),
      unitPrice:item.unitPrice,
    }))
  const appliedBasePrice = value.method === 'Air'
    ? value.pricing.find((item) =>
      (item.type === 'AirPackage' || item.type === 'Weight') && item.unitPrice > 0)?.unitPrice
    : undefined
  return {
    id:value.invoiceNumber ?? value.shipmentNumber,
    invoiceId:value.invoiceId ?? undefined,
    invoiceNumber:value.invoiceNumber ?? undefined,
    hasInvoice:value.hasInvoice,
    rowVersion:value.rowVersion,
    serviceCode:value.serviceCode ?? undefined,
    clientId:value.clientId,
    clientNumber:value.clientNumber,
    customer:value.clientName,
    initials:initials(value.clientName),
    route:`${countryName(value.originCountryCode)} → ${countryName(value.destinationCountryCode)}`,
    service:value.method === 'Air' ? 'Air freight' : 'Sea freight',
    pieces:value.pieceCount,
    weight:value.chargeableWeightKg ? `${value.chargeableWeightKg.toLocaleString()} kg` : `${value.pieceCount} pieces`,
    amount:value.total,
    discountAmount:value.discount || undefined,
    amountPaid:value.paid,
    creditApplied:value.creditApplied || undefined,
    paymentStatus:value.paymentState,
    currency:value.currency,
    status:shipmentStatus(value.movementState),
    departure:'Awaiting manifest',
    branch:branchName((branchIdFromText(value.branch) ?? 'manchester') as OperatingBranchId),
    createdAt:dateLabel(value.createdAt, true),
    lastUpdate:dateLabel(value.lastModifiedAt ?? value.createdAt, true),
    description:value.description,
    contents:value.contents ?? undefined,
    goodsType:value.goodsType === 'Fragile'
      ? 'Fragile'
      : value.goodsType === 'Mixed' ? 'Mixed' : 'Non-fragile',
    customerPhone:value.clientPhone,
    customerEmail:value.clientEmail ?? undefined,
    receiver:{ name:value.receiverName },
    pricingMethod,
    actualWeightKg:value.actualWeightKg ?? undefined,
    chargeableWeightKg:value.chargeableWeightKg ?? undefined,
    airPackages:mappedAirPackages,
    seaEntries:mappedSeaEntries,
    extraCharges:mappedExtraCharges,
    boxes:mappedSeaEntries.filter((item) => item.size !== 'Other').map((item) => ({
      size:item.size,
      quantity:item.quantity,
    })),
    appliedBasePrice,
    appliedPriceReason:value.appliedPriceReason ?? undefined,
    invoiceDueDate:value.invoiceDueDate ?? undefined,
    handoverMethod:value.handoverMethod,
    paymentMethod:value.paymentMethod ? paymentMethod(value.paymentMethod) : undefined,
    city:formatShipmentDestination(value.destinationCityOrState,
      value.destinationCountryCode, value.originCity),
    deliveryAddress:value.deliveryAddress ?? undefined,
    onwardCarrierName:value.onwardCarrierName ?? undefined,
    onwardTrackingReference:value.onwardTrackingReference ?? undefined,
    originHub:`${value.originCity} Hub · ${countryName(value.originCountryCode)}`,
    destinationCountry:value.destinationCountryCode,
  }
}

function mapManifestLine(value: ManifestLineApi): ManifestLineItem {
  return {
    id:value.id,
    rowVersion:value.rowVersion,
    markerCode:value.clientNumber,
    trackingNumber:value.customerShipmentId,
    clientName:value.clientName,
    clientPhone:value.customerPhone,
    clientEmail:value.customerEmail ?? undefined,
    senderName:value.senderName,
    receiverName:value.receiverName,
    receiverPhone:value.receiverPhone ?? undefined,
    receiverEmail:value.receiverEmail ?? undefined,
    handoverMethod:value.handoverMethod,
    description:value.description,
    contents:value.contents ?? undefined,
    pieceCount:value.pieces,
    verifiedWeightKg:value.actualWeightKg,
    chargeableWeightKg:value.chargeableWeightKg ?? undefined,
    volumeCbm:0,
    shipmentNumber:value.invoiceNumber,
    invoiceNumber:value.invoiceNumber,
    amount:value.amount,
    outstanding:value.outstanding,
    currency:value.currency,
    paymentType:value.paymentMethod ? paymentMethod(value.paymentMethod) : undefined,
    chargeBasis:value.chargeBasis === 'AirWeightAndDimensions' ? 'Air kilograms'
      : value.chargeBasis === 'SeaBoxesAndItems' ? 'Sea boxes & items' : undefined,
    deliveryAddress:value.deliveryAddress ?? undefined,
    deliveryCity:value.destinationCity,
    deliveryCategory:value.deliveryCategory,
  }
}

function mapManifest(value: ManifestApi): Manifest {
  return {
    id:value.id,
    rowVersion:value.rowVersion,
    serviceRouteId:value.serviceRouteId ?? undefined,
    batchId:value.id,
    batchCode:value.manifestNumber,
    manifestNumber:value.manifestNumber,
    shipmentName:value.manifestNumber,
    shipmentBookingId:'',
    manifestDate:dateInput(value.manifestDate),
    clearedDate:value.clearedDate ? dateInput(value.clearedDate) : undefined,
    mode:value.method,
    containerName:value.carrierName ?? undefined,
    containerNumber:value.method === 'Sea'
      ? value.containerNumber ?? value.containerOrFlightNumber ?? undefined
      : undefined,
    airwayBillNumber:value.method === 'Air'
      ? value.airWaybillNumber ?? value.containerOrFlightNumber ??
        value.flightNumber ?? value.carrierReference ?? ''
      : value.billOfLadingNumber ?? '',
    vesselName:value.method === 'Sea' ? value.vesselName ?? value.carrierName ?? '' : '',
    voyageNumber:value.method === 'Sea'
      ? value.voyageNumber ?? value.carrierReference ?? ''
      : value.flightNumber ?? value.carrierReference ?? '',
    portOfLoading:branchName((branchIdFromText(value.branch) ?? 'manchester') as OperatingBranchId),
    portOfDischarge:`${value.destinationCity}, ${value.destinationCountryCode}`,
    scheduledReleaseDate:'',
    createdAt:dateLabel(value.createdAt, true),
    createdBy:'Recorded by API',
    updatedAt:value.lastModifiedAt ? dateLabel(value.lastModifiedAt, true) : undefined,
    lineItems:(value.lines ?? []).map(mapManifestLine),
    totalAmount:value.totalAmount,
    totalOutstanding:value.totalOutstanding,
    totalItemsOrBoxes:value.totalItemsOrBoxes,
  }
}

function countryName(code: string) {
  const value = code.toUpperCase()
  if (value === 'NG') return 'Nigeria'
  if (value === 'GB') return 'United Kingdom'
  if (value === 'CN') return 'China'
  if (value === 'US') return 'United States'
  if (value === 'CA') return 'Canada'
  return code
}

function mapServiceRoute(value: ServiceRouteApi): ServiceRouteOption {
  const origin = branchFromCode(value.originHubCode)
  const currency = value.hubCurrency ?? branchCurrency(origin)
  const serviceCode = value.serviceCode.toUpperCase()
  const destinationCountry = serviceCode.includes('USCA')
    ? 'USA / Canada'
    : serviceCode.includes('-EU-')
      ? 'Ireland / Europe'
      : value.destinationRegion?.trim() ||
    value.destinationCountryName ||
    countryName(value.destinationCountryCode)
  return {
    id:value.id,
    serviceCode:value.serviceCode,
    origin:(branchIdFromText(origin) ?? 'manchester') as Exclude<OperatingBranchId, 'all'>,
    mode:value.method,
    label:`${value.originCountryName || countryName(value.originCountryCode)} → ${destinationCountry}`,
    destinationCountry,
    destinationCountries:(value.destinationCountryCodes?.length
      ? value.destinationCountryCodes
      : [value.destinationCountryCode]).map((code) => code.toUpperCase()),
    destinationCity:value.destinationLocation || value.destinationCity ||
      countryName(value.destinationCountryCode),
    pricingMethod:value.method === 'Air' ? 'Weight' : 'Box sizes and items',
    currency,
    rateSummary:'Use the current API-managed price catalogue',
    timing:value.estimatedTimeline,
    departure:'Managed by the operations team',
    note:value.destinationLocation
      ? `Location price: ${value.destinationLocation}`
      : 'Choose the delivery location after selecting the country route.',
    manifestCorridorCode:value.manifestCorridorCode,
    manifestCorridorName:value.manifestCorridorName,
    manifestDestinationCountry:value.manifestDestinationCountryCode ||
      value.destinationCountryCode,
    manifestDestinationUsesFinalCountry:
      value.manifestDestinationUsesFinalCountry ?? false,
  }
}

function mapInvoice(value: InvoiceApi): Invoice {
  const type = value.type === 'CreditNote' ? 'Credit note' : 'Sales invoice'
  const paymentStatus: Invoice['paymentStatus'] = type === 'Credit note'
    ? value.balanceDue <= 0 ? 'Credit used' : value.balanceDue < value.totalAmount ? 'Credit part used' : 'Credit available'
    : value.paymentStatus === 'PartiallyPaid' ? 'Part paid'
      : value.paymentStatus === 'Paid' ? 'Paid'
        : value.paymentStatus === 'Overdue' ? 'Overdue' : 'Unpaid'
  return {
    id:value.invoiceNumber,
    customerId:value.customerId,
    customer:value.customerName,
    invoiceType:type,
    issued:dateLabel(value.issueDate, true),
    due:dateLabel(value.dueDate),
    dueDate:dateInput(value.dueDate),
    amount:value.totalAmount,
    discountAmount:value.discountAmount || undefined,
    balance:value.balanceDue,
    creditApplied:value.appliedCreditAmount || undefined,
    currency:value.currency,
    status:value.status === 'PartiallyPaid' ? 'Partially paid' : value.status,
    paymentStatus,
    paymentMethod:paymentMethod(value.preferredPaymentMethod),
    customerPhone:value.shipment?.customerPhone || undefined,
    shipmentDescription:value.shipment?.description || undefined,
    shipmentContents:value.shipment?.contents ?? undefined,
    shipmentQuantity:value.shipment?.quantity,
    actualWeightKg:value.shipment?.actualWeightKg ?? undefined,
    averageWeightKg:value.shipment?.averageWeightKg ?? undefined,
    costWeightKg:value.shipment?.costWeightKg ?? undefined,
    destinationCity:value.shipment?.destinationCity
      ? formatShipmentDestination(value.shipment.destinationCity,
        value.shipment.destinationCountryCode ?? '')
      : undefined,
    deliveryAddress:value.shipment?.deliveryAddress ?? undefined,
    branch:branchFromCode(value.issuerBranchCode),
    issuerBranch:branchFromCode(value.issuerBranchCode),
    updatedAt:dateLabel(value.lastModifiedAt ?? value.issueDate, true),
    notes:value.notes ?? undefined,
    lineItems:value.lines?.map((line) => ({
      id:line.id,
      description:line.description,
      quantity:line.quantity,
      unit:line.unit || 'item',
      unitPrice:line.unitPrice,
      vatRate:line.taxRate,
    })),
  }
}

function transactionCategory(value: string): FinancialTransaction['category'] {
  if (value === 'SalesPayment') return 'Sales'
  if (value === 'Purchase') return 'Purchase'
  if (value === 'Expense' || value === 'OtherOutflow' || value === 'LoanPayment') return 'Expense'
  if (value === 'OtherIncome') return 'Other income'
  if (value === 'CapitalIntroduced') return 'Capital introduced'
  if (value === 'LoanReceived') return 'Loan received'
  if (value === 'Reversal') return 'Reversal'
  return 'Adjustment'
}

function mapTransaction(value: TransactionApi): FinancialTransaction {
  return {
    id:value.transactionNumber,
    direction:value.direction,
    category:transactionCategory(value.type),
    amount:value.amount,
    currency:value.currency,
    paymentMethod:paymentMethod(value.method),
    settlementAccount:value.settlementAccountCode,
    reference:value.externalReference,
    counterparty:value.counterpartyName,
    branch:branchFromCode(value.branchCode),
    occurredAt:dateLabel(value.occurredAt, true),
    status:value.status === 'Reversed' ? 'Reversed' : 'Cleared',
    createdBy:'Recorded by API',
    description:`${value.type.replace(/([a-z])([A-Z])/g, '$1 $2')} · ${value.sourceType}`,
    freightMode:value.freightClassification ?? 'Other',
  }
}

function mapReceipt(value: ReceiptApi, invoices: Invoice[], shipments: CustomerShipment[],
  customers: Customer[]): Receipt {
  const invoice = invoices.find((item) => item.id === value.invoiceNumber)
  const shipment = shipments.find((item) => item.id === value.invoiceNumber)
  const customer = customers.find((item) => item.id === invoice?.customerId)
  const recordedDescription = value.description?.trim()
  const genericDescription = !recordedDescription ||
    /^logistics service(?: payment)?$/i.test(recordedDescription)
  const shipmentEntries: NonNullable<Receipt['shipmentEntries']> = [
    ...(shipment?.airPackages ?? []).map((item) => ({
      entry:item.description || 'Box',
      size:'Air package',
      quantity:item.quantity,
      actualWeightKg:item.actualWeightKg > 0 ? item.actualWeightKg : undefined,
      volumetricWeightKg:item.volumetricWeightKg > 0 ? item.volumetricWeightKg : undefined,
      chargeableWeightKg:item.chargeableWeightKg > 0 ? item.chargeableWeightKg : undefined,
      amount:0,
    })),
    ...(shipment?.seaEntries ?? []).map((item) => ({
      entry:item.description || (item.size === 'Other' ? 'Other Sea cargo' : `${item.size} box`),
      size:item.size,
      quantity:item.quantity,
      amount:item.amount * item.quantity,
    })),
  ]
  const quantitySummary = [...shipmentEntries.reduce((summary, item) => {
    const key = item.entry || 'Item'
    summary.set(key, (summary.get(key) ?? 0) + item.quantity)
    return summary
  }, new Map<string,number>())].map(([entry,quantity]) => `${entry}: ${quantity}`).join(' · ')
  return {
    receiptNumber:value.documentNumber,
    invoiceId:invoice?.id ?? value.invoiceNumber ?? '',
    transactionId:value.transactionNumber,
    customerId:invoice?.customerId ?? '',
    customerName:value.counterpartyName,
    customerNumber:value.customerNumber ?? customer?.clientNumber,
    customerPhone:invoice?.customerPhone ?? customer?.phone,
    description:(genericDescription ? undefined : recordedDescription)
      ?? shipment?.description
      ?? shipment?.contents
      ?? invoice?.lineItems?.map((item) => item.description).join('; '),
    amount:value.amount,
    currency:value.currency,
    paymentMethod:paymentMethod(value.method),
    paymentReference:value.paymentReference || 'System generated',
    settlementAccount:value.method === 'Cash' ? '1000' : value.method === 'Card' ? '1020' : '1010',
    issuedAt:dateLabel(value.issuedAt, true),
    issuedBy:'Recorded by API',
    branch:invoice?.issuerBranch ?? 'Active branch',
    status:value.status,
    invoiceTotal:value.invoiceTotal ?? invoice?.amount,
    paidToDate:invoice ? Math.max(0, invoice.amount - invoice.balance - (invoice.creditApplied ?? 0)) : undefined,
    balanceAfterPayment:value.invoiceBalanceAfter ?? undefined,
    currentBalance:value.currentInvoiceBalance ?? invoice?.balance,
    revisionNumber:value.revisionNumber || 1,
    replacesReceiptId:value.replacesDocumentId ?? undefined,
    revisionReason:value.revisionReason ?? undefined,
    invoiceLineItems:invoice?.lineItems,
    shipmentEntries:shipmentEntries.length ? shipmentEntries : undefined,
    shipmentQuantitySummary:quantitySummary || undefined,
    volumetricWeightWasCharged:shipmentEntries.some((item) =>
      (item.volumetricWeightKg ?? 0) > (item.actualWeightKg ?? 0)),
  }
}

function mapPrice(value: ShippingPriceApi): ServicePriceItem {
  return {
    id:value.id,
    rowVersion:value.rowVersion,
    serviceRouteId:value.serviceRouteId ?? undefined,
    serviceCode:value.serviceCode,
    code:value.code,
    name:value.name,
    category:value.category,
    group:value.group,
    description:value.description,
    price:value.lowerPrice ?? 0,
    upperPrice:value.upperPrice ?? undefined,
    priceKind:value.priceKind === 'CustomQuote' ? 'Fixed' : value.priceKind,
    currency:value.currency,
    branch:branchName((branchIdFromText(value.branch) ?? 'manchester') as OperatingBranchId),
    unit:value.unit,
    route:value.serviceArea,
    destinationCountryCodes:value.destinationCountryCodes,
    destinationZone:value.destinationZone,
    method:value.method,
    minimumCharge:value.minimumCharge != null ? String(value.minimumCharge) : undefined,
    handlingFee:value.handlingFee ?? undefined,
    documentationFee:value.documentationFee ?? undefined,
    minimumQuantity:value.minimumQuantity ?? undefined,
    maximumQuantity:value.maximumQuantity ?? undefined,
    handlingFeeCurrency:value.currency,
    schedule:value.dispatchSchedule ?? undefined,
    deliveryTime:value.estimatedDelivery ?? undefined,
    source:value.source === 'PublishedWebsite' ? 'Published website' : 'Staff',
    isPublic:value.isPublic,
    displayOrder:value.displayOrder,
    taxIncluded:false,
    status:value.state,
    updatedAt:dateLabel(value.lastModifiedAt ?? value.createdAt, true),
    updatedBy:'Recorded by API',
  }
}

function mapPickup(value: PickupApi): PickupBooking {
  const date = new Date(value.scheduledAt)
  return {
    id:value.id,
    rowVersion:value.rowVersion,
    customerId:value.clientId ?? undefined,
    clientName:value.name,
    clientPhone:value.phone,
    clientEmail:value.email ?? '',
    pickupAddress:value.address,
    city:value.city,
    itemType:value.goodsType === 'Fragile' ? 'Fragile' : 'Non-fragile',
    contents:value.contents ?? 'Not specified',
    itemNotes:value.handlingNote ?? undefined,
    pickupDate:Number.isNaN(date.getTime()) ? value.scheduledAt.slice(0, 10) : date.toISOString().slice(0, 10),
    pickupTime:Number.isNaN(date.getTime()) ? '09:00' : date.toTimeString().slice(0, 5),
    branch:branchName((branchIdFromText(value.branch) ?? 'manchester') as OperatingBranchId) as PickupBooking['branch'],
    amount:value.price,
    currency:value.currency,
    paymentMethod:paymentMethod(value.paymentMethod),
    paymentStatus:value.paymentState === 'PartPaid' ? 'Part paid' : value.paymentState,
    status:value.state === 'DriverAssigned' ? 'Driver assigned' : value.state,
    assignedDriver:value.assignedTeam ?? undefined,
    createdAt:dateLabel(value.createdAt, true),
    createdBy:'Recorded by API',
    updatedAt:value.lastModifiedAt ? dateLabel(value.lastModifiedAt, true) : undefined,
  }
}

function mapStaff(value: StaffApi): StaffMember {
  const accountStatus: StaffMember['accountStatus'] = value.archivedAt || value.accountStatus === 'Disabled'
    ? 'Archived'
    : value.accountStatus === 'PendingVerification' ? 'Pending' : value.accountStatus
  return {
    id:value.employeeNumber,
    apiUserId:value.userId,
    employeeNumber:value.employeeNumber,
    name:value.fullName,
    email:value.email,
    initials:initials(value.fullName),
    role:value.role,
    department:value.department,
    branch:branchFromCode(value.branchCode),
    status:value.staffStatus === 'Remote' ? 'Remote' : value.staffStatus === 'Active' ? 'Working' : 'Offline',
    accountStatus,
    joinedAt:dateLabel(value.hireDate),
    lastAccess:'Session activity is in Audit',
    createdBy:'Administrator',
    suspensionReason:value.statusReason ?? undefined,
  }
}

function mapNotification(value: NotificationApi): AppNotification {
  const category = value.category.toLowerCase()
  const type: AppNotification['type'] = category.includes('security')
    ? 'security' : category.includes('shipment') || category.includes('manifest')
      ? 'shipment' : category.includes('sales') || category.includes('finance')
        ? 'sales' : category.includes('approval') ? 'approval' : 'system'
  return {
    id:value.id,
    title:value.title,
    message:value.message,
    type,
    createdAt:dateLabel(value.createdAt, true),
    read:Boolean(value.readAt),
    urgent:value.isUrgent,
    path:value.actionPath || '/notifications',
  }
}

function mapAudit(value: AuditApi): AuditEvent {
  const actor = value.actorName || value.actorId || 'System'
  return {
    id:value.id,
    actor,
    initials:initials(actor),
    action:value.action,
    entity:value.entityType,
    entityId:value.entityId,
    location:value.metadata || 'Protected API session',
    timestamp:dateLabel(value.createdAt, true),
    tone:value.action.toLowerCase().includes('delete') || value.action.toLowerCase().includes('void') ? 'red' : 'green',
  }
}

function mapIssue(value: CargoIssueApi, shipments: CustomerShipment[], manifests: Manifest[]): CargoIssue {
  const shipment = shipments.find((item) => item.id === value.invoiceNumber)
  const manifest = manifests.find((item) => item.id === value.manifestId)
  const status: CargoIssue['status'] = value.state === 'Resolved'
    ? 'Resolved' : value.state === 'Investigating' || value.state === 'OnHold' ? 'Searching' : 'Open'
  const typeMap: Record<string, CargoIssue['type']> = {
    PieceMismatch:'Piece mismatch',
    ClientItemMismatch:'Client item mismatch',
    PhysicalMisplacement:'Physical misplacement',
    Damage:'Damage',
  }
  return {
    id:value.id,
    rowVersion:value.rowVersion,
    type:typeMap[value.type] ?? 'Physical misplacement',
    status,
    severity:value.severity === 'Critical' ? 'Urgent' : value.severity as CargoIssue['severity'],
    shipmentId:manifest?.id ?? value.manifestId ?? shipment?.id ?? value.customerShipmentId ?? '',
    trackingNumber:value.invoiceNumber ?? manifest?.manifestNumber ?? '',
    clientId:shipment?.clientId,
    clientName:shipment?.customer ?? 'Linked shipment',
    expectedPieces:shipment?.pieces ?? 0,
    foundPieces:shipment?.pieces ?? 0,
    expectedLocation:manifest?.portOfDischarge ?? 'Shipment route',
    currentLocation:value.lastSeenPlace ?? 'Under investigation',
    lastSeenLocation:value.lastSeenPlace ?? 'Not recorded',
    owner:'Operations team',
    note:`${value.expectedDetails} · ${value.foundDetails} · ${value.internalNote}`,
    clientVisible:value.customerVisible,
    openedAt:dateLabel(value.createdAt, true),
    resolvedAt:value.resolvedAt ? dateLabel(value.resolvedAt, true) : undefined,
    resolution:value.resolution ?? undefined,
    events:[],
  }
}

function mapLegacyImportBatch(value: LegacyImportBatchApi): LegacyImportBatch {
  return {
    id:value.id,
    fileName:value.fileName,
    importedAt:dateLabel(value.committedAt ?? value.createdAt, true),
    importedBy:value.importedBy,
    totalRows:value.totalRows,
    createdClients:value.createdClients,
    createdInvoices:value.createdInvoices + value.createdCargo,
    skipped:value.skipped,
    status:value.status === 'Completed' || value.status === 'CompletedWithErrors'
      ? 'Completed' : value.status === 'Failed' ? 'Rolled back' : 'In review',
  }
}

function mapShipmentFromManifest(value: Manifest): Shipment {
  const status: Shipment['status'] = value.containerName || value.containerNumber ? 'Ready to leave' : 'Incoming'
  return {
    id:value.id,
    batch:value.shipmentName,
    trackingNumber:value.manifestNumber,
    route:`${value.portOfLoading} → ${value.portOfDischarge}`,
    mode:value.mode,
    status,
    pieces:value.lineItems.reduce((total, line) => total + line.pieceCount, 0),
    weight:`${value.lineItems.reduce((total, line) => total + line.verifiedWeightKg, 0).toLocaleString()} kg`,
    location:value.portOfLoading,
    eta:value.scheduledReleaseDate || 'Not set',
    clientIds:[],
    receiver:{ name:'Manifest recipients', phone:'', email:'', deliveryType:'Hub pickup', invoiceNumber:value.manifestNumber },
    milestones:[],
  }
}

function quotationFromApi(value: JsonRecord, customers: Customer[],
  serviceRoutes: ServiceRouteOption[]): Quotation {
  const id = String(value.quoteNumber ?? value.id ?? '')
  const apiId = String(value.id ?? '')
  const customerId = String(value.customerId ?? '')
  const customer = customers.find((item) => item.id === customerId)
  const customerName = String(value.customerName ?? value.contactName ?? customer?.name ?? 'Client')
  const amount = Number(value.totalAmount ?? value.quotedAmount ?? 0)
  const serviceRouteId = String(value.serviceRouteId ?? '')
  const routeBranch = serviceRoutes.find((item) => item.id === serviceRouteId)?.origin
  const branch = (routeBranch ? branchName(routeBranch)
    : customer?.branch === 'Lagos' || customer?.branch === 'Guangzhou'
      ? customer.branch : 'Manchester') as Quotation['branch']
  const statusValue = String(value.status ?? 'Draft')
  const status: Quotation['status'] = statusValue === 'Rejected'
    ? 'Cancelled' : ['Draft','Sent','Accepted','Expired','Cancelled','Converted'].includes(statusValue)
      ? statusValue as Quotation['status'] : 'Draft'
  let route = String(value.routeName ?? value.route ?? 'Route to be confirmed')
  let note = String(value.note ?? '')
  let lines: Quotation['lines'] = [{
    id:`${id}-1`,
    description:String(value.cargoDescription ?? 'Customer shipment'),
    quantity:1,
    unitPrice:amount,
  }]
  if (Array.isArray(value.lines) && value.lines.length) {
    lines = value.lines.map((item, index) => {
      const line = item as JsonRecord
      return {
        id:`${id}-${index + 1}`,
        description:String(line.description ?? 'Customer shipment'),
        quantity:Number(line.quantity ?? 0),
        unitPrice:Number(line.unitPrice ?? 0),
      }
    })
  }
  try {
    const snapshot = JSON.parse(String(value.cargoDescription ?? '')) as {
      route?:string
      note?:string
      lines?:Array<{ description?:string; quantity?:number; unitPrice?:number }>
    }
    route = snapshot.route || route
    note = snapshot.note || ''
    if (snapshot.lines?.length) {
      lines = snapshot.lines.map((line, index) => ({
        id:`${id}-${index + 1}`,
        description:line.description || 'Customer shipment',
        quantity:Number(line.quantity || 0),
        unitPrice:Number(line.unitPrice || 0),
      }))
    }
  } catch { /* Older quotation descriptions are plain text. */ }
  return {
    id,
    apiId,
    rowVersion:Number(value.rowVersion ?? 1),
    customerId,
    customerName,
    branch,
    currency:String(value.currency ?? branchCurrency(branch)) as Currency,
    serviceRouteId:serviceRouteId || undefined,
    mode:String(value.method ?? '').toLowerCase() === 'sea' ? 'Sea' : String(value.method ?? '').toLowerCase() === 'air' ? 'Air' : undefined,
    route,
    destinationCountry:String(value.destinationCountryCode ?? '') || undefined,
    issuedAt:dateLabel(String(value.createdAt ?? new Date().toISOString()), true),
    validUntil:dateLabel(String(value.validUntil ?? value.expiresAt ?? new Date().toISOString())),
    status,
    createdBy:'Sales team',
    note,
    lines,
    subtotal:Number(value.subtotal ?? amount + Number(value.discountAmount ?? 0)),
    discountAmount:Number(value.discountAmount ?? 0),
    total:amount,
    convertedInvoiceId:String(value.convertedInvoiceNumber ?? '') || undefined,
  }
}

function optional<T>(path: string, _fallback: T): Promise<T> {
  return apiClient.request<T>(path)
}

async function loadOperationsSnapshot(permissions: string[]): Promise<OperationsSnapshot> {
  const can = (...claims: string[]) => claims.some((claim) => permissions.includes(claim))
  const branches = await optional<BranchApi[]>('/api/operations/branches', [])
  const branchById = new Map(branches.map((value) => [value.id, value]))
  const [
    shipmentPage,
    clientPage,
    manifestPage,
    invoicePage,
    quotationPage,
    transactionPage,
    receiptPage,
    pricePage,
    serviceRoutePage,
    pickupPage,
    staffRows,
    notificationPage,
    auditPage,
    issuePage,
    legacyImportPage,
  ] = await Promise.all([
    can('shipment:read') ? optional<Paged<CustomerShipmentApi>>('/api/customer-shipments?pageSize=100', { items:[] }) : { items:[] },
    can('client:read') ? optional<Paged<ClientApi>>('/api/clients?pageSize=100', { items:[] }) : { items:[] },
    can('manifest:read') ? optional<Paged<ManifestApi>>('/api/operations/manifests?includeLines=true&pageSize=100', { items:[] }) : { items:[] },
    can('finance:read', 'sales:read') ? optional<Paged<InvoiceApi> | InvoiceApi[]>('/api/finance/invoices?paged=true&pageSize=100', { items:[] }) : { items:[] },
    can('sales:read') ? optional<Paged<JsonRecord>>('/api/sales/quotations?pageSize=100&includeTotal=true', { items:[] }) : { items:[] },
    can('finance:read') ? optional<Paged<TransactionApi>>('/api/finance/transactions?pageSize=100&includeTotal=true', { items:[] }) : { items:[] },
    can('receipt:read', 'finance:read', 'sales:read') ? optional<Paged<ReceiptApi>>('/api/finance/receipts?pageSize=100&includeTotal=true', { items:[] }) : { items:[] },
    can('sales:read', 'price:manage') ? optional<Paged<ShippingPriceApi>>('/api/pricing?pageSize=100', { items:[] }) : { items:[] },
    can('manifest:read', 'price:manage') ? optional<Paged<ServiceRouteApi>>('/api/service-routes?pageSize=200', { items:[] }) : { items:[] },
    can('schedule:read', 'pickup:manage') ? optional<Paged<PickupApi>>('/api/schedule/pickups?pageSize=100', { items:[] }) : { items:[] },
    can('staff:read', 'staff:manage') ? optional<StaffApi[]>('/api/admin/staff', []) : [],
    can('notification:read') ? optional<Paged<NotificationApi>>('/api/notifications?pageSize=100', { items:[] }) : { items:[] },
    can('audit:read') ? optional<Paged<AuditApi>>('/api/audit?pageSize=100', { items:[] }) : { items:[] },
    can('cargo-issue:manage') ? optional<Paged<CargoIssueApi>>('/api/operations/item-issues?pageSize=100', { items:[] }) : { items:[] },
    can('import:manage') ? optional<Paged<LegacyImportBatchApi>>('/api/imports?pageSize=100&includeTotal=true', { items:[] }) : { items:[] },
  ])

  const rawShipments = pageItems(shipmentPage)
  const mappedCustomerShipments = rawShipments.map(mapCustomerShipment)
  const rawManifests = pageItems(manifestPage)
  const manifests = rawManifests.map(mapManifest)
  const customerShipments = mappedCustomerShipments.map((shipment) => {
    const linkedManifest = manifests.find((manifest) =>
      manifest.lineItems.some((line) =>
        (line.shipmentNumber || line.trackingNumber) === shipment.id))
    return {
      ...shipment,
      manifestId:linkedManifest?.id,
      departure:linkedManifest ? dateLabel(linkedManifest.manifestDate) : 'Awaiting manifest',
    }
  })
  const invoices = pageItems(invoicePage).map(mapInvoice)
  const customers = pageItems(clientPage).map((value) => {
    const relatedShipments = customerShipments.filter((item) => item.clientId === value.id)
    const relatedInvoices = invoices.filter((item) => item.customerId === value.id && item.invoiceType === 'Sales invoice')
    const branchApi = branchById.get(value.hubId)
    const branch = branchApi ? branchFromCode(branchApi.code) : value.hub || 'Active branch'
    const currency = branchCurrency(branch)
    return {
      id:value.id,
      clientNumber:value.clientNumber,
      name:value.name,
      company:'',
      initials:initials(value.name),
      email:value.email ?? '',
      phone:value.phone,
      branch,
      shipments:value.patronageCount ?? relatedShipments.length,
      balance:relatedInvoices.reduce((total, item) => total + item.balance, 0),
      currency,
      manager:'Branch team',
      joined:dateLabel(value.addedAt),
      lastPatronage:value.lastShipmentAt
        ? dateLabel(value.lastShipmentAt, true)
        : relatedShipments[0]?.createdAt ?? 'No shipment yet',
      totalSpend:relatedInvoices.reduce((total, item) => total + item.amount, 0),
      referralCount:value.referralCount ?? 0,
      loyaltyPoints:value.loyaltyPoints ?? 0,
    } satisfies Customer
  })
  const transactions = pageItems(transactionPage).map(mapTransaction)
  const receipts = pageItems(receiptPage).filter((value) => value.type === 'Receipt')
    .map((value) => mapReceipt(value, invoices, customerShipments, customers))
  const cargoIssues = pageItems(issuePage).map((value) => mapIssue(value, customerShipments, manifests))
  const serviceRoutes = pageItems(serviceRoutePage).map(mapServiceRoute)
  return {
    customerShipments,
    customers,
    manifests,
    invoices,
    quotations:pageItems(quotationPage).map((value) =>
      quotationFromApi(value, customers, serviceRoutes)),
    transactions,
    receipts,
    servicePriceItems:pageItems(pricePage).map(mapPrice),
    serviceRoutes,
    pickupBookings:pageItems(pickupPage).map(mapPickup),
    staffMembers:staffRows.map(mapStaff),
    notifications:pageItems(notificationPage).map(mapNotification),
    auditEvents:pageItems(auditPage).map(mapAudit),
    cargoIssues,
    shipments:manifests.map(mapShipmentFromManifest),
    legacyImportBatches:pageItems(legacyImportPage).map(mapLegacyImportBatch),
  }
}

function apiErrorMessage(error: unknown) {
  if (error instanceof ApiProblem) return error.problem.detail ?? error.problem.title
  return error instanceof Error ? error.message : 'The server could not complete the request.'
}

function possibleExistingId(error: unknown) {
  if (!(error instanceof ApiProblem)) return undefined
  const direct = error.problem.clientId ?? error.problem.ClientId
  if (typeof direct === 'string') return direct
  const matches = error.problem.matches
  if (Array.isArray(matches) && matches.length > 0 && typeof matches[0] === 'object' && matches[0]) {
    const row = matches[0] as JsonRecord
    const id = row.id ?? row.Id ?? row.customerId ?? row.CustomerId
    return typeof id === 'string' ? id : undefined
  }
  return undefined
}

function duplicateReviewFromError(error: unknown): ClientDuplicateReview | undefined {
  if (!(error instanceof ApiProblem) || error.problem.code !== 'CLIENT_MATCH_FOUND') return undefined
  const reviewId = error.problem.duplicateReviewId ?? error.problem.DuplicateReviewId
  const rawMatches = error.problem.matches ?? error.problem.Matches
  if (typeof reviewId !== 'string' || !Array.isArray(rawMatches)) return undefined

  const matches = rawMatches.flatMap((value): ClientDuplicateCandidate[] => {
    if (!value || typeof value !== 'object') return []
    const row = value as JsonRecord
    const customerId = row.customerId ?? row.CustomerId
    const fullName = row.fullName ?? row.FullName
    const phone = row.phone ?? row.Phone
    if (typeof customerId !== 'string' || typeof fullName !== 'string' ||
        typeof phone !== 'string') return []
    const rawFields = row.matchingFields ?? row.MatchingFields
    const rawScore = row.similarityScore ?? row.SimilarityScore
    const rawExact = row.isExact ?? row.IsExact
    const email = row.email ?? row.Email
    return [{
      customerId,
      fullName,
      phone,
      email:typeof email === 'string' ? email : undefined,
      matchingFields:Array.isArray(rawFields)
        ? rawFields.filter((item): item is string => typeof item === 'string') : [],
      similarityScore:typeof rawScore === 'number' ? rawScore : Number(rawScore) || 0,
      isExact:rawExact === true || rawExact === 'true',
    }]
  })
  return {
    reviewId,
    hasExactConflict:
      error.problem.hasExactConflict === true || error.problem.HasExactConflict === true,
    matches,
  }
}

export function LiveOperationsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const { branch, notify } = useApp()
  const permissions = user?.apiPermissions ?? []
  const query = useQuery({
    queryKey:['operations-snapshot', user?.id, branch],
    queryFn:() => {
      apiClient.setActiveBranch(branch)
      return loadOperationsSnapshot(permissions)
    },
    enabled:Boolean(user),
    staleTime:30_000,
  })
  const data = query.data ?? emptySnapshot
  const refresh = useCallback(async () => { await query.refetch() }, [query])

  useEffect(() => {
    if (!query.error) return
    notify({ title:'Live records could not be refreshed', detail:apiErrorMessage(query.error), tone:'danger' })
  }, [notify, query.error])

  const markRead = useCallback(async (id: string) => {
    await apiClient.request<void>(`/api/notifications/${id}/read`, { method:'POST', body:'{}' })
    await refresh()
  }, [refresh])

  const markAllRead = useCallback(async () => {
    await apiClient.request<void>('/api/notifications/read-all', { method:'POST', body:'{}' })
    await refresh()
  }, [refresh])

  const createCustomer = useCallback(async (input: CreateCustomerInput): Promise<CustomerCreateResult> => {
    try {
      const value = await apiClient.request<ClientApi>('/api/clients', {
        method:'POST',
        body:JSON.stringify({ name:input.name, phone:input.phone, email:input.email || null, duplicateReviewId:null }),
      })
      await refresh()
      const branchId = branchIdFromText(input.branch) ?? 'manchester'
      return {
        ok:true,
        customer:{
          id:value.id, clientNumber:value.clientNumber, name:value.name, company:'', initials:initials(value.name), email:value.email ?? '',
          phone:value.phone, branch:branchName(branchId), shipments:0, balance:0, currency:input.currency,
          manager:input.manager, joined:dateLabel(value.addedAt), lastPatronage:'No shipment yet',
          totalSpend:0, referralCount:0, loyaltyPoints:0,
        },
      }
    } catch (error) {
      return { ok:false, existingId:possibleExistingId(error) }
    }
  }, [refresh])

  const createCustomerShipment = useCallback(async (
    shipment: CustomerShipment,
    invoice: Invoice,
    customerInput: ShipmentCustomerInput,
  ): Promise<CustomerShipmentCreateResult> => {
    if (!shipment.manifestId) {
      return { ok:false, message:'Choose the dated country-route manifest before creating the shipment.' }
    }
    const requestBranch = branchIdFromText(customerInput.branch)
    if (!requestBranch) {
      return {
        ok:false,
        message:'Choose the shipment origin hub before creating the shipment.',
      }
    }
    const selectedPrices = shipment.catalogueSelections?.map((item) => ({
      cataloguePriceId:item.cataloguePriceId,
      quantity:item.quantity,
      appliedUnitPrice:item.appliedUnitPrice ?? null,
    })) ?? []
    const payload = {
      client:{
        existingClientId:customerInput.id || null,
        name:customerInput.name,
        phone:customerInput.phone,
        email:customerInput.email || null,
        duplicateReviewId:customerInput.duplicateReviewId || null,
        possibleMatchOverrideReason:customerInput.duplicateReviewReason || null,
      },
      receiverName:shipment.receiver?.name || shipment.customer,
      method:shipment.service.startsWith('Air') ? 'Air' : 'Sea',
      destination:{
        countryCode:shipment.destinationCountry || shipment.city?.split(',').at(-1)?.trim() || 'NG',
        cityOrState:shipment.city?.split(',')[0]?.trim() || 'Destination',
        address:shipment.handoverMethod === 'Delivery'
          ? shipment.deliveryAddress || null : null,
      },
      handoverMethod:shipment.handoverMethod || 'Pickup',
      goodsType:shipment.goodsType === 'Fragile'
        ? 'Fragile'
        : shipment.goodsType === 'Mixed' ? 'Mixed' : 'NonFragile',
      description:shipment.description || '',
      contents:shipment.contents || null,
      pieceCount:shipment.pieces,
      pricing:{
        method:shipment.pricingMethod === 'Box sizes and items' ? 'BoxSizesAndItems' : 'Weight',
        actualWeightKg:shipment.actualWeightKg ?? null,
        chargeableWeightKg:shipment.chargeableWeightKg ?? null,
        boxItems:selectedPrices,
        serviceCode:shipment.serviceCode || null,
        discountAmount:shipment.discountAmount ?? 0,
        airPackages:(shipment.airPackages ?? []).map((item) => ({
          description:item.description,
          quantity:item.quantity,
          actualWeightKg:item.actualWeightKg,
          lengthCm:item.lengthCm,
          widthCm:item.widthCm,
          heightCm:item.heightCm,
        })),
        appliedBasePrice:shipment.appliedBasePrice ?? null,
        appliedPriceReason:shipment.appliedPriceReason || null,
        seaEntries:(shipment.seaEntries ?? []).map((item) => ({
          size:item.size.replace(/\s+/g,''),
          quantity:item.quantity,
          amount:item.amount,
          description:item.description || null,
          cataloguePriceId:item.cataloguePriceId || null,
        })),
        extraCharges:(shipment.extraCharges ?? []).map((item) => ({
          description:item.description,
          quantity:item.quantity,
          unitPrice:item.unitPrice,
        })),
      },
      invoiceLines:(invoice.lineItems ?? []).map((line) => ({
        description:line.description,
        quantity:line.quantity,
        unit:line.unit,
        unitPrice:line.unitPrice,
        taxRate:line.vatRate,
      })),
      payment:{
        state:shipment.paymentStatus,
        amountPaid:shipment.amountPaid,
        method:apiPaymentMethod(shipment.paymentMethod ?? invoice.paymentMethod),
        reference:invoice.paymentReference?.trim() || null,
      },
      creditApplications:[],
      referredByClientId:invoice.referredByCustomerId || null,
      manifestId:shipment.manifestId,
      serviceRouteId:shipment.serviceRouteId || null,
      sourceQuotationId:shipment.sourceQuotationApiId || null,
      onwardCarrierName:shipment.onwardCarrierName || null,
      onwardTrackingReference:shipment.onwardTrackingReference || null,
      invoiceDueDate:shipment.invoiceDueDate || null,
    }
    try {
      const created = await apiClient.request<CustomerShipmentApi>('/api/customer-shipments', {
        method:'POST',
        headers:{
          'Idempotency-Key':crypto.randomUUID(),
          'X-Active-Branch':requestBranch,
        },
        body:JSON.stringify(payload),
      })
      await refresh()
      return {
        ok:true,
        message:`${created.invoiceNumber ?? created.shipmentNumber} was created as the invoice and shipment identifier and added to the selected manifest.`,
        customer:data.customers.find((item) => item.id === created.clientId),
        resourceId:created.invoiceNumber ?? created.shipmentNumber,
      }
    } catch (error) {
      return {
        ok:false,
        message:apiErrorMessage(error),
        existingId:possibleExistingId(error),
        duplicateReview:duplicateReviewFromError(error),
      }
    }
  }, [data.customers, data.servicePriceItems, refresh])

  const updateCustomerShipment = useCallback(async (
    id: string,
    input: CustomerShipmentUpdateInput,
  ): Promise<MoneyRecordResult> => {
    const current = data.customerShipments.find((item) => item.id === id)
    if (!current) return { ok:false, message:'This shipment is no longer available. Reload the page and try again.' }
    const currentManifest = data.manifests.find((manifest) =>
      manifest.lineItems.some((line) => line.shipmentNumber === id ||
        line.trackingNumber === current.id))
    const currentLine = currentManifest?.lineItems.find((line) =>
      line.shipmentNumber === id || line.trackingNumber === current.id)

    try {
      await apiClient.request<CustomerShipmentApi>(`/api/customer-shipments/${encodeURIComponent(id)}`, {
        method:'PATCH',
        headers:{ 'If-Match':`"${current.rowVersion ?? 1}"` },
        body:JSON.stringify({
          receiverName:input.receiverName,
          destination:{
            countryCode:input.destinationCountry.trim().toUpperCase(),
            cityOrState:input.destinationCity.trim(),
            address:input.handoverMethod === 'Delivery' ? input.deliveryAddress?.trim() || null : null,
          },
          handoverMethod:input.handoverMethod,
          onwardCarrierName:input.onwardCarrierName?.trim() || null,
          onwardTrackingReference:input.onwardTrackingReference?.trim() || null,
          goodsType:input.goodsType === 'Fragile'
            ? 'Fragile'
            : input.goodsType === 'Mixed' ? 'Mixed' : 'NonFragile',
          description:input.description,
          contents:input.contents?.trim() || null,
          pieceCount:input.pieces,
          reason:input.reason,
          pricing:input.pricing ? {
            method:input.pricing.method === 'Weight' ? 'Weight' : 'BoxSizesAndItems',
            actualWeightKg:input.pricing.actualWeightKg ?? null,
            chargeableWeightKg:input.pricing.chargeableWeightKg ?? null,
            boxItems:[],
            serviceCode:input.pricing.serviceCode || current.serviceCode || null,
            discountAmount:input.pricing.discountAmount,
            airPackages:(input.pricing.airPackages ?? []).map((item) => ({
              description:item.description || null,
              quantity:item.quantity,
              actualWeightKg:item.actualWeightKg,
              lengthCm:item.lengthCm,
              widthCm:item.widthCm,
              heightCm:item.heightCm,
            })),
            appliedBasePrice:input.pricing.appliedBasePrice ?? null,
            appliedPriceReason:input.pricing.appliedPriceReason?.trim() || null,
            seaEntries:(input.pricing.seaEntries ?? []).map((item) => ({
              size:item.size.replace(/\s+/g,''),
              quantity:item.quantity,
              amount:item.amount,
              description:item.description?.trim() || null,
              cataloguePriceId:item.cataloguePriceId || null,
            })),
            extraCharges:(input.pricing.extraCharges ?? []).map((item) => ({
              description:item.description,
              quantity:item.quantity,
              unitPrice:item.unitPrice,
            })),
          } : null,
        }),
      })

      if (currentManifest && currentLine && !input.manifestId) {
        await apiClient.request<void>(
          `/api/operations/manifests/${currentManifest.id}/lines/${currentLine.id}?reason=${encodeURIComponent(input.reason)}`,
          {
            method:'DELETE',
            headers:{ 'If-Match':`"${currentLine.rowVersion ?? 1}"` },
          },
        )
      } else if (currentManifest && currentLine && input.manifestId && currentManifest.id !== input.manifestId) {
        await apiClient.request<ManifestLineApi>(
          `/api/operations/manifests/${input.manifestId}/reassign-line`,
          {
            method:'POST',
            headers:{ 'If-Match':`"${currentLine.rowVersion ?? 1}"` },
            body:JSON.stringify({
              invoiceNumber:current.invoiceNumber ?? current.id,
              confirm:true,
              reason:input.reason,
            }),
          },
        )
      } else if (!currentLine && input.manifestId) {
        await apiClient.request<ManifestLineApi>(`/api/operations/manifests/${input.manifestId}/lines`, {
          method:'POST',
          headers:{ 'Idempotency-Key':crypto.randomUUID() },
          body:JSON.stringify({
            invoiceNumber:current.invoiceNumber ?? current.id,
            senderName:current.customer,
            actualWeightKg:current.actualWeightKg ?? null,
            chargeableWeightKg:current.chargeableWeightKg ?? null,
          }),
        })
      }

      await refresh()
      return {
        ok:true,
        message:`${id} was updated${input.manifestId ? ' and attached to the selected manifest.' : '. It is not attached to a manifest.'}`,
        resourceId:id,
      }
    } catch (error) {
      await refresh()
      return { ok:false, message:apiErrorMessage(error) }
    }
  }, [data.customerShipments, data.manifests, refresh])

  const saveManifest = useCallback(async (manifest: Manifest) => {
    const existing = data.manifests.find((item) => item.id === manifest.id)
    const mutationBranch = branchIdFromText(manifest.portOfLoading)
    if (!mutationBranch)
      throw new Error('Choose the manifest origin hub before saving.')
    const branchHeader = { 'X-Active-Branch':mutationBranch }
    if (!existing) {
      const destinationParts = manifest.portOfDischarge.split(',').map((value) => value.trim())
      const created = await apiClient.request<ManifestApi>('/api/operations/manifests', {
        method:'POST',
        headers:{ ...branchHeader, 'Idempotency-Key':crypto.randomUUID() },
        body:JSON.stringify({
          serviceRouteId:manifest.serviceRouteId || null,
          manifestDate:manifest.manifestDate,
          method:manifest.mode,
          containerNumber:manifest.mode === 'Sea' ? manifest.containerNumber || null : null,
          airWaybillNumber:manifest.mode === 'Air'
            ? manifest.airwayBillNumber || null : null,
          clearedDate:manifest.clearedDate || null,
          destination:{ countryCode:destinationParts.at(-1) || 'NG', city:destinationParts[0] || 'Destination' },
        }),
      })
      if (manifest.containerName) {
        await apiClient.request<ManifestApi>(`/api/operations/manifests/${created.id}/carrier-connection`, {
          method:'PUT',
          headers:{ ...branchHeader, 'If-Match':`"${created.rowVersion}"` },
          body:JSON.stringify({
            carrierName:manifest.containerName,
            carrierReference:manifest.voyageNumber || null,
            trackingProvider:manifest.containerName.toLowerCase().includes('msc') ? 'MSC' : null,
            containerOrFlightNumber:manifest.mode === 'Air'
              ? manifest.airwayBillNumber || null : manifest.containerNumber || null,
            airWaybillNumber:manifest.mode === 'Air' ? manifest.airwayBillNumber || null : null,
            billOfLadingNumber:manifest.mode === 'Sea' ? manifest.airwayBillNumber || null : null,
            flightNumber:null,
            vesselName:manifest.mode === 'Sea' ? manifest.vesselName || null : null,
            voyageNumber:manifest.voyageNumber || null,
            reason:'Carrier details added during shipment manifest creation.',
          }),
        })
      }
      for (const line of manifest.lineItems) {
        await apiClient.request<ManifestLineApi>(`/api/operations/manifests/${created.id}/lines`, {
          method:'POST',
          headers:{ ...branchHeader, 'Idempotency-Key':crypto.randomUUID() },
          body:JSON.stringify({
            invoiceNumber:line.invoiceNumber || line.shipmentNumber || line.trackingNumber,
            senderName:line.senderName,
            actualWeightKg:line.verifiedWeightKg,
            chargeableWeightKg:line.chargeableWeightKg ?? line.verifiedWeightKg,
          }),
        })
      }
    } else {
      let currentVersion = existing.rowVersion ?? 1
      if (existing.manifestDate !== manifest.manifestDate ||
          existing.containerNumber !== manifest.containerNumber ||
          existing.airwayBillNumber !== manifest.airwayBillNumber ||
          existing.clearedDate !== manifest.clearedDate) {
        const updated = await apiClient.request<ManifestApi>(`/api/operations/manifests/${existing.id}`, {
          method:'PATCH',
          headers:{ ...branchHeader, 'If-Match':`"${currentVersion}"` },
          body:JSON.stringify({
            manifestDate:manifest.manifestDate,
            containerNumber:manifest.mode === 'Sea' ? manifest.containerNumber || null : null,
            airWaybillNumber:manifest.mode === 'Air'
              ? manifest.airwayBillNumber || null : null,
            clearedDate:manifest.clearedDate || null,
          }),
        })
        currentVersion = updated.rowVersion
      }
      if (existing.containerName !== manifest.containerName ||
          existing.containerNumber !== manifest.containerNumber ||
          existing.airwayBillNumber !== manifest.airwayBillNumber ||
          existing.voyageNumber !== manifest.voyageNumber) {
        const updated = await apiClient.request<ManifestApi>(`/api/operations/manifests/${existing.id}/carrier-connection`, {
          method:'PUT',
          headers:{ ...branchHeader, 'If-Match':`"${currentVersion}"` },
          body:JSON.stringify({
            carrierName:manifest.containerName || 'Carrier pending',
            carrierReference:manifest.voyageNumber || null,
            trackingProvider:manifest.containerName?.toLowerCase().includes('msc') ? 'MSC' : null,
            containerOrFlightNumber:manifest.mode === 'Air'
              ? manifest.airwayBillNumber || null : manifest.containerNumber || null,
            airWaybillNumber:manifest.mode === 'Air' ? manifest.airwayBillNumber || null : null,
            billOfLadingNumber:manifest.mode === 'Sea' ? manifest.airwayBillNumber || null : null,
            flightNumber:null,
            vesselName:manifest.mode === 'Sea' ? manifest.vesselName || null : null,
            voyageNumber:manifest.voyageNumber || null,
            reason:'Carrier details edited from the operations manifest screen.',
          }),
        })
        currentVersion = updated.rowVersion
      }
      const originalLines = new Map(existing.lineItems.map((line) => [line.id, line]))
      for (const line of manifest.lineItems) {
        const original = originalLines.get(line.id)
        if (!original) {
          await apiClient.request<ManifestLineApi>(`/api/operations/manifests/${existing.id}/lines`, {
            method:'POST',
            headers:{ ...branchHeader, 'Idempotency-Key':crypto.randomUUID() },
            body:JSON.stringify({
              invoiceNumber:line.invoiceNumber || line.shipmentNumber || line.trackingNumber,
              senderName:line.senderName,
              actualWeightKg:line.verifiedWeightKg,
              chargeableWeightKg:line.chargeableWeightKg ?? line.verifiedWeightKg,
            }),
          })
        } else if (JSON.stringify(original) !== JSON.stringify(line)) {
          await apiClient.request<ManifestLineApi>(`/api/operations/manifests/${existing.id}/lines/${line.id}`, {
            method:'PATCH',
            headers:{ ...branchHeader, 'If-Match':`"${original.rowVersion ?? 1}"` },
            body:JSON.stringify({
              senderName:line.senderName,
              receiverName:line.receiverName || line.clientName,
              receiverPhone:line.receiverPhone || null,
              receiverEmail:line.receiverEmail || null,
              description:line.description,
              contents:line.contents ?? line.description,
              pieces:line.pieceCount,
              actualWeightKg:line.verifiedWeightKg,
              chargeableWeightKg:line.chargeableWeightKg ?? line.verifiedWeightKg,
              handoverMethod:line.handoverMethod,
              destinationCity:line.deliveryCity || 'Destination',
              deliveryAddress:line.handoverMethod === 'Delivery' ? line.deliveryAddress : null,
              reason:'Edited from the operations manifest screen.',
            }),
          })
        }
      }
      void currentVersion
    }
    await refresh()
  }, [data.manifests, refresh])

  const removeManifestLine = useCallback(async (manifestId: string, lineId: string, actor: string) => {
    const line = data.manifests.find((item) => item.id === manifestId)?.lineItems.find((item) => item.id === lineId)
    if (!line) return false
    try {
      await apiClient.request<void>(`/api/operations/manifests/${manifestId}/lines/${lineId}?reason=${encodeURIComponent(`Removed by ${actor} from the dashboard.`)}`, {
        method:'DELETE',
        headers:{ 'If-Match':`"${line.rowVersion ?? 1}"` },
      })
      await refresh()
      return true
    } catch {
      return false
    }
  }, [data.manifests, refresh])

  const savePickupBooking = useCallback(async (pickup: PickupBooking) => {
    const existing = data.pickupBookings.find((item) => item.id === pickup.id)
    const scheduledAt = new Date(`${pickup.pickupDate}T${pickup.pickupTime}:00`).toISOString()
    const base = {
      name:pickup.clientName,
      phone:pickup.clientPhone,
      email:pickup.clientEmail || null,
      address:pickup.pickupAddress,
      city:pickup.city,
      scheduledAt,
      goodsType:pickup.itemType === 'Fragile' ? 'Fragile' : 'NonFragile',
      contents:pickup.contents,
      handlingNote:pickup.itemNotes || null,
      expectedPieceCount:1,
      actualWeightKg:1,
      chargeableWeightKg:1,
      boxSizes:[],
    }
    try {
      if (existing) {
        await apiClient.request<PickupApi>(`/api/schedule/pickups/${pickup.id}`, {
          method:'PATCH',
          headers:{ 'If-Match':`"${existing.rowVersion ?? 1}"` },
          body:JSON.stringify({ ...base, reason:'Updated from the pickup schedule.' }),
        })
      } else {
        const paid = pickup.paymentStatus === 'Paid' ? pickup.amount : pickup.paymentStatus === 'Part paid'
          ? Math.max(0.01, pickup.amount / 2) : 0
        await apiClient.request<PickupApi>('/api/schedule/pickups', {
          method:'POST',
          headers:{ 'Idempotency-Key':crypto.randomUUID() },
          body:JSON.stringify({
            clientId:pickup.customerId || null,
            ...base,
            price:pickup.amount,
            payment:{
              state:pickup.paymentStatus === 'Part paid' ? 'PartPaid' : pickup.paymentStatus,
              amountPaid:paid,
              method:paid > 0 ? apiPaymentMethod(pickup.paymentMethod) : null,
              reference:paid > 0 && pickup.paymentMethod !== 'Cash' ? `PICKUP-${crypto.randomUUID()}` : null,
            },
          }),
        })
      }
      await refresh()
      return true
    } catch {
      return false
    }
  }, [data.pickupBookings, refresh])

  const setPickupBookingStatus = useCallback(async (id: string, status: PickupBooking['status'], actor: string) => {
    const pickup = data.pickupBookings.find((item) => item.id === id)
    if (!pickup) return false
    try {
      if (status === 'Cancelled') {
        await apiClient.request<PickupApi>(`/api/schedule/pickups/${id}/cancel`, {
          method:'POST',
          headers:{ 'If-Match':`"${pickup.rowVersion ?? 1}"` },
          body:JSON.stringify({ reason:`Cancelled by ${actor}.` }),
        })
      } else if (status === 'Collected') {
        await apiClient.request<PickupApi>(`/api/schedule/pickups/${id}/mark-collected`, {
          method:'POST',
          headers:{ 'If-Match':`"${pickup.rowVersion ?? 1}"` },
          body:JSON.stringify({ reason:`Collection confirmed by ${actor}.` }),
        })
      } else if (status === 'Driver assigned') {
        await apiClient.request<PickupApi>(`/api/schedule/pickups/${id}/assign-driver`, {
          method:'POST',
          headers:{ 'If-Match':`"${pickup.rowVersion ?? 1}"` },
          body:JSON.stringify({ driverUserId:null, team:pickup.assignedDriver || 'BiGSAM collection team', reason:`Assigned by ${actor}.` }),
        })
      }
      await refresh()
      return true
    } catch {
      return false
    }
  }, [data.pickupBookings, refresh])

  const removePickupBooking = useCallback(async (id: string, actor: string) => {
    const pickup = data.pickupBookings.find((item) => item.id === id)
    if (!pickup) return false
    try {
      await apiClient.request<void>(`/api/schedule/pickups/${id}?reason=${encodeURIComponent(`Removed by ${actor}.`)}`, {
        method:'DELETE',
        headers:{ 'If-Match':`"${pickup.rowVersion ?? 1}"` },
      })
      await refresh()
      return true
    } catch {
      return false
    }
  }, [data.pickupBookings, refresh])

  const createInvoice = useCallback(async (invoice: Invoice) => {
    if (invoice.invoiceType !== 'Credit note') return false
    try {
      await apiClient.request('/api/finance/credit-notes', {
        method:'POST',
        headers:{ 'Idempotency-Key':crypto.randomUUID() },
        body:JSON.stringify({
          clientId:invoice.customerId,
          originalInvoiceNumber:null,
          amount:invoice.amount,
          reason:invoice.notes || `Customer credit created for ${invoice.customer}.`,
        }),
      })
      await refresh()
      return true
    } catch {
      return false
    }
  }, [refresh])

  const updateInvoice = useCallback(async (id: string, input: InvoiceUpdateInput) => {
    try {
      await apiClient.request(`/api/finance/invoices/${id}`, {
        method:'PATCH',
        body:JSON.stringify({
          notes:input.notes || null,
          preferredPaymentMethod:apiPaymentMethod(input.paymentMethod),
          dueDate:input.dueDate || null,
          reason:input.editReason || null,
          lines:input.lineItems?.map((line) => ({
            description:line.description,
            quantity:line.quantity,
            unit:line.unit,
            unitPrice:line.unitPrice,
            taxRate:line.vatRate,
          })) ?? null,
        }),
      })
      await refresh()
      return true
    } catch {
      return false
    }
  }, [refresh])

  const createQuotation = useCallback(async (quotation: Quotation) => {
    try {
      await apiClient.request('/api/sales/quotations', {
        method:'POST',
        headers:{ 'Idempotency-Key':crypto.randomUUID() },
        body:JSON.stringify({
          customerId:quotation.customerId,
          route:quotation.route,
          validUntil:new Date(`${quotation.validUntil}T23:59:59`).toISOString(),
          note:quotation.note || null,
          initialStatus:quotation.status,
          serviceRouteId:quotation.serviceRouteId || null,
          destinationCountryCode:quotation.destinationCountry || null,
          discountAmount:quotation.discountAmount ?? 0,
          lines:quotation.lines.map((line) => ({
            description:line.description,
            quantity:line.quantity,
            unitPrice:line.unitPrice,
          })),
        }),
      })
      await refresh()
      return true
    } catch {
      return false
    }
  }, [refresh])

  const updateQuotation = useCallback(async (id: string, quotation: Quotation, reason: string) => {
    const current = data.quotations.find((item) => item.id === id)
    if (!current?.apiId) return false
    try {
      await apiClient.request(`/api/sales/quotations/${current.apiId}`, {
        method:'PUT',
        headers:{ 'If-Match':`"${current.rowVersion ?? 1}"` },
        body:JSON.stringify({
          route:quotation.route,
          serviceRouteId:quotation.serviceRouteId || null,
          destinationCountryCode:quotation.destinationCountry || null,
          validUntil:new Date(`${quotation.validUntil}T23:59:59`).toISOString(),
          note:quotation.note || null,
          discountAmount:quotation.discountAmount ?? 0,
          reason,
          lines:quotation.lines.map((line) => ({
            description:line.description,
            quantity:line.quantity,
            unitPrice:line.unitPrice,
          })),
        }),
      })
      await refresh()
      return true
    } catch {
      return false
    }
  }, [data.quotations, refresh])

  const setQuotationStatus = useCallback(async (id: string, status: Quotation['status'], actor: string) => {
    const quotation = data.quotations.find((item) => item.id === id)
    if (!quotation?.apiId) return false
    try {
      await apiClient.request(`/api/sales/quotations/${quotation.apiId}/status`, {
        method:'PATCH',
        headers:{ 'If-Match':`"${quotation.rowVersion ?? 1}"` },
        body:JSON.stringify({
          status:status === 'Cancelled' ? 'Rejected' : status,
          reason:status === 'Cancelled' ? `Cancelled by ${actor}.` : null,
        }),
      })
      await refresh()
      return true
    } catch {
      return false
    }
  }, [data.quotations, refresh])

  const convertQuotation = useCallback(async (
    id: string,
    _actor: string,
    manifestId: string,
    destinationCity?: string,
    deliveryAddress?: string,
    onwardCarrierName?: string,
    onwardTrackingReference?: string,
  ): Promise<MoneyRecordResult> => {
    const quotation = data.quotations.find((item) => item.id === id)
    if (!quotation?.apiId)
      return { ok:false, message:'Quotation not found.' }
    if (!manifestId)
      return { ok:false, message:'Choose the dated country-route manifest before converting this quotation.' }
    const mutationBranch = data.serviceRoutes.find((item) =>
      item.id === quotation.serviceRouteId)?.origin ??
      branchIdFromText(quotation.branch) ?? branch
    apiClient.setActiveBranch(mutationBranch)
    try {
      const converted = await apiClient.request<{
        invoiceNumber:string
        shipmentId:string
      }>(`/api/sales/quotations/${quotation.apiId}/convert-to-invoice`, {
        method:'POST',
        headers:{
          'If-Match':`"${quotation.rowVersion ?? 1}"`,
          'Idempotency-Key':crypto.randomUUID(),
        },
        body:JSON.stringify({
          manifestId,
          preferredPaymentMethod:'BankTransfer',
          destinationCityOrState:destinationCity?.trim() || null,
          deliveryAddress:deliveryAddress?.trim() || null,
          onwardCarrierName:onwardCarrierName?.trim() || null,
          onwardTrackingReference:onwardTrackingReference?.trim() || null,
        }),
      })
      await refresh()
      return {
        ok:true,
        message:`${quotation.id} became ${converted.invoiceNumber}; that number now identifies both the invoice and shipment.`,
        resourceId:converted.invoiceNumber,
      }
    } catch (error) {
      return { ok:false, message:apiErrorMessage(error) }
    } finally {
      apiClient.setActiveBranch(branch)
    }
  }, [branch, data.quotations, refresh])

  const recordPayment = useCallback(async (input: RecordPaymentInput): Promise<MoneyRecordResult> => {
    const invoice = data.invoices.find((item) => item.id === input.invoiceId)
    if (!invoice) return { ok:false, message:'Invoice not found.' }
    try {
      await apiClient.request(`/api/finance/invoices/${invoice.id}/payments`, {
        method:'POST',
        headers:{ 'Idempotency-Key':crypto.randomUUID() },
        body:JSON.stringify({
          reference:input.reference,
          amount:input.amount,
          method:apiPaymentMethod(input.paymentMethod),
          paidAt:new Date().toISOString(),
          notes:invoice.lineItems?.map((line) => line.description).filter(Boolean).join('; ') ||
            `Payment for ${invoice.id}`,
          bankAccountId:null,
        }),
      })
      await refresh()
      return { ok:true, message:`Payment and receipt were recorded for ${invoice.id}.` }
    } catch (error) {
      return { ok:false, message:apiErrorMessage(error) }
    }
  }, [data.invoices, refresh])

  const recordPurchase = useCallback(async (input: RecordPurchaseInput): Promise<MoneyRecordResult> => {
    try {
      const purchase = await apiClient.request<{ id:string; purchaseNumber:string }>('/api/purchasing/purchases', {
        method:'POST',
        body:JSON.stringify({
          supplierId:null,
          vendorName:input.counterparty,
          type:input.category === 'Purchase' ? 'GoodsInput' : 'Service',
          category:input.category === 'Purchase' ? 'Supplies' : 'Other',
          branchCode:branchCode(input.branch),
          purchaseDate:new Date().toISOString(),
          dueDate:null,
          currency:input.currency,
          description:input.description,
          supplierReference:input.reference,
          lines:[{ description:input.description, quantity:1, unitPrice:input.amount, taxRate:0, inventoryItemId:null }],
        }),
      })
      await apiClient.request(`/api/purchasing/purchases/${purchase.id}/submit`, { method:'POST', body:'{}' })
      await apiClient.request(`/api/purchasing/purchases/${purchase.id}/decision`, {
        method:'PATCH',
        body:JSON.stringify({
          status:'Approved',
          reason:`Approved for immediate payment by ${input.actor}.`,
        }),
      })
      await apiClient.request(`/api/purchasing/purchases/${purchase.id}/payouts`, {
        method:'POST',
        headers:{ 'Idempotency-Key':crypto.randomUUID() },
        body:JSON.stringify({
          reference:input.reference || purchase.purchaseNumber,
          amount:input.amount,
          currency:input.currency,
          method:apiPaymentMethod(input.paymentMethod),
          bankAccountId:null,
          paidAt:new Date().toISOString(),
          notes:`${input.description} · recorded by ${input.actor}.`,
        }),
      })
      await refresh()
      return { ok:true, message:`${purchase.purchaseNumber} was approved, paid and posted to the company accounts.` }
    } catch (error) {
      return { ok:false, message:apiErrorMessage(error) }
    }
  }, [refresh])

  const recordInflow = useCallback(async (input: RecordInflowInput): Promise<MoneyRecordResult> => {
    try {
      await apiClient.request('/api/finance/inflows', {
        method:'POST',
        headers:{ 'Idempotency-Key':crypto.randomUUID() },
        body:JSON.stringify({
          counterparty:input.counterparty,
          amount:input.amount,
          currency:input.currency,
          method:apiPaymentMethod(input.paymentMethod),
          reference:input.reference,
          description:input.description,
          type:input.category === 'Other income' ? 'OtherIncome'
            : input.category === 'Capital introduced' ? 'CapitalIntroduced'
              : input.category === 'Loan received' ? 'LoanReceived' : 'Adjustment',
          occurredAt:new Date().toISOString(),
          freightClassification:input.freightMode,
        }),
      })
      await refresh()
      return { ok:true, message:'The incoming transaction and accounting entry were posted.' }
    } catch (error) {
      return { ok:false, message:apiErrorMessage(error) }
    }
  }, [refresh])

  const voidReceipt = useCallback(async (receiptNumber: string, reason: string): Promise<MoneyRecordResult> => {
    try {
      await apiClient.request(`/api/finance/receipts/${receiptNumber}/void`, {
        method:'POST',
        headers:{ 'Idempotency-Key':crypto.randomUUID() },
        body:JSON.stringify({ reason }),
      })
      await refresh()
      return { ok:true, message:`${receiptNumber} was voided with a reversing transaction.` }
    } catch (error) {
      return { ok:false, message:apiErrorMessage(error) }
    }
  }, [refresh])

  const correctReceipt = useCallback(async (
    receiptNumber: string, input: CorrectReceiptInput,
  ): Promise<MoneyRecordResult> => {
    try {
      await apiClient.request(`/api/finance/receipts/${receiptNumber}/correct`, {
        method:'POST',
        body:JSON.stringify({
          amount:input.amount,
          method:apiPaymentMethod(input.paymentMethod),
          paidAt:new Date().toISOString(),
          reference:input.reference || null,
          description:input.description || null,
          reason:input.reason,
          bankAccountId:null,
        }),
      })
      await refresh()
      return { ok:true, message:`A replacement receipt was created for ${receiptNumber}.` }
    } catch (error) {
      return { ok:false, message:apiErrorMessage(error) }
    }
  }, [refresh])

  const saveServicePrice = useCallback(async (item: ServicePriceItem) => {
    const existing = data.servicePriceItems.find((value) => value.id === item.id)
    const body = JSON.stringify({
      code:item.code,
      currency:item.currency,
      serviceCode:item.serviceCode || item.code,
      category:item.category,
      group:item.group || item.category,
      name:item.name,
      description:item.description,
      serviceArea:item.route || 'All routes',
      destinationCountryCodes:item.destinationCountryCodes || '',
      destinationZone:item.destinationZone || '',
      method:item.method || 'Other',
      unit:item.unit,
      priceKind:item.priceKind || 'Fixed',
      lowerPrice:item.price,
      upperPrice:item.priceKind === 'Range' ? item.upperPrice ?? item.price : null,
      handlingFee:item.handlingFee ?? 0,
      documentationFee:item.documentationFee ?? 0,
      minimumCharge:item.minimumCharge ? Number(item.minimumCharge) : null,
      minimumQuantity:item.minimumQuantity ?? null,
      maximumQuantity:item.maximumQuantity ?? null,
      dispatchSchedule:item.schedule || null,
      estimatedDelivery:item.deliveryTime || null,
      isPublic:item.isPublic ?? true,
      displayOrder:item.displayOrder ?? 0,
      reason:'Saved from the dashboard pricing catalogue.',
    })
    if (existing) {
      await apiClient.request(`/api/sales/shipping-prices/${item.id}`, {
        method:'PATCH',
        headers:{ 'If-Match':`"${existing.rowVersion ?? 1}"` },
        body,
      })
    } else {
      await apiClient.request('/api/sales/shipping-prices', {
        method:'POST',
        headers:{ 'Idempotency-Key':crypto.randomUUID() },
        body,
      })
    }
    await refresh()
  }, [data.servicePriceItems, refresh])

  const setServicePriceStatus = useCallback(async (id: string, status: ServicePriceItem['status'], actor: string) => {
    const item = data.servicePriceItems.find((value) => value.id === id)
    if (!item) return
    await apiClient.request(`/api/sales/shipping-prices/${id}/${status === 'Active' ? 'activate' : 'deactivate'}`, {
      method:'POST',
      headers:{ 'If-Match':`"${item.rowVersion ?? 1}"` },
      body:JSON.stringify({ reason:`Changed by ${actor} from the dashboard.` }),
    })
    await refresh()
  }, [data.servicePriceItems, refresh])

  const createStaffMember = useCallback(async (input: StaffCreateInput): Promise<StaffResult> => {
    try {
      const role = input.role.replace(/\s+/g, '')
      const branchValue = branchCode(input.branch)
      const staff = await apiClient.request<StaffApi>('/api/admin/staff', {
        method:'POST',
        body:JSON.stringify({
          fullName:input.name,
          email:input.email,
          temporaryPassword:input.temporaryPassword,
          role,
          employeeNumber:input.employeeNumber,
          jobTitle:input.jobTitle || input.role,
          department:input.department,
          branchCode:branchValue,
          hireDate:new Date().toISOString(),
        }),
      })
      await refresh()
      return { ok:true, message:`${staff.fullName} was created and must change the temporary password at first sign-in.`, staff:mapStaff(staff) }
    } catch (error) {
      return { ok:false, message:apiErrorMessage(error), existingId:possibleExistingId(error) }
    }
  }, [refresh])

  const staffLifecycle = useCallback(async (
    id: string,
    action: 'suspend' | 'reactivate' | 'archive',
    reason: string,
  ): Promise<StaffResult> => {
    try {
      const apiUserId = data.staffMembers.find((staff) => staff.id === id)?.apiUserId ?? id
      const path = action === 'archive'
        ? `/api/admin/staff/${apiUserId}/archive?reason=${encodeURIComponent(reason)}`
        : `/api/admin/staff/${apiUserId}/${action}`
      await apiClient.request(path, {
        method:'POST',
        body:action === 'archive' ? undefined : JSON.stringify({ reason }),
      })
      await refresh()
      return { ok:true, message:`Staff access was ${action === 'archive' ? 'archived' : `${action}d`}.` }
    } catch (error) {
      return { ok:false, message:apiErrorMessage(error) }
    }
  }, [data.staffMembers, refresh])

  const reportCargoIssue = useCallback(async (issue: CargoIssue) => {
    const shipment = data.customerShipments.find((item) => item.id === issue.trackingNumber)
      ?? data.customerShipments.find((item) => item.id === issue.shipmentId)
    const manifest = data.manifests.find((item) => item.id === issue.shipmentId)
    await apiClient.request('/api/operations/item-issues', {
      method:'POST',
      headers:{ 'Idempotency-Key':crypto.randomUUID() },
      body:JSON.stringify({
        type:issue.type.replace(/\s+/g, ''),
        severity:issue.severity === 'Urgent' ? 'Critical' : issue.severity,
        invoiceNumber:shipment?.id || null,
        manifestId:manifest?.id || null,
        manifestLineId:null,
        expectedDetails:`Expected ${issue.expectedPieces} pieces at ${issue.expectedLocation}.`,
        foundDetails:`Found ${issue.foundPieces} pieces at ${issue.currentLocation}.`,
        lastSeenPlace:issue.lastSeenLocation,
        lastSeenAt:new Date().toISOString(),
        internalNote:issue.note,
        customerVisible:issue.clientVisible,
      }),
    })
    await refresh()
  }, [data.customerShipments, data.manifests, refresh])

  const updateCargoIssue = useCallback(async (id: string, input: CargoIssueUpdateInput) => {
    const issue = data.cargoIssues.find((value) => value.id === id)
    if (!issue) return
    const state = input.status === 'Searching' ? 'Investigating' : input.status === 'Found · checking' ? 'OnHold' : 'Open'
    await apiClient.request(`/api/operations/item-issues/${id}`, {
      method:'PATCH',
      headers:{ 'If-Match':`"${issue.rowVersion ?? 1}"` },
      body:JSON.stringify({
        type:issue.type.replace(/\s+/g, ''),
        severity:issue.severity === 'Urgent' ? 'Critical' : issue.severity,
        state,
        expectedDetails:`Expected ${issue.expectedPieces} pieces at ${issue.expectedLocation}.`,
        foundDetails:`Found ${issue.foundPieces} pieces at ${input.location}.`,
        lastSeenPlace:input.location,
        lastSeenAt:new Date().toISOString(),
        internalNote:input.note,
        customerVisible:issue.clientVisible,
        reason:input.action,
      }),
    })
    await refresh()
  }, [data.cargoIssues, refresh])

  const resolveCargoIssue = useCallback(async (id: string, resolution: string) => {
    const issue = data.cargoIssues.find((value) => value.id === id)
    if (!issue) return
    await apiClient.request(`/api/operations/item-issues/${id}/resolve`, {
      method:'POST',
      headers:{ 'If-Match':`"${issue.rowVersion ?? 1}"` },
      body:JSON.stringify({ confirmation:'RESOLVE', resolution }),
    })
    await refresh()
  }, [data.cargoIssues, refresh])

  const publishShipmentUpdate = useCallback(async (_input: PublishUpdateInput) => {
    throw new Error('Public tracking updates are managed from the manifest tracking screen.')
  }, [])

  const value = useMemo<OperationsValue>(() => ({
    ...data,
    history:[] as ClientHistoryItem[],
    cargoAllocations:[] as CargoAllocation[],
    legacyImportBatches:data.legacyImportBatches,
    nextInvoiceId:'Generated on save',
    unreadCount:data.notifications.filter((item) => !item.read).length,
    markRead,
    markAllRead,
    publishShipmentUpdate,
    saveManifest,
    removeManifestLine,
    savePickupBooking,
    removePickupBooking,
    createCustomerShipment,
    updateCustomerShipment,
    setPickupBookingStatus,
    createCustomer,
    createInvoice,
    updateInvoice,
    createQuotation,
    updateQuotation,
    setQuotationStatus,
    convertQuotation,
    recordPayment,
    recordInflow,
    recordPurchase,
    voidReceipt,
    correctReceipt,
    saveServicePrice,
    setServicePriceStatus,
    createStaffMember,
    suspendStaffMember:(id, reason) => staffLifecycle(id, 'suspend', reason),
    reactivateStaffMember:(id) => staffLifecycle(id, 'reactivate', 'Reactivated by administrator.'),
    archiveStaffMember:(id, reason) => staffLifecycle(id, 'archive', reason),
    saveCargoAllocation:async () => {
      throw new Error('Attach customer shipments directly to a manifest instead of using a separate allocation record.')
    },
    importLegacyRecords:async (_records, fileName, _actor, file) => {
      if (!file) return { ok:false, message:'Choose the original Excel or CSV file before importing.' }
      try {
        const upload = new FormData()
        upload.append('file', file, fileName)
        const preview = await apiClient.request<{
          batch:{ id:string; fileName:string; status:string; totalRows:number; validRows:number; duplicateRows:number; errorRows:number; createdAt:string }
        }>('/api/imports/preview', { method:'POST', body:upload })
        if (preview.batch.errorRows > 0) {
          return {
            ok:false,
            message:`Preview found ${preview.batch.errorRows} invalid row(s). Nothing was imported. Correct those rows, then upload the file again.`,
          }
        }
        const committed = await apiClient.request<{
          batchId:string
          status:string
          importedRows:number
          skippedRows:number
          errorRows:number
        }>(`/api/imports/${preview.batch.id}/commit`, { method:'POST', body:'{}' })
        await refresh()
        return {
          ok:committed.errorRows === 0,
          message:`Imported ${committed.importedRows} row(s); ${committed.skippedRows} duplicate row(s) were safely skipped.`,
          batch:{
            id:committed.batchId,
            fileName:preview.batch.fileName,
            importedAt:dateLabel(new Date().toISOString(), true),
            importedBy:'Current administrator',
            totalRows:preview.batch.totalRows,
            createdClients:0,
            createdInvoices:committed.importedRows,
            skipped:committed.skippedRows,
            status:'Completed',
          },
        }
      } catch (error) {
        return { ok:false, message:apiErrorMessage(error) }
      }
    },
    reportCargoIssue,
    updateCargoIssue,
    resolveCargoIssue,
    recordOperationAudit:() => { /* Every live API mutation is audited by the server. */ },
  }), [
    createCustomer,
    createCustomerShipment,
    createInvoice,
    createQuotation,
    convertQuotation,
    correctReceipt,
    createStaffMember,
    data,
    markAllRead,
    markRead,
    publishShipmentUpdate,
    recordInflow,
    recordPayment,
    recordPurchase,
    removeManifestLine,
    removePickupBooking,
    reportCargoIssue,
    resolveCargoIssue,
    saveManifest,
    savePickupBooking,
    saveServicePrice,
    setPickupBookingStatus,
    setQuotationStatus,
    setServicePriceStatus,
    staffLifecycle,
    updateCargoIssue,
    updateCustomerShipment,
    updateInvoice,
    updateQuotation,
    voidReceipt,
  ])

  return <OperationsContext.Provider value={value}>{children}</OperationsContext.Provider>
}
