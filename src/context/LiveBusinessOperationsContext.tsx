import { useQuery } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, type ReactNode } from 'react'
import { ApiProblem, apiClient } from '../lib/api-client'
import { branchCurrencies, branchIdFromText } from '../lib/branch-scope'
import { reportingPeriodRange, type ReportingPeriod } from '../lib/reporting-period'
import type {
  AppointmentStatus,
  BusinessAppointment,
  BusinessContact,
  Currency,
  PurchaseOrder,
  PurchaseOrderStatus,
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
interface ContactApi {
  id:string
  publicReference:string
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
  completedAt?:string | null
  cancelledAt?:string | null
  cancellationReason?:string | null
  organizerName?:string | null
  assignedName?:string | null
  primaryAttendeeName?:string | null
  primaryAttendeeEmail?:string | null
  attendeeCount?:number
}
interface BusinessSnapshot {
  branches:BranchApi[]
  suppliers:Supplier[]
  purchaseOrders:PurchaseOrder[]
  partnerContacts:BusinessContact[]
  appointments:BusinessAppointment[]
  rawPurchases:PurchaseApi[]
}

const empty:BusinessSnapshot = {
  branches:[], suppliers:[], purchaseOrders:[],
  partnerContacts:[], appointments:[], rawPurchases:[],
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
async function optional<T>(path:string,fallback:T):Promise<T>{
  try {
    return await apiClient.request<T>(path)
  } catch (error) {
    if (error instanceof ApiProblem && error.problem.status===404) return fallback
    throw error
  }
}
async function withPurchaseDetails(values:PurchaseApi[]){
  return Promise.all(values.map((purchase)=>purchase.lines
    ? purchase
    : optional<PurchaseApi>(`/api/purchasing/purchases/${purchase.id}`,purchase)))
}

async function loadBusinessSnapshot(permissions:string[],selectedPeriod:ReportingPeriod):Promise<BusinessSnapshot>{
  const can=(...claims:string[])=>claims.some((claim)=>permissions.includes(claim))
  const range=reportingPeriodRange(selectedPeriod)
  const instantRange=`from=${encodeURIComponent(range.fromIso)}&to=${encodeURIComponent(range.toIso)}`
  const [branches,supplierValue,purchaseValue,contactValue,appointmentValue]=await Promise.all([
    optional<BranchApi[]>('/api/operations/branches',[]),
    can('supplier:read','supplier:manage','purchase:read','purchase:manage')?optional<Paged<SupplierApi>|SupplierApi[]>('/api/accounting/suppliers?paged=true&pageSize=100',{items:[] as SupplierApi[]}):{items:[] as SupplierApi[]},
    can('purchase:read','purchase:manage')?optional<Paged<PurchaseApi>>(`/api/purchasing/purchases?pageSize=100&includeTotal=true&${instantRange}`,{items:[] as PurchaseApi[]}):{items:[] as PurchaseApi[]},
    can('director:read')?optional<Paged<ContactApi>>('/api/contacts?type=Director&pageSize=100&includeTotal=true',{items:[] as ContactApi[]}):{items:[] as ContactApi[]},
    can('schedule:read')?optional<Paged<AppointmentApi>>(`/api/appointments?pageSize=100&includeTotal=true&${instantRange}`,{items:[] as AppointmentApi[]}):{items:[] as AppointmentApi[]},
  ])
  const branchById=new Map(branches.map((item)=>[item.id,item]))
  const supplierRows=pageItems(supplierValue)
  const suppliers:Supplier[]=supplierRows.map((value)=>({
    id:value.id,
    reference:value.supplierNumber,
    name:value.name,
    contactName:value.name,
    phone:value.phone,
    email:value.email,
    branch:value.countryCode==='NG'?'Lagos':value.countryCode==='CN'?'Guangzhou':'Manchester',
    category:'Other',
    currency:value.countryCode==='NG'?'NGN':value.countryCode==='CN'?'USD':'GBP',
    paymentTerms:'Set on each purchase',
    totalSpend:0,
    openBalance:0,
    status:value.isActive?'Active':'On hold',
    lastOrder:'No purchase yet',
    countryCode:value.countryCode,
    taxNumber:value.taxNumber,
  }))
  const rawPurchases=await withPurchaseDetails(pageItems(purchaseValue))
  const purchaseOrders:PurchaseOrder[]=rawPurchases.map((value)=>({
    id:value.purchaseNumber,
    supplierId:value.supplierId??'',
    supplierName:value.vendorName,
    branch:codeBranch(value.branchCode),
    category:value.type==='GoodsInput'?'Packaging':value.type==='Service'?'Technology':'Other',
    purchaseKind:value.type==='GoodsInput'?'Goods':value.description.startsWith('Running cost:')?'Running cost':'Service',
    currency:value.currency,
    total:value.totalAmount,
    status:purchaseStatus(value.status),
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
    })),
  }))
  const partnerContacts:BusinessContact[]=pageItems(contactValue).map((value)=>{
    const branchApi=value.preferredBranchId?branchById.get(value.preferredBranchId):undefined
    return {
      id:value.id,
      publicReference:value.publicReference,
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
    const start=new Date(value.startsAt)
    const branchApi=value.branchId?branchById.get(value.branchId):undefined
    return {
      id:value.appointmentNumber,
      apiId:value.id,
      title:value.title,
      type:appointmentType(value.type),
      date:Number.isNaN(start.getTime())?value.startsAt.slice(0,10):start.toISOString().slice(0,10),
      startTime:Number.isNaN(start.getTime())?'09:00':start.toTimeString().slice(0,5),
      timeZone:value.timeZone,
      branch:value.branchId?codeBranch(branchApi?.code):'Online',
      location:value.location,
      owner:value.assignedName || value.organizerName || 'Schedule owner',
      attendeeName:value.primaryAttendeeName || 'Internal team',
      attendeeContact:value.primaryAttendeeEmail || undefined,
      linkedType:value.customerId?'Customer':value.bookingId?'Shipment':undefined,
      linkedId:value.customerId?'Customer profile':value.bookingId?'Shipment record':undefined,
      status:appointmentStatus(value.status),
      reminderMinutes:value.reminderAt?Math.max(0,Math.round((start.getTime()-new Date(value.reminderAt).getTime())/60000)):0,
      note:value.description,
      completedAt:value.completedAt ?? undefined,
      cancelledAt:value.cancelledAt ?? undefined,
      cancellationReason:value.cancellationReason ?? undefined,
      attendeeCount:value.attendeeCount ?? 0,
    }
  })
  return {branches,suppliers,purchaseOrders,partnerContacts,appointments,rawPurchases}
}

