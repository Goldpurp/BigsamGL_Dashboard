import type { LucideIcon } from 'lucide-react'

export type Currency = 'GBP' | 'NGN' | 'USD' | 'EUR' | 'CNY'
export type BranchId = 'all' | 'manchester' | 'lagos' | 'guangzhou'
export type Tone = 'green' | 'amber' | 'blue' | 'red' | 'slate' | 'violet'
export type UserRole = 'MD' | 'Manager' | 'Supervisor' | 'Secretary' | 'LogisticsTeam'

export interface NavItem {
  label: string
  path: string
  icon: LucideIcon
  children?: { label: string; path: string }[]
  roles?: UserRole[]
}

export interface Metric {
  label: string
  value: string
  change: string
  trend: 'up' | 'down' | 'neutral'
  detail: string
  tone: Tone
  path: string
  icon: LucideIcon
}

export type CustomerShipmentPaymentStatus = 'Paid' | 'Unpaid' | 'Partial'
export type CustomerShipmentStatus = 'New' | 'At hub' | 'Ready to send' | 'On the way' | 'Arrived' | 'Delivered' | 'Cancelled'
export type ShipmentPricingMethod = 'Weight' | 'Box sizes and items'

export interface AirPackageMeasurement {
  id: string
  description: string
  actualWeightKg: number
  lengthCm: number
  widthCm: number
  heightCm: number
  volumetricWeightKg: number
  chargeableWeightKg: number
  quantity: number
  /** Discount applied to this package row before the final shipment discount. */
  discountAmount?: number
}

export type SeaCargoSize = 'Extra small' | 'Small' | 'Medium' | 'Large' | 'Extra large' | 'Other'

export interface SeaCargoEntry {
  id: string
  size: SeaCargoSize
  quantity: number
  amount: number
  description?: string
  cataloguePriceId?: string
  /** Discount applied to this Sea row before the final shipment discount. */
  discountAmount?: number
  /** Exact API classification used to distinguish box-only, item-only and mixed Sea pricing. */
  chargeType?: 'BoxSize' | 'Item'
}

export interface ShipmentExtraCharge {
  id: string
  description: string
  quantity: number
  unitPrice: number
  /** Discount applied to this charge row before the final shipment discount. */
  discountAmount?: number
}

export interface CustomerShipment {
  /** Protected BGL…INV number. The same number identifies the shipment and invoice. */
  id: string
  invoiceId?: string
  invoiceNumber?: string
  hasInvoice?: boolean
  rowVersion?: number
  serviceCode?: string
  clientId?: string
  clientNumber?: string
  customer: string
  initials: string
  route: string
  service: 'Air freight' | 'Sea freight' | 'Road freight'
  pieces: number
  weight: string
  amount: number
  /** Approved reduction applied before credits and payments. */
  discountAmount?: number
  amountPaid: number
  /** Credit-note value used on this shipment. This is not cash received. */
  creditApplied?: number
  /** Credit notes consumed, in the order they were applied. */
  creditNoteIds?: string[]
  paymentStatus: CustomerShipmentPaymentStatus
  currency: Currency
  status: CustomerShipmentStatus
  departure: string
  branch: string
  /** Immutable API creation timestamp used for permanent-ledger ordering. */
  createdTimestamp?: string
  createdAt: string
  lastUpdate: string
  description?: string
  contents?: string
  goodsType?: 'Fragile' | 'Non-fragile' | 'Mixed'
  customerPhone?: string
  customerEmail?: string
  receiver?: { name: string }
  pricingMethod?: ShipmentPricingMethod
  actualWeightKg?: number
  chargeableWeightKg?: number
  airPackages?: AirPackageMeasurement[]
  seaEntries?: SeaCargoEntry[]
  /** Manually added invoice charges that were not available in the managed price catalogue. */
  extraCharges?: ShipmentExtraCharge[]
  boxes?: Array<{ size: SeaCargoSize; quantity: number }>
  catalogueSelections?: Array<{
    cataloguePriceId: string
    code: string
    name: string
    unit: string
    quantity: number
    unitPrice: number
    appliedUnitPrice?: number
    discountAmount?: number
  }>
  appliedBasePrice?: number
  appliedPriceReason?: string
  invoiceDueDate?: string
  /** Accepted quotation used to start this shipment, when applicable. */
  sourceQuotationId?: string
  sourceQuotationApiId?: string
  /** Dated country-route manifest selected while this shipment and invoice were created. */
  manifestId?: string
  /** API-owned route variant that supplies destination coverage, currency and prices. */
  serviceRouteId?: string
  handoverMethod?: 'Pickup' | 'Delivery'
  paymentMethod?: PaymentMethod
  city?: string
  /** Optional final-delivery city, stored separately from the required state/province. */
  deliveryCity?: string
  deliveryAddress?: string
  onwardCarrierName?: string
  onwardTrackingReference?: string
  originHub?: string
  destinationCountry?: string
}

