import { useQuery } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, type ReactNode } from 'react'
import { ApiProblem, apiClient } from '../lib/api-client'
import { branchCurrencies, branchIdFromText } from '../lib/branch-scope'
import type {
  AppointmentStatus,
  BusinessAppointment,
  BusinessContact,
  Currency,
  InventoryItem,
  PurchaseOrder,
  PurchaseOrderStatus,
  StockMovement,
  Supplier,
} from '../types'
import { useApp } from './AppContext'
import { useAuth } from './AuthContext'
import {
  BusinessOperationsContext,
  type BusinessOperationsValue,
  type ContactDraft,
  type OperationResult,
  type PurchaseOrderDraft,
  type StockMovementDraft,
  type SupplierDraft,
} from './BusinessOperationsContext'

interface Paged<T> { items: T[] }
interface BranchApi { id:string; code:string; name:string; countryCode:string; timeZone:string }
interface SupplierApi {
  id:string
  supplierNumber:string
  name:string
  email:string
  phone:string
  countryCode:string
  taxNumber:string
  isActive:boolean
}
interface PurchaseLineApi {
  id:string
  inventoryItemId?:string | null
  description:string
  quantity:number
  unitPrice:number
  lineTotal:number
}
interface PurchaseApi {
  id:string
  purchaseNumber:string
  supplierId?:string | null
  vendorName:string
  type:string
  category:string
  status:string
  receivingStatus:string
  branchCode:string
  purchaseDate:string
  dueDate?:string | null
  currency:Currency
  totalAmount:number
  amountPaid:number
  description:string
  supplierReference:string
  requestedByUserId:string
  approvedByUserId?:string | null
  lines?:PurchaseLineApi[]
}
interface StockApi {
  id:string
  itemId:string
  sku:string
  itemName:string
  category:string
  currency:Currency
  locationId:string
  locationName:string
  branchId:string
  branchCode:string
  quantityOnHand:number
  quantityReserved:number
  quantityAvailable:number
  averageUnitCost:number
  reorderLevel:number
  targetStockLevel:number
  lastMovementAt?:string | null
}
interface InventoryTransactionApi {
  id:string
  inventoryItemId:string
  fromLocationId?:string | null
  toLocationId?:string | null
  type:string
  quantity:number
  referenceType:string
  reason:string
  occurredAt:string
  resultingQuantity?:number
}
interface LocationApi {
  id:string
  branchId:string
  branchCode:string
  code:string
  name:string
  type:string
}
interface ContactApi {
  id:string
  type:string
  fullName:string
  companyName?:string | null
  email:string
  phone:string
  preferredBranchId?:string | null
  lastContactedAt?:string | null
  notes?:string | null
}
interface AppointmentApi {
  id:string
  appointmentNumber:string
  title:string
  type:string
  status:string
  startsAt:string
  endsAt:string
  timeZone:string
  branchId?:string | null
  location:string
  description:string
  contactId?:string | null
  customerId?:string | null
  bookingId?:string | null
  reminderAt?:string | null
}
interface BusinessSnapshot {
  branches:BranchApi[]
  suppliers:Supplier[]
  purchaseOrders:PurchaseOrder[]
  inventoryItems:InventoryItem[]
  stockMovements:StockMovement[]
  partnerContacts:BusinessContact[]
  appointments:BusinessAppointment[]
  rawPurchases:PurchaseApi[]
  rawStock:StockApi[]
  locations:LocationApi[]
}

const empty:BusinessSnapshot = {
  branches:[], suppliers:[], purchaseOrders:[], inventoryItems:[], stockMovements:[],
  partnerContacts:[], appointments:[], rawPurchases:[], rawStock:[], locations:[],
}