export function LiveBusinessOperationsProvider({children}:{children:ReactNode}){
  const {user}=useAuth()
  const {branch,period,notify}=useApp()
  const permissions=user?.apiPermissions??[]
  const query=useQuery({
    queryKey:['business-snapshot',user?.id,branch,period],
    queryFn:()=>{
      apiClient.setActiveBranch(branch)
      return loadBusinessSnapshot(permissions,period)
    },
    enabled:Boolean(user),
    staleTime:30_000,
  })
  const data=query.data??empty
  const refresh=useCallback(async()=>{await query.refetch()},[query])
  useEffect(()=>{
    if(query.error&&!query.data)notify({title:'Business records could not be refreshed',detail:apiError(query.error),tone:'danger'})
  },[notify,query.data,query.error])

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

  const updateContact=useCallback(async(id:string,draft:ContactDraft):Promise<OperationResult<BusinessContact>>=>{
    const current=data.partnerContacts.find((item)=>item.id===id)
    if(!current)return {ok:false,message:'Director contact was not found.'}
    const branchApi=data.branches.find((item)=>item.code===branchCode(draft.branch))
    try{
      await apiClient.request(`/api/contacts/${id}`,{method:'PUT',body:JSON.stringify({
        type:'Director',status:'Active',fullName:draft.name,companyName:draft.organisation,jobTitle:'Director',
        email:draft.email,phone:draft.phone,countryCode:branchApi?.countryCode??'GB',address:null,
        tags:'Director',notes:draft.note||null,customerId:null,supplierId:null,
        preferredBranchId:branchApi?.id??null,ownerUserId:null,isPrimary:true,ignorePotentialDuplicate:false,
      })})
      await refresh()
      return {ok:true,message:`${draft.name} was updated.`,item:{...current,...draft}}
    }catch(error){return {ok:false,message:apiError(error)}}
  },[data.branches,data.partnerContacts,refresh])

  const createSupplier=useCallback(async(draft:SupplierDraft):Promise<OperationResult<Supplier>>=>{
    const id=branchIdFromText(draft.branch)??'manchester'
    const countryCode=id==='lagos'?'NG':id==='guangzhou'?'CN':'GB'
    try{
      const value=await apiClient.request<SupplierApi>('/api/accounting/suppliers',{method:'POST',body:JSON.stringify({
        name:draft.name,email:draft.email,phone:draft.phone,countryCode,taxNumber:'',
      })})
      await refresh()
      const item:Supplier={
        id:value.id,reference:value.supplierNumber,name:value.name,contactName:draft.contactName,phone:value.phone,email:value.email,
        branch:draft.branch,category:draft.category,currency:draft.currency,paymentTerms:'Set on each purchase',
        totalSpend:0,openBalance:0,status:'Active',lastOrder:'No purchase yet',countryCode:value.countryCode,taxNumber:value.taxNumber,
      }
      return {ok:true,message:`${draft.name} was added to supplier contacts.`,item}
    }catch(error){return {ok:false,message:apiError(error)}}
  },[refresh])

  const updateSupplier=useCallback(async(id:string,draft:SupplierDraft,active=true):Promise<OperationResult<Supplier>>=>{
    const current=data.suppliers.find((item)=>item.id===id)
    if(!current)return {ok:false,message:'Supplier was not found.'}
    const branchId=branchIdFromText(draft.branch)??'manchester'
    const countryCode=branchId==='lagos'?'NG':branchId==='guangzhou'?'CN':'GB'
    try{
      const value=await apiClient.request<SupplierApi>(`/api/accounting/suppliers/${id}`,{method:'PUT',body:JSON.stringify({
        name:draft.name,email:draft.email,phone:draft.phone,countryCode,
        taxNumber:current.taxNumber??'',isActive:active,
      })})
      await refresh()
      return {ok:true,message:`${draft.name} was updated.`,item:{...current,...draft,reference:value.supplierNumber,status:value.isActive?'Active':'On hold',countryCode:value.countryCode,taxNumber:value.taxNumber}}
    }catch(error){return {ok:false,message:apiError(error)}}
  },[data.suppliers,refresh])

  const createAppointment=useCallback(async(draft:Omit<BusinessAppointment,'id'>):Promise<OperationResult<BusinessAppointment>>=>{
    const branchApi=draft.branch==='Online'?undefined:data.branches.find((item)=>item.code===branchCode(draft.branch))
    const mutationBranch=branchIdFromText(draft.branch)
    if(draft.branch!=='Online'&&(!branchApi||!mutationBranch)){
      return {ok:false,message:'Choose Manchester, Lagos or Guangzhou as the managing hub before scheduling this activity.'}
    }
    const start=new Date(`${draft.date}T${draft.startTime}:00`)
    const end=new Date(start.getTime()+30*60_000)
    const reminder=draft.reminderMinutes>0?new Date(start.getTime()-draft.reminderMinutes*60000).toISOString():null
    try{
      const response=await apiClient.request<{appointment:AppointmentApi}>('/api/appointments',{method:'POST',
        headers:mutationBranch?{'X-Active-Branch':mutationBranch}:undefined,
        body:JSON.stringify({
        title:draft.title,type:apiAppointmentType(draft.type),startsAt:start.toISOString(),endsAt:end.toISOString(),
        timeZone:draft.timeZone,assignedUserId:null,branchId:branchApi?.id??null,contactId:null,
        customerId:draft.linkedType==='Customer'?draft.linkedId||null:null,bookingId:null,
        location:draft.location,meetingUrl:null,description:draft.note,reminderAt:reminder,isPrivate:false,
        attendees:draft.attendeeContact?.includes('@')?[{type:'External',userAccountId:null,contactId:null,name:draft.attendeeName,email:draft.attendeeContact,isRequired:true}]:[],
      })})
      await refresh()
      return {ok:true,message:`${draft.title} was scheduled.`,item:{...draft,id:response.appointment.appointmentNumber,apiId:response.appointment.id}}
    }catch(error){return {ok:false,message:apiError(error)}}
  },[data.branches,refresh])

  const setAppointmentStatus=useCallback(async(id:string,status:AppointmentStatus,_actor:string,reason?:string):Promise<OperationResult<BusinessAppointment>>=>{
    const current=data.appointments.find((item)=>item.id===id)
    if(!current)return {ok:false,message:'Schedule item was not found.'}
    const mutationBranch=branchIdFromText(current.branch)
    try{
      await apiClient.request(`/api/appointments/${current.apiId ?? id}/status`,{method:'PATCH',
        headers:mutationBranch?{'X-Active-Branch':mutationBranch}:undefined,
        body:JSON.stringify({
        status:apiAppointmentStatus(status),reason:reason?.trim() || null,
      })})
      await refresh()
      return {ok:true,message:`${current.title} is now ${status.toLowerCase()}.`}
    }catch(error){return {ok:false,message:apiError(error)}}
  },[data.appointments,refresh])

  const value=useMemo<BusinessOperationsValue>(()=>({
    suppliers:data.suppliers,purchaseOrders:data.purchaseOrders,
    partnerContacts:data.partnerContacts,appointments:data.appointments,
    createPurchaseOrder,setPurchaseOrderStatus,createContact,updateContact,
    createSupplier,updateSupplier,createAppointment,setAppointmentStatus,
  }),[createAppointment,createContact,createPurchaseOrder,createSupplier,data.appointments,
    data.partnerContacts,data.purchaseOrders,data.suppliers,
    setAppointmentStatus,setPurchaseOrderStatus,updateContact,updateSupplier])

  return <BusinessOperationsContext.Provider value={value}>{children}</BusinessOperationsContext.Provider>
}
