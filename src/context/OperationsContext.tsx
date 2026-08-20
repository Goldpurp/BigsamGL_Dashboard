import { createContext, useContext } from 'react'
import type { ServiceRouteOption } from '../data/service-routes'
import type {
  AirPackageMeasurement,
  AppNotification,
  AuditEvent,
  CargoAllocation,
  CargoIssue,
  CargoIssueStatus,
  ClientHistoryItem,
  Currency,
  Customer,
  CustomerShipment,
  FinancialTransaction,
  Invoice,
  LegacyImportBatch,
  LegacyImportRecord,
  LegacyImportResult,
  Manifest,
  PaymentMethod,
  PickupBooking,
  PickupBookingStatus,
  Quotation,
  QuotationStatus,
  Receipt,
  SeaCargoEntry,
  ServicePriceItem,
  Shipment,
  ShipmentExtraCharge,
  ShipmentStatus,
  StaffMember,
  TransactionCategory,
} from '../types'
import type { PurchaseVatTreatment } from '../lib/purchase-vat'

export interface PublishUpdateInput { shipmentId: string; status: ShipmentStatus; location: string; note: string; customerVisible: boolean; actor: string }
export interface CreateCustomerInput {
  name: string
  phone: string
  email?: string
  branch: string
  currency: Currency
  manager: string
  duplicateReviewId?: string
  duplicateReviewReason?: string
  referredByClientId?: string
}
export interface CustomerCreateResult { ok: boolean; customer?: Customer; existingId?: string }
export interface ShipmentCustomerInput extends CreateCustomerInput { id?: string }
export interface ClientDuplicateCandidate {
  customerId: string
  fullName: string
  email?: string
  phone: string
  matchingFields: string[]
  similarityScore: number
  isExact: boolean
}
export interface ClientDuplicateReview {
  reviewId: string
  hasExactConflict: boolean
  matches: ClientDuplicateCandidate[]
}
export interface OperationDuplicateReview {
  reviewId: string
  conflictingOperationId?: string
  conflictingReference?: string
  conflictingUserName?: string
  summary?: string
  queued: boolean
  retryAfterSeconds?: number
}
export interface CustomerShipmentCreateResult {
  ok: boolean
  message: string
  customer?: Customer
  existingId?: string
  duplicateReview?: ClientDuplicateReview
  operationReview?: OperationDuplicateReview
  resourceId?: string
}
export interface CustomerShipmentUpdateInput {
  receiverName: string
  destinationCountry: string
  destinationCity: string
  deliveryCity?: string
  deliveryAddress?: string
  onwardCarrierName?: string
  onwardTrackingReference?: string
  handoverMethod: 'Pickup' | 'Delivery'
  goodsType: 'Fragile' | 'Non-fragile' | 'Mixed'
  description: string
  contents?: string
  pieces: number
  confirmation?: string
  pricing?: {
    method: 'Weight' | 'Box sizes and items'
    serviceCode?: string
    discountAmount: number
    airPackages?: AirPackageMeasurement[]
    seaEntries?: SeaCargoEntry[]
    extraCharges?: ShipmentExtraCharge[]
    appliedBasePrice?: number
    appliedPriceReason?: string
    actualWeightKg?: number
    chargeableWeightKg?: number
  }
  invoiceDueDate?: string
  paymentMethod?: PaymentMethod
  manifestId?: string
  reason: string
  actor: string
}
export interface CargoIssueUpdateInput { status: CargoIssueStatus; location: string; note: string; actor: string; action: string }
export type InvoiceUpdateInput = Pick<Invoice, 'invoiceType' | 'amount' | 'balance' | 'due' | 'status' | 'paymentStatus' | 'paymentMethod' | 'paymentReference'>
  & Partial<Pick<Invoice, 'dueDate' | 'customerContactName' | 'customerPhone' | 'notes' | 'lineItems'>>
  & { editReason?: string }
export interface RecordPaymentInput { invoiceId: string; amount: number; paymentMethod: PaymentMethod; reference?: string; actor: string; operationReviewId?: string }
export interface CorrectReceiptInput { amount: number; paymentMethod: PaymentMethod; reference?: string; description?: string; reason: string; actor: string }
export interface RecordPurchaseInput { counterparty: string; vendorPhone?: string; amount: number; vatRate?: number; vatTreatment?: PurchaseVatTreatment; receiptFile?: File; currency: Currency; branch: string; purchaseDate: string; paymentMethod: PaymentMethod; reference: string; description: string; category: Extract<TransactionCategory, 'Purchase' | 'Expense'>; purchaseKind: 'Goods' | 'Service' | 'Running cost'; freightMode: 'Air' | 'Sea' | 'Other'; actor: string; allowPotentialDuplicate?: boolean; duplicateReason?: string; operationReviewId?: string }
export interface RecordInflowInput { counterparty: string; amount: number; currency: Currency; branch: string; paymentMethod: PaymentMethod; reference: string; description: string; category: Extract<TransactionCategory, 'Other income' | 'Capital introduced' | 'Loan received' | 'Adjustment'>; freightMode: 'Air' | 'Sea' | 'Other'; actor: string; operationReviewId?: string }
export interface OperationAuditInput { actor: string; action: string; entity: string; entityId: string; branch: string; tone?: AuditEvent['tone'] }
export interface MoneyRecordResult { ok: boolean; message: string; code?: string; duplicateReference?: string; operationReview?: OperationDuplicateReview; resourceId?: string; receipt?: Receipt; transaction?: FinancialTransaction }
export interface PickupSaveResult { ok: boolean; message: string; code?: string }
export interface PickupSaveOptions { allowPotentialDuplicate?: boolean }
export interface StaffCreateInput { name: string; email: string; role: string; branch: string; actor: string; temporaryPassword?: string; jobTitle?: string }
export interface StaffResult { ok: boolean; message: string; staff?: StaffMember; existingId?: string }