/** Kept as a compatibility alias while older reports are moved to shipment wording. */
export type Booking = CustomerShipment

export type PickupBookingStatus = 'Booked' | 'Collected' | 'Cancelled'
export type PickupPaymentStatus = 'Unpaid' | 'Part paid' | 'Paid'

export interface PickupBooking {
  /** Database identifier used only for API mutations. */
  apiId?: string
  id: string
  rowVersion?: number
  customerId?: string
  clientName: string
  clientPhone: string
  clientEmail: string
  pickupAddress: string
  city: string
  itemType: 'Fragile' | 'Non-fragile' | 'Mixed'
  contents: string
  itemNotes?: string
  pickupDate: string
  pickupTime: string
  branch: 'Manchester' | 'Lagos' | 'Guangzhou'
  amount: number
  currency: Currency
  paymentMethod: PaymentMethod
  paymentStatus: PickupPaymentStatus
  status: PickupBookingStatus
  createdAt: string
  createdBy: string
  updatedAt?: string
  updatedBy?: string
}

export interface Customer {
  id: string
  clientNumber?: string
  name: string
  company: string
  initials: string
  email: string
  phone: string
  branch: string
  shipments: number
  balance: number
  currency: Currency
  manager: string
  joined: string
  lastPatronage: string
  totalSpend: number
  referralCount: number
  loyaltyPoints: number
  referredByCustomerId?: string
  referredByName?: string
  referredByClientNumber?: string
}

export interface ClientIdentityDraft {
  name: string
  phone: string
  email: string
  invoiceNumber?: string
  clientNumber?: string
}

export interface ClientMatch {
  customer: Customer
  exactFields: Array<'name' | 'phone' | 'email' | 'invoice number' | 'client number'>
  possibleFields: Array<'name' | 'phone' | 'email'>
  score: number
}

export type ShipmentStatus = 'Incoming' | 'Pickup booked' | 'In warehouse' | 'Ready to leave' | 'On the move' | 'Delayed' | 'Delivered'

export interface ReceiverDetails {
  name: string
  phone: string
  email: string
  deliveryType: 'Home delivery' | 'Hub pickup'
  address?: string
  invoiceNumber: string
}

export interface ShipmentMilestone {
  id: string
  status: string
  location: string
  note: string
  timestamp: string
  customerVisible: boolean
  editedBy: string
}

export interface Shipment {
  id: string
  batch: string
  trackingNumber: string
  route: string
  mode: 'Air' | 'Sea' | 'Road'
  status: ShipmentStatus
  pieces: number
  weight: string
  location: string
  eta: string
  clientIds: string[]
  receiver: ReceiverDetails
  milestones: ShipmentMilestone[]
  carrier?: CarrierBinding
}

export type CargoIssueType = 'Piece mismatch' | 'Client item mismatch' | 'Physical misplacement' | 'Damage'
export type CargoIssueStatus = 'Open' | 'Searching' | 'Found · checking' | 'Resolved'

export interface CargoIssueEvent {
  id: string
  action: string
  detail: string
  location: string
  timestamp: string
  actor: string
}

export interface CargoIssue {
  /** Database identifier used only when calling the API. Never display this value. */
  apiId?: string
  /** Staff-facing issue number. */
  id: string
  rowVersion?: number
  type: CargoIssueType
  status: CargoIssueStatus
  severity: 'Low' | 'Medium' | 'High' | 'Urgent'
  shipmentId: string
  trackingNumber: string
  /** Optional invoice link used when an older API instance cannot resolve the shipment GUID yet. */
  invoiceNumber?: string
  clientId?: string
  clientName: string
  expectedPieces: number
  foundPieces: number
  expectedLocation: string
  currentLocation: string
  lastSeenLocation: string
  owner: string
  note: string
  clientVisible: boolean
  openedAt: string
  resolvedAt?: string
  resolution?: string
  events: CargoIssueEvent[]
}

