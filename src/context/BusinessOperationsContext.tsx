import { createContext, useContext } from 'react'
import type {
  AppointmentStatus,
  BusinessAppointment,
  BusinessContact,
  InventoryItem,
  PurchaseOrder,
  PurchaseOrderStatus,
  StockMovement,
  StockMovementType,
  Supplier,
} from '../types'

export interface PurchaseOrderDraft {
  supplierId: string
  branch: PurchaseOrder['branch']
  expectedAt: string
  note: string
  requestedBy: string
  submitForApproval: boolean
  lines: Array<{ itemName: string; description: string; quantity: number; unit: string; unitPrice: number; inventoryItemId?: string }>
}
export interface StockMovementDraft {
  itemId: string
  type: StockMovementType
  quantity: number
  fromLocation: string
  toLocation: string
  reference: string
  reason: string
  actor: string
}
export interface ContactDraft {
  type: 'Director'
  name: string
  organisation: string
  phone: string
  email: string
  branch: BusinessContact['branch']
  actor: string
  note?: string
}
export interface SupplierDraft {
  name: string
  contactName: string
  phone: string
  email: string
  branch: Supplier['branch']
  category: Supplier['category']
  currency: Supplier['currency']
  actor: string
}
export interface OperationResult<T = undefined> {
  ok: boolean
  message: string
  item?: T
}
export interface BusinessOperationsValue {
  suppliers: Supplier[]
  purchaseOrders: PurchaseOrder[]
  inventoryItems: InventoryItem[]
  stockMovements: StockMovement[]
  partnerContacts: BusinessContact[]
  appointments: BusinessAppointment[]
  createPurchaseOrder: (draft: PurchaseOrderDraft) => Promise<OperationResult<PurchaseOrder>>
  setPurchaseOrderStatus: (id: string, status: PurchaseOrderStatus, actor: string) => Promise<OperationResult<PurchaseOrder>>
  receivePurchaseOrder: (id: string, actor: string) => Promise<OperationResult<PurchaseOrder>>
  recordStockMovement: (draft: StockMovementDraft) => Promise<OperationResult<StockMovement>>
  createContact: (draft: ContactDraft) => Promise<OperationResult<BusinessContact>>
  createSupplier: (draft: SupplierDraft) => Promise<OperationResult<Supplier>>
  createAppointment: (draft: Omit<BusinessAppointment, 'id'>) => Promise<OperationResult<BusinessAppointment>>
  setAppointmentStatus: (id: string, status: AppointmentStatus, actor: string) => Promise<OperationResult<BusinessAppointment>>
}

export const BusinessOperationsContext = createContext<BusinessOperationsValue | null>(null)

export function useBusinessOperations() {
  const context = useContext(BusinessOperationsContext)
  if (!context) throw new Error('useBusinessOperations must be used inside BusinessOperationsProvider')
  return context
}