export interface OperationsValue {
  shipments: Shipment[]
  notifications: AppNotification[]
  history: ClientHistoryItem[]
  manifests: Manifest[]
  pickupBookings: PickupBooking[]
  customerShipments: CustomerShipment[]
  customers: Customer[]
  invoices: Invoice[]
  quotations: Quotation[]
  cargoIssues: CargoIssue[]
  cargoAllocations: CargoAllocation[]
  legacyImportBatches: LegacyImportBatch[]
  transactions: FinancialTransaction[]
  receipts: Receipt[]
  servicePriceItems: ServicePriceItem[]
  serviceRoutes: ServiceRouteOption[]
  staffMembers: StaffMember[]
  auditEvents: AuditEvent[]
  nextInvoiceId: string
  unreadCount: number
  refreshOperations: () => Promise<void>
  markRead: (id: string) => Promise<void>
  markAllRead: () => Promise<void>
  publishShipmentUpdate: (input: PublishUpdateInput) => Promise<void>
  saveManifest: (manifest: Manifest) => Promise<void>
  updateManifestExpectedArrival: (manifestId: string, rowVersion: number, expectedArrivalDate: string, reason: string) => Promise<void>
  removeManifestLine: (manifestId: string, lineId: string, actor: string) => Promise<boolean>
  savePickupBooking: (pickup: PickupBooking, options?: PickupSaveOptions) => Promise<PickupSaveResult>
  removePickupBooking: (id: string, actor: string, reason?: string) => Promise<boolean>
  createCustomerShipment: (shipment: CustomerShipment, invoice: Invoice, customerInput: ShipmentCustomerInput, actor?: string, operationReviewId?: string) => Promise<CustomerShipmentCreateResult>
  updateCustomerShipment: (id: string, input: CustomerShipmentUpdateInput) => Promise<MoneyRecordResult>
  setPickupBookingStatus: (id: string, status: PickupBookingStatus, actor: string, reason?: string) => Promise<boolean>
  createCustomer: (input: CreateCustomerInput) => Promise<CustomerCreateResult>
  createInvoice: (invoice: Invoice, actor?: string) => Promise<boolean>
  updateInvoice: (id: string, input: InvoiceUpdateInput, actor: string) => Promise<boolean>
  createQuotation: (quotation: Quotation, actor?: string) => Promise<boolean>
  updateQuotation: (id: string, quotation: Quotation, reason: string, actor: string) => Promise<boolean>
  setQuotationStatus: (id: string, status: QuotationStatus, actor: string) => Promise<boolean>
  convertQuotation: (id: string, actor: string, manifestId?: string, destinationCity?: string, deliveryAddress?: string, onwardCarrierName?: string, onwardTrackingReference?: string) => Promise<MoneyRecordResult>
  recordPayment: (input: RecordPaymentInput) => Promise<MoneyRecordResult>
  recordInflow: (input: RecordInflowInput) => Promise<MoneyRecordResult>
  recordPurchase: (input: RecordPurchaseInput) => Promise<MoneyRecordResult>
  voidReceipt: (receiptNumber: string, reason: string, actor: string) => Promise<MoneyRecordResult>
  correctReceipt: (receiptNumber: string, input: CorrectReceiptInput) => Promise<MoneyRecordResult>
  saveServicePrice: (item: ServicePriceItem) => Promise<void>
  setServicePriceStatus: (id: string, status: ServicePriceItem['status'], actor: string) => Promise<void>
  createStaffMember: (input: StaffCreateInput) => Promise<StaffResult>
  suspendStaffMember: (id: string, reason: string, actor: string) => Promise<StaffResult>
  reactivateStaffMember: (id: string, actor: string) => Promise<StaffResult>
  archiveStaffMember: (id: string, reason: string, actor: string) => Promise<StaffResult>
  saveCargoAllocation: (allocation: CargoAllocation) => Promise<void>
  importLegacyRecords: (records: LegacyImportRecord[], fileName: string, actor: string, file?: File) => Promise<LegacyImportResult>
  reportCargoIssue: (issue: CargoIssue) => Promise<void>
  updateCargoIssue: (id: string, input: CargoIssueUpdateInput) => Promise<void>
  resolveCargoIssue: (id: string, resolution: string, location: string, actor: string) => Promise<void>
  recordOperationAudit: (input: OperationAuditInput) => void
}

export const OperationsContext = createContext<OperationsValue | null>(null)

export function useOperations() {
  const context = useContext(OperationsContext)
  if (!context) throw new Error('useOperations must be used inside OperationsProvider')
  return context
}