export interface CarrierBinding {
  provider: 'MSC' | 'Manual'
  externalTrackingNumber: string
  containerNumber?: string
  billOfLading?: string
  lastSync: string
  sourceStatus: string
  isMock: boolean
}

export interface ExternalCarrierUpdate {
  provider: string
  externalTrackingNumber: string
  externalEventId: string
  status: ShipmentStatus
  title: string
  description: string
  location: string
  occurredAt: string
  estimatedDeliveryAt: string
  referenceType?: 'Container' | 'Bill of lading' | 'Booking'
  carrierName?: string
  vesselName?: string
  voyageNumber?: string
  origin?: string
  destination?: string
  progressPercent?: number
  publicTrackingToken?: string
  routeEvents?: Array<{
    id: string
    status: string
    location: string
    occurredAt: string
    transportMode: 'Truck' | 'Rail' | 'Vessel' | 'Terminal' | 'Air' | 'Unknown'
    vesselName?: string
    voyageNumber?: string
    customerVisible: boolean
  }>
  isException: boolean
  isMock: boolean
}

export interface ManifestLineItem {
  id: string
  rowVersion?: number
  markerCode: string
  trackingNumber: string
  clientName: string
  clientEmail?: string
  senderName: string
  clientPhone?: string
  receiverName?: string
  receiverPhone?: string
  receiverEmail?: string
  handoverMethod: 'Pickup' | 'Delivery'
  description: string
  contents?: string
  pieceCount: number
  verifiedWeightKg: number
  chargeableWeightKg?: number
  volumeCbm: number
  /** Compatibility alias for old imported records; new records use invoiceNumber here too. */
  shipmentNumber?: string
  invoiceNumber?: string
  amount?: number
  outstanding?: number
  currency?: Currency
  paymentType?: PaymentMethod
  chargeBasis?: 'Air kilograms' | 'Sea boxes & items' | 'Fixed items'
  chargeLines?: Array<{
    type: 'Air weight' | 'Sea box' | 'Sea item' | 'Fixed item'
    description: string
    boxSize?: string
    quantity: number
    unitPrice: number
    actualWeightKg?: number
    billableWeightKg?: number
    lineAmount: number
  }>
  deliveryAddress?: string
  deliveryCity?: string
  deliveryCategory?: 'HubCollection' | 'HubDelivery' | 'OnwardDelivery'
}

export interface Manifest {
  id: string
  rowVersion?: number
  operationalStatus: 'Pending' | 'Closed'
  trackingStatus: 'NotConnected' | 'Connected' | 'InTransit' | 'Delayed' | 'Arrived' | 'Delivered'
  serviceRouteId?: string
  batchId: string
  batchCode: string
  manifestNumber: string
  shipmentName: string
  shipmentBookingId: string
  manifestDate: string
  /** Expected destination arrival date. The API retains the legacy clearedDate key. */
  clearedDate?: string
  /** Timestamp of the first official Arrived movement published for this manifest. */
  actualArrivalAt?: string
  /** Comparison of the actual arrival date with the current expected arrival date. */
  arrivalPerformance?: 'Early' | 'On time' | 'Late'
  /** Signed calendar-day difference: negative is early, positive is late. */
  arrivalVarianceDays?: number
  /** True when the expected arrival date has passed without an Arrived movement. */
  isArrivalOverdue?: boolean
  mode: 'Air' | 'Sea'
  containerName?: string
  containerNumber?: string
  airwayBillNumber: string
  vesselName: string
  voyageNumber: string
  portOfLoading: string
  portOfDischarge: string
  scheduledReleaseDate: string
  createdAt: string
  createdBy: string
  updatedAt?: string
  updatedBy?: string
  capiumInvoiceNumber?: string
  capiumImportedAt?: string
  lineItems: ManifestLineItem[]
  totalAmount?: number
  totalOutstanding?: number
  totalItemsOrBoxes?: number
}

export interface CapiumInvoiceImport {
  invoiceNumber: string
  contactName: string
  invoiceDate: string
  dueDate: string
  currency: Currency
  currencyRate: number
  totalAmount: number
  balanceRemaining: number
  description: string
  isMock: boolean
}

export interface ExchangeRateSnapshot {
  base: Currency
  rates: Record<Currency, number>
  updatedAt: string
  source: string
  isMock: boolean
}

export interface AppNotification {
  id: string
  title: string
  message: string
  type: 'shipment' | 'approval' | 'sales' | 'security' | 'system'
  createdAt: string
  read: boolean
  urgent?: boolean
  path: string
}