function pageItems<T>(value:Paged<T>|T[]) { return Array.isArray(value) ? value : value.items }
function dateLabel(value?:string|null, includeTime=false) {
  if (!value) return 'Not recorded'
  const date=new Date(value)
  if(Number.isNaN(date.getTime()))return value
  return new Intl.DateTimeFormat('en-GB',includeTime
    ? {day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}
    : {day:'2-digit',month:'short',year:'numeric'}).format(date).replace(',',' ·')
}
function codeBranch(value?:string|null):PurchaseOrder['branch'] {
  return value?.toUpperCase()==='NG-LOS'?'Lagos':value?.toUpperCase()==='CN-GZ'?'Guangzhou':'Manchester'
}
function branchCode(value?:string|null) {
  const id=branchIdFromText(value)
  return id==='lagos'?'NG-LOS':id==='guangzhou'?'CN-GZ':'UK-MAN'
}
function branchCurrency(value?:string|null):Currency {
  return branchCurrencies[branchIdFromText(value)??'manchester']
}
function purchaseStatus(value:string):PurchaseOrderStatus {
  if(value==='Submitted')return 'Pending approval'
  if(value==='Approved'||value==='PartiallyPaid'||value==='Paid')return 'Approved'
  if(value==='Rejected'||value==='Cancelled')return 'Cancelled'
  return 'Draft'
}
function inventoryCategory(value:string):InventoryItem['category'] {
  const normalized=value.toLowerCase()
  if(normalized.includes('pack'))return 'Packaging'
  if(normalized.includes('label'))return 'Labels'
  if(normalized.includes('safety'))return 'Safety'
  if(normalized.includes('office'))return 'Office'
  if(normalized.includes('handl'))return 'Handling'
  return 'Other'
}
function inventoryStatus(value:StockApi):InventoryItem['status'] {
  if(value.quantityOnHand-value.quantityReserved<=0)return 'Out of stock'
  if(value.quantityAvailable<=value.reorderLevel)return 'Low stock'
  return value.locationName.toLowerCase().includes('quarantine')?'Quarantine':'In stock'
}
function appointmentType(value:string):BusinessAppointment['type'] {
  if(value==='Pickup')return 'Pickup'
  if(value==='ExecutiveMeeting')return 'Boss meeting'
  if(value==='Maintenance')return 'Maintenance'
  if(value==='SupplierMeeting'||value==='Delivery')return 'Supplier delivery'
  if(value==='StaffMeeting')return 'Team meeting'
  return 'Shipment check'
}
function apiAppointmentType(value:BusinessAppointment['type']) {
  if(value==='Pickup')return 'Pickup'
  if(value==='Boss meeting')return 'ExecutiveMeeting'
  if(value==='Maintenance')return 'Maintenance'
  if(value==='Supplier delivery')return 'SupplierMeeting'
  if(value==='Team meeting')return 'StaffMeeting'
  return 'WarehouseInspection'
}
function appointmentStatus(value:string):AppointmentStatus {
  return value==='InProgress'?'In progress'
    : ['Scheduled','Confirmed','Completed','Cancelled'].includes(value)
      ? value as AppointmentStatus:'Scheduled'
}
function apiAppointmentStatus(value:AppointmentStatus) {
  return value==='In progress'?'InProgress':value
}
function apiError(error:unknown) {
  if(error instanceof ApiProblem)return error.problem.detail??error.problem.title
  return error instanceof Error?error.message:'The server could not complete the request.'
}
function optional<T>(path:string,_fallback:T):Promise<T>{
  return apiClient.request<T>(path)
}
async function withPurchaseDetails(values:PurchaseApi[]){
  return Promise.all(values.map((purchase)=>purchase.lines
    ? purchase
    : optional<PurchaseApi>(`/api/purchasing/purchases/${purchase.id}`,purchase)))
}

