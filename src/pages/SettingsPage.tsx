import { AppSelect } from '../components/AppSelect'
import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowRight, BellRing, Building2, CalendarDays, CircleAlert, Gauge, Landmark, Save, ShieldCheck } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button, Card, ConfirmDialog, EmptyState, PageHeader, SectionHeader, StatusPill } from '../components/ui'
import { useApp } from '../context/AppContext'
import { useAuth } from '../context/AuthContext'
import { useOperations } from '../context/OperationsContext'
import { apiClient } from '../lib/api-client'
import { money } from '../lib/format'

interface CompanyProfile {
  companyType:string
  legalName:string
  tradingName:string
  registrationNumber:string
  taxNumber:string
  website:string
  email:string
  phone:string
  registeredAddress:string
  cityOrTown:string
  postcode:string
  county:string
  country:string
  baseCurrency:string
  timeZone:string
  businessStartDate:string|null
  bookStartDate:string|null
  yearEnd:string|null
  vatScheme:string
  vatRegistrationDate:string|null
  vatRegistrationNumber:string
  vatSubmissionType:string
  logoStorageKey?:string|null
}
interface AccountChartItem {
  name:string
  category:'Asset'|'Liability'|'Equity'|'Revenue'|'Expense'
  isControlAccount:boolean
  isActive:boolean
}
interface Branch {
  id:string
  code:string
  name:string
  countryCode:string
  timeZone:string
  address:string
}
interface BranchControl {
  isBookingEnabled:boolean
  isReceivingEnabled:boolean
  isDispatchEnabled:boolean
  capacityAlertPercent:number
  dailyCargoLimit?:number|null
  emergencyNotice?:string|null
  lastControlledAt?:string
}
interface BranchControlRow {branch:Branch;control?:BranchControl|null}
type ControlKey='isBookingEnabled'|'isReceivingEnabled'|'isDispatchEnabled'

const emptyCompany:CompanyProfile={
  companyType:'Private limited company',legalName:'',tradingName:'',registrationNumber:'',taxNumber:'',website:'',
  email:'',phone:'',registeredAddress:'',cityOrTown:'',postcode:'',county:'',country:'United Kingdom',
  baseCurrency:'GBP',timeZone:'Europe/London',businessStartDate:null,bookStartDate:null,yearEnd:null,
  vatScheme:'Standard VAT accounting',vatRegistrationDate:null,vatRegistrationNumber:'',vatSubmissionType:'Making Tax Digital',
}
const defaultControl:BranchControl={
  isBookingEnabled:true,isReceivingEnabled:true,isDispatchEnabled:true,
  capacityAlertPercent:85,dailyCargoLimit:null,emergencyNotice:null,
}