export interface ClientHistoryItem {
  id: string
  customerId: string
  year: number
  date: string
  type: 'Shipment' | 'Invoice' | 'Payment' | 'Quote' | 'Loyalty' | 'Profile'
  title: string
  detail: string
  reference: string
}

export interface InvoiceLineItem {
  id: string
  description: string
  quantity: number
  unit: string
  unitPrice: number
  /** Discount applied to this invoice row before tax and invoice-wide discount. */
  discountAmount?: number
  vatRate: number
}

export interface Invoice {
  id: string
  rowVersion?: number
  /** Immutable API creation timestamp used for permanent-ledger ordering. */
  createdAt?: string
  customerId: string
  customer: string
  invoiceType: InvoiceType
  issued: string
  due: string
  /** ISO date retained for editable due-date controls; `due` remains the display label. */
  dueDate?: string
  amount: number
  discountAmount?: number
  balance: number
  /** Credit-note value used to reduce this sales invoice. This is not cash received. */
  creditApplied?: number
  /** Credit notes consumed, in the order they were applied. */
  creditNoteIds?: string[]
  currency: Currency
  status: 'Draft' | 'Issued' | 'Partially paid' | 'Paid' | 'Overdue' | 'Void'
  paymentStatus: InvoicePaymentStatus
  paymentMethod: PaymentMethod
  paymentReference?: string
  branch: string
  issuerBranch: string
  updatedAt: string
  customerContactName?: string
  customerEmail?: string
  customerPhone?: string
  customerReference?: string
  shipmentDescription?: string
  shipmentContents?: string
  shipmentQuantity?: number
  actualWeightKg?: number
  averageWeightKg?: number
  costWeightKg?: number
  destinationCity?: string
  deliveryAddress?: string
  paymentTerms?: string
  notes?: string
  referredByCustomerId?: string
  referredByName?: string
  loyaltyPointsAwarded?: number
  shipmentName?: string
  lineItems?: InvoiceLineItem[]
  legacySource?: string
}

export type InvoiceType = 'Sales invoice' | 'Credit note'
export type InvoicePaymentStatus = 'Unpaid' | 'Part paid' | 'Paid' | 'Overdue' | 'Credit available' | 'Credit part used' | 'Credit used'
export type PaymentMethod = 'Cash' | 'Card' | 'Bank transfer'

export type QuotationStatus = 'Draft' | 'Sent' | 'Accepted' | 'Expired' | 'Cancelled' | 'Converted'

export interface QuotationLine {
  id: string
  description: string
  /** The operational row represented by this quotation line. */
  entryKind?: 'AirPackage' | 'SeaEntry' | 'Charge'
  quantity: number
  unitPrice: number
  /** Discount applied to this quotation row before the quotation-wide discount. */
  discountAmount?: number
  /** Sea package classification retained when an accepted quote becomes a shipment. */
  seaSize?: SeaCargoSize
  /** Air package measurements are stored per physical item. */
  actualWeightKg?: number
  lengthCm?: number
  widthCm?: number
  heightCm?: number
  /** Calculated totals are stored as an auditable quotation snapshot. */
  volumetricWeightKg?: number
  chargeableWeightKg?: number
  /** Financial quantity, for example charged kilograms instead of physical packages. */
  chargeableQuantity?: number
}

export interface Quotation {
  id: string
  apiId?: string
  rowVersion?: number
  /** Immutable API creation timestamp used for permanent-ledger ordering. */
  createdAt?: string
  customerId: string
  customerName: string
  branch: 'Manchester' | 'Lagos' | 'Guangzhou'
  currency: Currency
  serviceRouteId?: string
  mode?: 'Air' | 'Sea'
  route: string
  /** Customer's final country; the manifest route may end at an earlier BiGSAM hub. */
  destinationCountry?: string
  issuedAt: string
  validUntil: string
  status: QuotationStatus
  createdBy: string
  note: string
  goodsType?: 'Fragile' | 'Non-fragile' | 'Mixed'
  contents?: string
  lines: QuotationLine[]
  subtotal?: number
  discountAmount?: number
  total: number
  convertedInvoiceId?: string
}

export type TransactionDirection = 'Credit' | 'Debit'
export type TransactionCategory = 'Sales' | 'Other income' | 'Capital introduced' | 'Loan received' | 'Purchase' | 'Expense' | 'Adjustment' | 'Reversal'
export type TransactionStatus = 'Pending' | 'Cleared' | 'Reversed'