async function loadBusinessSnapshot(permissions:string[]):Promise<BusinessSnapshot>{
  const can=(...claims:string[])=>claims.some((claim)=>permissions.includes(claim))
  const [branches,supplierValue,purchaseValue,stockValue,transactionValue,locations,contactValue,appointmentValue]=await Promise.all([
    optional<BranchApi[]>('/api/operations/branches',[]),
    can('supplier:manage','purchase:manage')?optional<Paged<SupplierApi>|SupplierApi[]>('/api/accounting/suppliers?paged=true&pageSize=100',{items:[] as SupplierApi[]}):{items:[] as SupplierApi[]},
    can('purchase:manage')?optional<Paged<PurchaseApi>>('/api/purchasing/purchases?pageSize=100&includeTotal=true',{items:[] as PurchaseApi[]}):{items:[] as PurchaseApi[]},
    can('inventory:manage')?optional<Paged<StockApi>>('/api/inventory/stock?pageSize=100&includeTotal=true',{items:[] as StockApi[]}):{items:[] as StockApi[]},
    can('inventory:manage')?optional<Paged<InventoryTransactionApi>>('/api/inventory/transactions?pageSize=100&includeTotal=true',{items:[] as InventoryTransactionApi[]}):{items:[] as InventoryTransactionApi[]},
    can('inventory:manage')?optional<LocationApi[]>('/api/inventory/locations?active=true',[]):[],
    can('director:read')?optional<Paged<ContactApi>>('/api/contacts?type=Director&pageSize=100&includeTotal=true',{items:[] as ContactApi[]}):{items:[] as ContactApi[]},
    can('schedule:read')?optional<Paged<AppointmentApi>>('/api/appointments?pageSize=100&includeTotal=true',{items:[] as AppointmentApi[]}):{items:[] as AppointmentApi[]},
  ])
  const branchById=new Map(branches.map((item)=>[item.id,item]))
  const supplierRows=pageItems(supplierValue)
  const suppliers:Supplier[]=supplierRows.map((value)=>({
    id:value.id,
    name:value.name,
    contactName:value.name,
    phone:value.phone,
    email:value.email,
    branch:'All branches',
    category:'Other',
    currency:value.countryCode==='NG'?'NGN':value.countryCode==='CN'?'USD':'GBP',
    paymentTerms:'Set on each purchase',
    totalSpend:0,
    openBalance:0,
    status:value.isActive?'Active':'On hold',
    lastOrder:'No purchase yet',
  }))
  const rawPurchases=await withPurchaseDetails(pageItems(purchaseValue))
  const purchaseOrders:PurchaseOrder[]=rawPurchases.map((value)=>({
    id:value.purchaseNumber,
    supplierId:value.supplierId??'',
    supplierName:value.vendorName,
    branch:codeBranch(value.branchCode),
    category:value.type==='GoodsInput'?'Packaging':value.type==='Service'?'Technology':'Other',
    currency:value.currency,
    total:value.totalAmount,
    status:value.receivingStatus==='Received'?'Received':value.receivingStatus==='PartiallyReceived'?'Part received':purchaseStatus(value.status),
    requestedBy:value.requestedByUserId,
    approvedBy:value.approvedByUserId??undefined,
    issuedAt:dateLabel(value.purchaseDate,true),
    expectedAt:value.dueDate?value.dueDate.slice(0,10):'',
    supplierReference:value.supplierReference,
    note:value.description,
    lines:(value.lines??[]).map((line)=>({
      id:line.id,
      itemName:line.description,
      description:line.description,
      quantity:line.quantity,
      unit:'item',
      unitPrice:line.unitPrice,
      receivedQuantity:value.receivingStatus==='Received'?line.quantity:0,
      inventoryItemId:line.inventoryItemId??undefined,
    })),
  }))
  const rawStock=pageItems(stockValue)
  const inventoryItems:InventoryItem[]=rawStock.map((value)=>({
    id:value.itemId,
    stockLevelId:value.id,
    locationId:value.locationId,
    sku:value.sku,
    name:value.itemName,
    category:inventoryCategory(value.category),
    branch:codeBranch(value.branchCode),
    location:value.locationName,
    quantity:value.quantityOnHand,
    reserved:value.quantityReserved,
    reorderPoint:value.reorderLevel,
    unit:'units',
    unitCost:value.averageUnitCost,
    currency:value.currency,
    status:inventoryStatus(value),
    lastMovement:dateLabel(value.lastMovementAt,true),
  }))
  const stockMap=new Map(rawStock.map((item)=>[item.itemId,item]))
  const locationMap=new Map(locations.map((item)=>[item.id,item]))
  const itemMap=new Map(inventoryItems.map((item)=>[item.id,item]))
  const stockMovements:StockMovement[]=pageItems(transactionValue).map((value)=>{
    const item=itemMap.get(value.inventoryItemId)
    const type:StockMovement['type']=value.type==='Transfer'?'Transfer'
      : value.type==='PurchaseReceipt'||value.type==='OpeningBalance'||value.type==='AdjustmentIncrease'?'Receipt'
        : value.type==='Issue'||value.type==='WriteOff'||value.type==='AdjustmentDecrease'?'Issue':'Adjustment'
    return {
      id:value.id,
      itemId:value.inventoryItemId,
      itemName:item?.name??'Inventory item',
      type,
      quantity:value.quantity,
      fromLocation:value.fromLocationId?locationMap.get(value.fromLocationId)?.name??'Location':'External',
      toLocation:value.toLocationId?locationMap.get(value.toLocationId)?.name??'Location':'External',
      reference:value.referenceType,
      reason:value.reason,
      actor:'Recorded by API',
      occurredAt:dateLabel(value.occurredAt,true),
      resultingQuantity:value.resultingQuantity??stockMap.get(value.inventoryItemId)?.quantityOnHand??0,
    }
  })
  const partnerContacts:BusinessContact[]=pageItems(contactValue).map((value)=>{
    const branchApi=value.preferredBranchId?branchById.get(value.preferredBranchId):undefined
    return {
      id:value.id,
      type:'Director',
      name:value.fullName,
      organisation:value.companyName??'BiGSAM Global Logistics',
      phone:value.phone,
      email:value.email,
      branch:codeBranch(branchApi?.code),
      lastActivity:dateLabel(value.lastContactedAt),
      note:value.notes??undefined,
    }
  })
  const appointments:BusinessAppointment[]=pageItems(appointmentValue).map((value)=>{
    const start=new Date(value.startsAt);const end=new Date(value.endsAt)
    const branchApi=value.branchId?branchById.get(value.branchId):undefined
    return {
      id:value.id,
      title:value.title,
      type:appointmentType(value.type),
      date:Number.isNaN(start.getTime())?value.startsAt.slice(0,10):start.toISOString().slice(0,10),
      startTime:Number.isNaN(start.getTime())?'09:00':start.toTimeString().slice(0,5),
      endTime:Number.isNaN(end.getTime())?'10:00':end.toTimeString().slice(0,5),
      timeZone:value.timeZone,
      branch:value.branchId?codeBranch(branchApi?.code):'Online',
      location:value.location,
      owner:'Schedule owner',
      attendeeName:'See appointment details',
      linkedType:value.customerId?'Customer':value.bookingId?'Shipment':undefined,
      linkedId:value.customerId??value.bookingId??undefined,
      status:appointmentStatus(value.status),
      reminderMinutes:value.reminderAt?Math.max(0,Math.round((start.getTime()-new Date(value.reminderAt).getTime())/60000)):0,
      note:value.description,
    }
  })
  return {branches,suppliers,purchaseOrders,inventoryItems,stockMovements,partnerContacts,appointments,rawPurchases,rawStock,locations}
}