export default function SettingsPage(){
  const {notify,branch}=useApp()
  const {hasPermission}=useAuth()
  const {servicePriceItems}=useOperations()
  const queryClient=useQueryClient()
  const [company,setCompany]=useState<CompanyProfile>(emptyCompany)
  const [saveOpen,setSaveOpen]=useState(false)
  const [pendingControl,setPendingControl]=useState<{row:BranchControlRow;key:ControlKey}|null>(null)
  const [noticeBranchId,setNoticeBranchId]=useState('')
  const [notice,setNotice]=useState('')
  const [noticeOpen,setNoticeOpen]=useState(false)
  const [busy,setBusy]=useState(false)
  const canManage=hasPermission('settings:manage')

  const profileQuery=useQuery({
    queryKey:['company-profile'],
    queryFn:()=>apiClient.request<CompanyProfile>('/api/company/profile'),
    staleTime:60_000,
  })
  const controlsQuery=useQuery({
    queryKey:['branch-controls',branch],
    queryFn:()=>apiClient.request<BranchControlRow[]>('/api/company/branches/controls'),
    staleTime:30_000,
  })
  const accountChartQuery=useQuery({
    queryKey:['company-account-chart'],
    queryFn:()=>apiClient.request<AccountChartItem[]>('/api/company/account-chart'),
    staleTime:5*60_000,
  })

  useEffect(()=>{if(profileQuery.data)setCompany(profileQuery.data)},[profileQuery.data])
  useEffect(()=>{
    const first=controlsQuery.data?.[0]
    if(first){
      setNoticeBranchId(first.branch.id)
      setNotice(first.control?.emergencyNotice??'')
    }else{
      setNoticeBranchId('')
      setNotice('')
    }
  },[branch,controlsQuery.data])

  const saveCompany=async()=>{
    setBusy(true)
    try{
      await apiClient.request('/api/company/profile',{method:'PUT',body:JSON.stringify({
        ...company,
        businessStartDate:company.businessStartDate||null,
        bookStartDate:company.bookStartDate||null,
        yearEnd:company.yearEnd||null,
        vatRegistrationDate:company.vatRegistrationDate||null,
      })})
      await queryClient.invalidateQueries({queryKey:['company-profile']})
      notify({title:'Company settings saved',detail:'Reports and company documents now use the updated information.'})
    }catch(error){
      notify({title:'Settings were not saved',detail:error instanceof Error?error.message:'Please try again.',tone:'warning'})
    }finally{setBusy(false)}
  }

  const updateControl=async(row:BranchControlRow,patch:Partial<BranchControl>,success:string)=>{
    const current={...defaultControl,...row.control,...patch}
    await apiClient.request(`/api/company/branches/${row.branch.id}/control`,{
      method:'PUT',
      body:JSON.stringify(current),
    })
    await queryClient.invalidateQueries({queryKey:['branch-controls']})
    notify({title:success,detail:`${row.branch.name} · the change is active and auditable.`})
  }

  const confirmControl=async()=>{
    if(!pendingControl)return
    setBusy(true)
    try{
      const {row,key}=pendingControl
      const current={...defaultControl,...row.control}
      await updateControl(row,{[key]:!current[key]},'Branch control changed')
    }catch(error){
      notify({title:'Control was not changed',detail:error instanceof Error?error.message:'Please try again.',tone:'warning'})
    }finally{setBusy(false);setPendingControl(null)}
  }

  const publishNotice=async()=>{
    const row=controlsQuery.data?.find((item)=>item.branch.id===noticeBranchId)
    if(!row)return
    setBusy(true)
    try{
      await updateControl(row,{emergencyNotice:notice.trim()||null},'Branch notice published')
    }catch(error){
      notify({title:'Notice was not published',detail:error instanceof Error?error.message:'Please try again.',tone:'warning'})
    }finally{setBusy(false);setNoticeOpen(false)}
  }

  const setField=(key:keyof CompanyProfile,value:string)=>setCompany((current)=>({...current,[key]:value}))
  const selectedNoticeRow=controlsQuery.data?.find((item)=>item.branch.id===noticeBranchId)
  const profileReady=Boolean(company.companyType.trim()&&company.legalName.trim()&&company.tradingName.trim()&&company.registeredAddress.trim()&&company.cityOrTown.trim()&&company.postcode.trim()&&company.country.trim())

  return <>
    <PageHeader eyebrow="Settings" title="Company, accounting and branch controls" description="The official company record, account chart and operating controls used throughout the app." actions={canManage?<Button variant="primary" disabled={busy||profileQuery.isLoading||!profileReady} onClick={()=>setSaveOpen(true)}><Save size={15}/>Save company details</Button>:undefined}/>
    {!canManage&&<div className="mb-3 flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-800"><ShieldCheck size={17}/><div><strong>Company settings are view only</strong><p className="mt-1 text-[10px]">You can review the complete company, accounting and branch setup. A Manager or MD must approve configuration changes.</p></div></div>}
    {(profileQuery.isError||controlsQuery.isError||accountChartQuery.isError)&&<div className="mb-3 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-red-700"><CircleAlert size={17}/><div><strong>Some settings could not be loaded.</strong><p className="mt-1 text-[10px]">No local placeholder values will be published. Refresh after checking the API connection.</p></div></div>}
    <div className="space-y-3.5">
      <Card><SectionHeader title="Company information" description="The registered information used on reports, invoices, VAT records and controlled company documents"/><fieldset disabled={!canManage} className="form-section border-0 p-0"><div className="settings-company-intro"><div className="settings-company-mark"><Building2 size={24}/></div><div><strong>{company.tradingName||'BiGSAM'}</strong><span>Official company record. Fields marked by the browser as required must be complete before saving.</span></div></div><div className="form-grid">
        <div><label className="field-label" htmlFor="company-type">Company type</label><AppSelect id="company-type" className="field-select" value={company.companyType} onChange={(event)=>setField('companyType',event.target.value)}><option>Private limited company</option><option>Public limited company</option><option>Limited liability partnership</option><option>Sole trader</option><option>Partnership</option><option>Charity / non-profit</option><option>Other</option></AppSelect></div>
        <div><label className="field-label" htmlFor="legal-name">Company name</label><input id="legal-name" className="field-input" required value={company.legalName} onChange={(event)=>setField('legalName',event.target.value)}/></div>
        <div><label className="field-label" htmlFor="trading-name">Trading name</label><input id="trading-name" className="field-input" required value={company.tradingName} onChange={(event)=>setField('tradingName',event.target.value)}/></div>
        <div><label className="field-label" htmlFor="registration">Company Reg No</label><input id="registration" className="field-input" value={company.registrationNumber} onChange={(event)=>setField('registrationNumber',event.target.value)}/></div>
        <div><label className="field-label" htmlFor="utr-number">UTR No</label><input id="utr-number" className="field-input" inputMode="numeric" value={company.taxNumber} onChange={(event)=>setField('taxNumber',event.target.value)}/></div>
        <div><label className="field-label" htmlFor="company-email">Email</label><input id="company-email" className="field-input" type="email" value={company.email} onChange={(event)=>setField('email',event.target.value)}/></div>
        <div><label className="field-label" htmlFor="company-phone">Phone</label><input id="company-phone" className="field-input" type="tel" value={company.phone} onChange={(event)=>setField('phone',event.target.value)}/></div>
        <div><label className="field-label" htmlFor="website">Website</label><input id="website" className="field-input" type="url" value={company.website} onChange={(event)=>setField('website',event.target.value)}/></div>
        <div className="form-grid-full"><label className="field-label" htmlFor="registered-address">Address</label><input id="registered-address" className="field-input" required value={company.registeredAddress} onChange={(event)=>setField('registeredAddress',event.target.value)}/></div>
        <div><label className="field-label" htmlFor="city-town">City / town</label><input id="city-town" className="field-input" required value={company.cityOrTown} onChange={(event)=>setField('cityOrTown',event.target.value)}/></div>
        <div><label className="field-label" htmlFor="postcode">Postcode</label><input id="postcode" className="field-input" required value={company.postcode} onChange={(event)=>setField('postcode',event.target.value)}/></div>
        <div><label className="field-label" htmlFor="county">County</label><input id="county" className="field-input" value={company.county} onChange={(event)=>setField('county',event.target.value)}/></div>
        <div><label className="field-label" htmlFor="country">Country</label><input id="country" className="field-input" required value={company.country} onChange={(event)=>setField('country',event.target.value)}/></div>
        <div><label className="field-label" htmlFor="default-currency">Currency</label><AppSelect id="default-currency" className="field-select" value={company.baseCurrency} onChange={(event)=>setField('baseCurrency',event.target.value)}><option>GBP</option><option>NGN</option><option>CNY</option><option>USD</option><option>EUR</option></AppSelect></div>
        <div><label className="field-label" htmlFor="timezone">Company time zone</label><AppSelect id="timezone" className="field-select" value={company.timeZone} onChange={(event)=>setField('timeZone',event.target.value)}><option>Europe/London</option><option>Africa/Lagos</option><option>Asia/Shanghai</option></AppSelect></div>
      </div></fieldset></Card>

      <Card><SectionHeader title="Accounting dates and VAT" description="Company-wide bookkeeping and VAT registration settings" action={<CalendarDays size={17} className="text-emerald-700"/>}/><fieldset disabled={!canManage} className="form-section border-0 p-0"><div className="form-grid">
        <div><label className="field-label" htmlFor="business-start">Business start date</label><input id="business-start" className="field-input" type="date" value={company.businessStartDate??''} onChange={(event)=>setField('businessStartDate',event.target.value)}/></div>
        <div><label className="field-label" htmlFor="book-start">Book start date</label><input id="book-start" className="field-input" type="date" min={company.businessStartDate??undefined} value={company.bookStartDate??''} onChange={(event)=>setField('bookStartDate',event.target.value)}/></div>
        <div><label className="field-label" htmlFor="year-end">Year end</label><input id="year-end" className="field-input" type="date" value={company.yearEnd??''} onChange={(event)=>setField('yearEnd',event.target.value)}/></div>
        <div><label className="field-label" htmlFor="vat-scheme">VAT scheme</label><AppSelect id="vat-scheme" className="field-select" value={company.vatScheme} onChange={(event)=>setField('vatScheme',event.target.value)}><option>Standard VAT accounting</option><option>Cash accounting</option><option>Flat Rate Scheme</option><option>Annual accounting</option><option>Not VAT registered</option></AppSelect></div>
        <div><label className="field-label" htmlFor="vat-registration-date">VAT registration date</label><input id="vat-registration-date" className="field-input" type="date" value={company.vatRegistrationDate??''} onChange={(event)=>setField('vatRegistrationDate',event.target.value)}/></div>
        <div><label className="field-label" htmlFor="vat-registration-number">VAT Reg No</label><input id="vat-registration-number" className="field-input" value={company.vatRegistrationNumber} onChange={(event)=>setField('vatRegistrationNumber',event.target.value)}/></div>
        <div><label className="field-label" htmlFor="vat-submit-type">VAT submit type</label><AppSelect id="vat-submit-type" className="field-select" value={company.vatSubmissionType} onChange={(event)=>setField('vatSubmissionType',event.target.value)}><option>Making Tax Digital</option><option>Manual submission</option><option>Agent submission</option><option>Not applicable</option></AppSelect></div>
      </div></fieldset></Card>

      <Card><SectionHeader title="Account chart" description="The active accounts used to classify company money without exposing internal account codes" action={<Link className="settings-account-link" to="/accounting/accounts">Open accounting<ArrowRight size={14}/></Link>}/>{accountChartQuery.isLoading?<div className="settings-account-loading">Loading the company account chart…</div>:accountChartQuery.data?.length?<div className="settings-account-list">{accountChartQuery.data.map((account)=><div className="settings-account-row" key={`${account.category}-${account.name}`}><span className="settings-account-icon"><Landmark size={15}/></span><div><strong>{account.name}</strong><small>{account.category}{account.isControlAccount?' · Control account':''}</small></div><StatusPill tone={account.isActive?'green':'slate'}>{account.isActive?'Active':'Inactive'}</StatusPill></div>)}</div>:<EmptyState compact icon={<Landmark size={18}/>} eyebrow="Account chart" title="No accounts configured" description="Create the company accounts before posting financial transactions."/>}</Card>

      <Card><SectionHeader title="Universal branch controls" description="Bookings, receiving and dispatch are enforced by the backend" action={<StatusPill tone={controlsQuery.isFetching?'amber':'green'}>{controlsQuery.data?.length??0} branches</StatusPill>}/>{controlsQuery.data?.map((row)=>{
        const control={...defaultControl,...row.control}
        const allOn=control.isBookingEnabled&&control.isReceivingEnabled&&control.isDispatchEnabled
        return <div className="branch-control" key={row.branch.id}><div className="branch-head"><div><strong>{row.branch.name}</strong><span className="block mt-1">{row.branch.timeZone} · {row.branch.code}</span></div><StatusPill tone={allOn?'green':'amber'}>{allOn?'All services on':'Some services paused'}</StatusPill></div><div className="control-list">
          {[['isBookingEnabled','Accept bookings'],['isReceivingEnabled','Receive at warehouse'],['isDispatchEnabled','Send goods']].map(([key,label])=><div className="toggle-row" key={key}><span>{label}</span><button disabled={!canManage} aria-label={`Toggle ${row.branch.name} ${label}`} className={`toggle ${control[key as ControlKey]?'on':''}`} onClick={()=>setPendingControl({row,key:key as ControlKey})}/></div>)}
          <div className="toggle-row"><span>Space warning</span><strong className="text-slate-700">{control.capacityAlertPercent}%</strong></div>
          {control.emergencyNotice&&<div className="mt-2 rounded-lg bg-amber-50 p-3 text-[10px] text-amber-800">{control.emergencyNotice}</div>}
        </div></div>
      })}</Card>

      <div className="settings-grid"><Card><SectionHeader title="Current managed prices" description="Price history and publishing stay in Sales → Shipping prices"/>{servicePriceItems.length ? <div className="side-list">{servicePriceItems.slice(0,6).map((item)=><div className="side-item" key={item.id}><div className="exception-icon tone-blue"><Gauge size={15}/></div><div className="side-item-copy"><strong>{item.name}</strong><span>{item.branch} · {item.category}</span></div><div className="text-right"><strong className="block text-[10.5px] text-slate-700">{money(item.price,item.currency)}</strong><span className="text-[9px] text-slate-400">{item.status}</span></div></div>)}</div> : <EmptyState compact icon={<Gauge size={18}/>} eyebrow="Pricing ready" title="No managed prices yet" description="Published service and add-on prices will appear here for the selected hub."/>}</Card>
        <aside className="space-y-3.5"><Card><SectionHeader title="Urgent branch notice" description="Published with the selected branch control"/><div className="form-section"><AppSelect disabled={!canManage} className="field-select" value={noticeBranchId} onChange={(event)=>{const id=event.target.value;setNoticeBranchId(id);setNotice(controlsQuery.data?.find((item)=>item.branch.id===id)?.control?.emergencyNotice??'')}}>{controlsQuery.data?.map((row)=><option key={row.branch.id} value={row.branch.id}>{row.branch.name}</option>)}</AppSelect><textarea disabled={!canManage} className="field-textarea mt-2" value={notice} onChange={(event)=>setNotice(event.target.value)} placeholder="Explain a delay, closure or operating restriction."/>{canManage&&<Button className="mt-2 w-full" disabled={!selectedNoticeRow||busy} onClick={()=>setNoticeOpen(true)}><BellRing size={14}/>Review and publish</Button>}</div></Card><div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-800"><ShieldCheck size={17}/><div><strong className="block text-[11px]">Protected controls</strong><p className="mt-1 text-[9.5px] leading-4">Every update uses the authenticated API and is recorded by staff auditing.</p></div></div></aside>
      </div>
    </div>
    <ConfirmDialog open={Boolean(pendingControl)} onClose={()=>setPendingControl(null)} onConfirm={()=>void confirmControl()} title="Change this branch control?" description={pendingControl?`${pendingControl.row.branch.name}: this service will be ${({...defaultControl,...pendingControl.row.control})[pendingControl.key]?'paused':'enabled'}.`:''} impact="This changes what staff can book or move through this branch." confirmLabel="Apply change" phrase="CONFIRM"/>
    <ConfirmDialog open={saveOpen} onClose={()=>setSaveOpen(false)} onConfirm={()=>{setSaveOpen(false);void saveCompany()}} title="Save company settings?" description="Check legal, tax and contact details before saving." impact="These details can appear on reports and client documents." confirmLabel="Save settings" phrase="SAVE"/>
    <ConfirmDialog open={noticeOpen} onClose={()=>setNoticeOpen(false)} onConfirm={()=>void publishNotice()} title="Publish this branch notice?" description={`${selectedNoticeRow?.branch.name??'Selected branch'} staff will see the updated operating message.`} impact="Incorrect information may delay bookings or cargo movement." confirmLabel="Publish notice" phrase="PUBLISH"/>
  </>
}