export interface FinancialTransaction {
  id: string
  direction: TransactionDirection
  category: TransactionCategory
  amount: number
  currency: Currency
  paymentMethod: PaymentMethod
  settlementAccount: string
  reference: string
  invoiceId?: string
  receiptNumber?: string
  counterparty: string
  branch: string
  /** Immutable API occurrence timestamp used for permanent-ledger ordering. */
  createdAt?: string
  occurredAt: string
  status: TransactionStatus
  createdBy: string
  description: string
  freightMode?: 'Air' | 'Sea' | 'Other'
  reversalOf?: string
}

export interface Receipt {
  receiptNumber: string
  /** Immutable API issue timestamp used for permanent-ledger ordering. */
  createdAt?: string
  invoiceId: string
  transactionId: string
  customerId: string
  customerName: string
  customerNumber?: string
  customerPhone?: string
  description?: string
  amount: number
  currency: Currency
  paymentMethod: PaymentMethod
  paymentReference: string
  settlementAccount: string
  issuedAt: string
  issuedBy: string
  branch: string
  status: 'Issued' | 'Voided'
  voidReason?: string
  invoiceTotal?: number
  paidToDate?: number
  balanceAfterPayment?: number
  currentBalance?: number
  revisionNumber?: number
  replacesReceiptId?: string
  revisionReason?: string
  invoiceLineItems?: InvoiceLineItem[]
  shipmentEntries?: Array<{
    entry: string
    size: string
    quantity: number
    actualWeightKg?: number
    volumetricWeightKg?: number
    chargeableWeightKg?: number
    amount: number
  }>
  shipmentQuantitySummary?: string
  volumetricWeightWasCharged?: boolean
}

export type ServicePriceCategory = string
export type ServicePriceKind = 'Fixed' | 'From' | 'Range'
export type ServicePriceMethod = 'Air' | 'Sea' | 'Road' | 'Other'

export interface ServicePriceItem {
  id: string
  rowVersion?: number
  serviceRouteId?: string
  serviceCode?: string
  code: string
  name: string
  category: ServicePriceCategory
  description: string
  price: number
  upperPrice?: number
  priceKind?: ServicePriceKind
  currency: Currency
  branch: 'All branches' | 'Manchester' | 'Lagos' | 'Guangzhou'
  unit: string
  group?: string
  route?: string
  destinationCountryCodes?: string
  destinationZone?: string
  method?: ServicePriceMethod
  minimumCharge?: string
  minimumQuantity?: number
  maximumQuantity?: number
  handlingFee?: number
  documentationFee?: number
  handlingFeeCurrency?: Currency
  schedule?: string
  deliveryTime?: string
  source?: 'Published website' | 'Staff'
  isPublic?: boolean
  displayOrder?: number
  taxIncluded: boolean
  status: 'Active' | 'Inactive'
  updatedAt: string
  updatedBy: string
}

export type CargoAllocationStatus = 'Planned' | 'Confirmed' | 'Loaded' | 'Cancelled'

export interface CargoAllocation {
  id: string
  invoiceId: string
  customerId: string
  clientName: string
  mode: 'Air' | 'Sea'
  shipmentId?: string
  shipmentBatch?: string
  status: CargoAllocationStatus
  containerType?: '20ft standard' | '40ft standard' | '40ft high cube' | 'LCL / shared container'
  containerNumber?: string
  shippingLine?: string
  airline?: string
  airwayBillNumber?: string
  flightNumber?: string
  plannedDeparture?: string
  note: string
  assignedAt: string
  updatedAt: string
  updatedBy: string
}

export type LegacyImportKind = 'Client' | 'Invoice'
export type LegacyImportState = 'Ready' | 'Duplicate' | 'Needs review' | 'Invalid'

export interface LegacyImportRecord {
  id: string
  sourceFile: string
  sheet: string
  rowNumber: number
  kind: LegacyImportKind
  state: LegacyImportState
  issues: string[]
  clientId?: string
  clientName: string
  phone?: string
  email?: string
  invoiceNumber?: string
  invoiceType?: InvoiceType
  issuerBranch?: string
  currency?: Currency
  paymentStatus?: InvoicePaymentStatus
  amount?: number
  balance?: number
  issued?: string
  due?: string
}