export function LiveBusinessOperationsProvider({children}:{children:ReactNode}){
  const {user}=useAuth()
  const {branch,notify}=useApp()
  const permissions=user?.apiPermissions??[]
  const query=useQuery({
    queryKey:['business-snapshot',user?.id,branch],
    queryFn:()=>{
      apiClient.setActiveBranch(branch)
      return loadBusinessSnapshot(permissions)
    },
    enabled:Boolean(user),
    staleTime:30_000,
    placeholderData:(previous)=>previous,
  })
  const data=query.data??empty
  const refresh=useCallback(async()=>{await query.refetch()},[query])
  useEffect(()=>{
    if(query.error)notify({title:'Business records could not be refreshed',detail:apiError(query.error),tone:'danger'})
  },[notify,query.error])

  const createPurchaseOrder=useCallback(async(draft:PurchaseOrderDraft):Promise<OperationResult<PurchaseOrder>>=>{
    const supplier=data.suppliers.find((item)=>item.id===draft.supplierId)
    if(!supplier)return {ok:false,message:'Choose an active supplier.'}
    try{
      const raw=await apiClient.request<PurchaseApi>('/api/purchasing/purchases',{
        method:'POST',
        body:JSON.stringify({
          supplierId:supplier.id,
          vendorName:supplier.name,
          type:'GoodsInput',
          category:'Supplies',
          branchCode:branchCode(draft.branch),
          purchaseDate:new Date().toISOString(),
          dueDate:draft.expectedAt?new Date(`${draft.expectedAt}T12:00:00`).toISOString():null,
          currency:branchCurrency(draft.branch),
          description:draft.note||`Purchase from ${supplier.name}`,
          supplierReference:'',
          lines:draft.lines.map((line)=>({
            description:line.description||line.itemName,
            quantity:line.quantity,
            unitPrice:line.unitPrice,
            taxRate:0,
            inventoryItemId:line.inventoryItemId||null,
          })),
        }),
      })
      if(draft.submitForApproval)await apiClient.request(`/api/purchasing/purchases/${raw.id}/submit`,{method:'POST',body:'{}'})
      await refresh()
      return {ok:true,message:`${raw.purchaseNumber} was created${draft.submitForApproval?' and submitted for approval':''}.`}
    }catch(error){return {ok:false,message:apiError(error)}}
  },[data.suppliers,refresh])

  const setPurchaseOrderStatus=useCallback(async(id:string,status:PurchaseOrderStatus,actor:string):Promise<OperationResult<PurchaseOrder>>=>{
    const raw=data.rawPurchases.find((item)=>item.purchaseNumber===id||item.id===id)
    if(!raw)return {ok:false,message:'Purchase was not found.'}
    try{
      if(status==='Pending approval')await apiClient.request(`/api/purchasing/purchases/${raw.id}/submit`,{method:'POST',body:'{}'})
      else if(status==='Approved'||status==='Cancelled')await apiClient.request(`/api/purchasing/purchases/${raw.id}/decision`,{
        method:'PATCH',
        body:JSON.stringify({status:status==='Approved'?'Approved':'Rejected',reason:`Changed by ${actor} from the dashboard.`}),
      })
      else return {ok:false,message:'Use receiving to complete an approved purchase.'}
      await refresh()
      return {ok:true,message:`${raw.purchaseNumber} is now ${status.toLowerCase()}.`}
    }catch(error){return {ok:false,message:apiError(error)}}
  },[data.rawPurchases,refresh])

  const receivePurchaseOrder=useCallback(async(id:string,actor:string):Promise<OperationResult<PurchaseOrder>>=>{
    const raw=data.rawPurchases.find((item)=>item.purchaseNumber===id||item.id===id)
    if(!raw)return {ok:false,message:'Purchase was not found.'}
    const lines=(raw.lines??[]).filter((line)=>line.inventoryItemId)
    const receiptLines=lines.map((line)=>{
      const stock=data.rawStock.find((item)=>item.itemId===line.inventoryItemId)
      return stock?{companyPurchaseLineId:line.id,inventoryLocationId:stock.locationId,quantity:line.quantity}:null
    }).filter((item):item is {companyPurchaseLineId:string;inventoryLocationId:string;quantity:number}=>Boolean(item))
    if(!receiptLines.length)return {ok:false,message:'This purchase has no inventory-linked goods to receive.'}
    try{
      await apiClient.request(`/api/purchasing/purchases/${raw.id}/receive`,{
        method:'POST',
        body:JSON.stringify({idempotencyKey:crypto.randomUUID(),occurredAt:new Date().toISOString(),notes:`Received by ${actor}.`,lines:receiptLines}),
      })
      await refresh()
      return {ok:true,message:`${raw.purchaseNumber} was received into inventory.`}
    }catch(error){return {ok:false,message:apiError(error)}}
  },[data.rawPurchases,data.rawStock,refresh])

  const recordStockMovement=useCallback(async(draft:StockMovementDraft):Promise<OperationResult<StockMovement>>=>{
    const item=data.inventoryItems.find((value)=>value.id===draft.itemId)
    if(!item||!item.locationId)return {ok:false,message:'Inventory stock location was not found.'}
    const quantity=Math.abs(draft.quantity)
    try{
      if(draft.type==='Transfer'){
        const destination=data.locations.find((value)=>value.name===draft.toLocation||value.code===draft.toLocation)
        if(!destination)return {ok:false,message:'Choose a valid destination location.'}
        await apiClient.request('/api/inventory/transfers',{method:'POST',body:JSON.stringify({
          inventoryItemId:item.id,fromLocationId:item.locationId,toLocationId:destination.id,quantity,
          reason:`${draft.reason} · ${draft.reference}`,idempotencyKey:crypto.randomUUID(),occurredAt:new Date().toISOString(),
        })})
      }else if(draft.type==='Receipt'){
        await apiClient.request('/api/inventory/stock-in',{method:'POST',body:JSON.stringify({
          inventoryItemId:item.id,inventoryLocationId:item.locationId,quantity,unitCost:item.unitCost,
          reason:`${draft.reason} · ${draft.reference}`,idempotencyKey:crypto.randomUUID(),occurredAt:new Date().toISOString(),
        })})
      }else if(draft.type==='Issue'){
        await apiClient.request('/api/inventory/stock-out',{method:'POST',body:JSON.stringify({
          inventoryItemId:item.id,inventoryLocationId:item.locationId,quantity,
          reason:`${draft.reason} · ${draft.reference}`,idempotencyKey:crypto.randomUUID(),occurredAt:new Date().toISOString(),
        })})
      }else{
        const apiType=draft.quantity>=0?'AdjustmentIncrease':'AdjustmentDecrease'
        await apiClient.request('/api/inventory/adjustments',{method:'POST',body:JSON.stringify({
          inventoryItemId:item.id,inventoryLocationId:item.locationId,type:apiType,quantity,
          unitCost:item.unitCost,reason:`${draft.reason} · ${draft.reference}`,idempotencyKey:crypto.randomUUID(),
          occurredAt:new Date().toISOString(),
        })})
      }
      await refresh()
      return {ok:true,message:`${draft.type} was saved for ${item.name}.`}
    }catch(error){return {ok:false,message:apiError(error)}}
  },[data.inventoryItems,data.locations,refresh])

  const createContact=useCallback(async(draft:ContactDraft):Promise<OperationResult<BusinessContact>>=>{
    const branchApi=data.branches.find((item)=>item.code===branchCode(draft.branch))
    try{
      await apiClient.request('/api/contacts',{method:'POST',body:JSON.stringify({
        type:'Director',fullName:draft.name,companyName:draft.organisation,jobTitle:'Director',
        email:draft.email,phone:draft.phone,countryCode:branchApi?.countryCode??'GB',address:null,
        tags:'Director',notes:draft.note||null,customerId:null,supplierId:null,
        preferredBranchId:branchApi?.id??null,ownerUserId:null,isPrimary:true,ignorePotentialDuplicate:false,
      })})
      await refresh()
      return {ok:true,message:`${draft.name} was added to director contacts.`}
    }catch(error){return {ok:false,message:apiError(error)}}
  },[data.branches,refresh])

  const createSupplier=useCallback(async(draft:SupplierDraft):Promise<OperationResult<Supplier>>=>{
    const id=branchIdFromText(draft.branch)??'manchester'
    const countryCode=id==='lagos'?'NG':id==='guangzhou'?'CN':'GB'
    try{
      const value=await apiClient.request<SupplierApi>('/api/accounting/suppliers',{method:'POST',body:JSON.stringify({
        name:draft.name,email:draft.email,phone:draft.phone,countryCode,taxNumber:'',
      })})
      await refresh()
      const item:Supplier={
        id:value.id,name:value.name,contactName:draft.contactName,phone:value.phone,email:value.email,
        branch:draft.branch,category:draft.category,currency:draft.currency,paymentTerms:'Set on each purchase',
        totalSpend:0,openBalance:0,status:'Active',lastOrder:'No purchase yet',
      }
      return {ok:true,message:`${draft.name} was added to supplier contacts.`,item}
    }catch(error){return {ok:false,message:apiError(error)}}
  },[refresh])

  const createAppointment=useCallback(async(draft:Omit<BusinessAppointment,'id'>):Promise<OperationResult<BusinessAppointment>>=>{
    const branchApi=draft.branch==='Online'?undefined:data.branches.find((item)=>item.code===branchCode(draft.branch))
    const start=new Date(`${draft.date}T${draft.startTime}:00`)
    const end=new Date(`${draft.date}T${draft.endTime}:00`)
    const reminder=draft.reminderMinutes>0?new Date(start.getTime()-draft.reminderMinutes*60000).toISOString():null
    try{
      const response=await apiClient.request<{appointment:AppointmentApi}>('/api/appointments',{method:'POST',body:JSON.stringify({
        title:draft.title,type:apiAppointmentType(draft.type),startsAt:start.toISOString(),endsAt:end.toISOString(),
        timeZone:draft.timeZone,assignedUserId:null,branchId:branchApi?.id??null,contactId:null,
        customerId:draft.linkedType==='Customer'?draft.linkedId||null:null,bookingId:null,
        location:draft.location,meetingUrl:null,description:draft.note,reminderAt:reminder,isPrivate:false,
        attendees:draft.attendeeContact?.includes('@')?[{type:'External',userAccountId:null,contactId:null,name:draft.attendeeName,email:draft.attendeeContact,isRequired:true}]:[],
      })})
      await refresh()
      return {ok:true,message:`${draft.title} was scheduled.`,item:{...draft,id:response.appointment.id}}
    }catch(error){return {ok:false,message:apiError(error)}}
  },[data.branches,refresh])

  const setAppointmentStatus=useCallback(async(id:string,status:AppointmentStatus,actor:string):Promise<OperationResult<BusinessAppointment>>=>{
    const current=data.appointments.find((item)=>item.id===id)
    if(!current)return {ok:false,message:'Schedule item was not found.'}
    try{
      await apiClient.request(`/api/appointments/${id}/status`,{method:'PATCH',body:JSON.stringify({
        status:apiAppointmentStatus(status),reason:status==='Cancelled'?`Cancelled by ${actor}.`:null,
      })})
      await refresh()
      return {ok:true,message:`${current.title} is now ${status.toLowerCase()}.`}
    }catch(error){return {ok:false,message:apiError(error)}}
  },[data.appointments,refresh])

  const value=useMemo<BusinessOperationsValue>(()=>({
    suppliers:data.suppliers,purchaseOrders:data.purchaseOrders,inventoryItems:data.inventoryItems,
    stockMovements:data.stockMovements,partnerContacts:data.partnerContacts,appointments:data.appointments,
    createPurchaseOrder,setPurchaseOrderStatus,receivePurchaseOrder,recordStockMovement,createContact,
    createSupplier,createAppointment,setAppointmentStatus,
  }),[createAppointment,createContact,createPurchaseOrder,createSupplier,data.appointments,data.inventoryItems,
    data.partnerContacts,data.purchaseOrders,data.stockMovements,data.suppliers,receivePurchaseOrder,
    recordStockMovement,setAppointmentStatus,setPurchaseOrderStatus])

  return <BusinessOperationsContext.Provider value={value}>{children}</BusinessOperationsContext.Provider>
}