export interface LegacyImportBatch {
  id: string
  fileName: string
  importedAt: string
  importedBy: string
  totalRows: number
  createdClients: number
  createdInvoices: number
  skipped: number
  status: 'In review' | 'Completed' | 'Rolled back'
}

export interface LegacyImportResult {
  ok: boolean
  message: string
  batch?: LegacyImportBatch
}

export interface StaffMember {
  id: string
  apiUserId?: string
  employeeNumber?: string
  name: string
  email: string
  initials: string
  role: string
  jobTitle: string
  branch: string
  status: 'Working' | 'Remote' | 'Offline'
  accountStatus: 'Active' | 'Suspended' | 'Pending' | 'Archived'
  joinedAt: string
  lastAccess: string
  createdBy: string
  suspensionReason?: string
}

export interface IntegrationProvider {
  name: string
  provider: string
  state: 'Mock' | 'Live' | 'Needs attention'
  lastSuccess: string
  lastFailure?: string
  message: string
  tone: Tone
}

export interface AuditEvent {
  id: string
  actor: string
  initials: string
  actorRole?: string
  isAutomated?: boolean
  action: string
  summary?: string
  entity: string
  entityId: string
  recordName?: string
  location: string
  timestamp: string
  occurredAt?: string
  result?: 'Success' | 'Failed'
  tone: Tone
  category?: 'Login' | 'Shipments' | 'Finance' | 'Access' | 'Sales' | 'Clients' | 'Operations'
  description?: string
  recordType?: string
  clientNumber?: string
  clientName?: string
  clientEmail?: string
  clientPhone?: string
  amount?: number
  currency?: string
  device?: string
  ipAddress?: string
  isNewDevice?: boolean
  integrityValid?: boolean
  details?: Record<string, string>
}

export type SupplierStatus = 'Active' | 'On hold' | 'Under review'

export interface Supplier {
  id: string
  reference?: string
  name: string
  contactName: string
  phone: string
  email: string
  branch: 'Manchester' | 'Lagos' | 'Guangzhou' | 'All branches'
  category: 'Carrier' | 'Packaging' | 'Warehouse' | 'Compliance' | 'Technology' | 'Other'
  currency: Currency
  paymentTerms: string
  totalSpend: number
  openBalance: number
  status: SupplierStatus
  lastOrder: string
  countryCode?: string
  taxNumber?: string
}

export type PurchaseOrderStatus = 'Draft' | 'Pending approval' | 'Approved' | 'Cancelled'

export interface PurchaseOrderLine {
  id: string
  itemName: string
  description: string
  quantity: number
  unit: string
  unitPrice: number
}

export interface PurchaseOrder {
  id: string
  supplierId: string
  supplierName: string
  branch: 'Manchester' | 'Lagos' | 'Guangzhou'
  category: Supplier['category']
  purchaseKind?: 'Goods' | 'Service' | 'Running cost'
  currency: Currency
  total: number
  status: PurchaseOrderStatus
  requestedBy: string
  approvedBy?: string
  issuedAt: string
  expectedAt: string
  supplierReference?: string
  note: string
  lines: PurchaseOrderLine[]
}

export type ContactType = 'Client' | 'Supplier' | 'Director'

export interface BusinessContact {
  id: string
  publicReference: string
  type: ContactType
  name: string
  organisation: string
  phone: string
  email: string
  branch: 'Manchester' | 'Lagos' | 'Guangzhou'
  lastActivity: string
  linkedRecordId?: string
  note?: string
}

export type AppointmentType = 'Pickup' | 'Boss meeting' | 'Maintenance' | 'Supplier delivery' | 'Team meeting' | 'Shipment check'
export type AppointmentStatus = 'Scheduled' | 'Confirmed' | 'In progress' | 'Completed' | 'Cancelled'

export interface BusinessAppointment {
  /** Database identifier used only when updating the appointment. */
  apiId?: string
  id: string
  title: string
  type: AppointmentType
  date: string
  startTime: string
  timeZone: string
  branch: 'Manchester' | 'Lagos' | 'Guangzhou' | 'Online'
  location: string
  owner: string
  attendeeName: string
  attendeeContact?: string
  linkedType?: 'Customer' | 'Customer shipment' | 'Shipment' | 'Purchase' | 'Supplier'
  linkedId?: string
  status: AppointmentStatus
  reminderMinutes: number
  note: string
  completedAt?: string
  cancelledAt?: string
  cancellationReason?: string
  attendeeCount?: number
}
