import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { BellRing, CircleAlert, Gauge, Save, ShieldCheck } from 'lucide-react'
import { Button, Card, ConfirmDialog, EmptyState, PageHeader, SectionHeader, StatusPill } from '../components/ui'
import { useApp } from '../context/AppContext'
import { useOperations } from '../context/OperationsContext'
import { apiClient } from '../lib/api-client'
import { money } from '../lib/format'

interface CompanyProfile {
  legalName:string
  tradingName:string
  registrationNumber:string
  taxNumber:string
  website:string
  email:string
  phone:string
  registeredAddress:string
  baseCurrency:string
  timeZone:string
  logoStorageKey?:string|null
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
  legalName:'',tradingName:'',registrationNumber:'',taxNumber:'',website:'',
  email:'',phone:'',registeredAddress:'',baseCurrency:'GBP',timeZone:'Europe/London',
}
const defaultControl:BranchControl={
  isBookingEnabled:true,isReceivingEnabled:true,isDispatchEnabled:true,
  capacityAlertPercent:85,dailyCargoLimit:null,emergencyNotice:null,
}

export default function SettingsPage(){
  const {notify}=useApp()
  const {servicePriceItems}=useOperations()
  const queryClient=useQueryClient()
  const [company,setCompany]=useState<CompanyProfile>(emptyCompany)
  const [saveOpen,setSaveOpen]=useState(false)
  const [pendingControl,setPendingControl]=useState<{row:BranchControlRow;key:ControlKey}|null>(null)
  const [noticeBranchId,setNoticeBranchId]=useState('')
  const [notice,setNotice]=useState('')
  const [noticeOpen,setNoticeOpen]=useState(false)
  const [busy,setBusy]=useState(false)

  const profileQuery=useQuery({
    queryKey:['company-profile'],
    queryFn:()=>apiClient.request<CompanyProfile>('/api/company/profile'),
    staleTime:60_000,
  })
  const controlsQuery=useQuery({
    queryKey:['branch-controls'],
    queryFn:()=>apiClient.request<BranchControlRow[]>('/api/company/branches/controls'),
    staleTime:30_000,
  })

  useEffect(()=>{if(profileQuery.data)setCompany(profileQuery.data)},[profileQuery.data])
  useEffect(()=>{
    const first=controlsQuery.data?.[0]
    if(first&&!noticeBranchId){
      setNoticeBranchId(first.branch.id)
      setNotice(first.control?.emergencyNotice??'')
    }
  },[controlsQuery.data,noticeBranchId])

  const saveCompany=async()=>{
    setBusy(true)
    try{
      await apiClient.request('/api/company/profile',{method:'PUT',body:JSON.stringify(company)})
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

  return <>
    <PageHeader eyebrow="Settings" title="Company and branch controls" description="Live company details, service controls and published operating notices." actions={<Button variant="primary" disabled={busy||profileQuery.isLoading} onClick={()=>setSaveOpen(true)}><Save size={15}/>Save company details</Button>}/>
    {(profileQuery.isError||controlsQuery.isError)&&<div className="mb-3 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-red-700"><CircleAlert size={17}/><div><strong>Some settings could not be loaded.</strong><p className="mt-1 text-[10px]">No local placeholder values will be published. Refresh after checking the API connection.</p></div></div>}
    <div className="space-y-3.5">
      <Card><SectionHeader title="Company details" description="Used on reports, invoices and controlled company documents"/><div className="form-section"><div className="mb-4 flex items-center gap-3"><div className="grid size-14 place-items-center rounded-2xl bg-slate-900 text-xl font-extrabold text-white">B</div><div><strong className="block text-sm text-slate-800">{company.tradingName||'BiGSAM'}</strong><span className="text-[10px] text-slate-500">Logo storage is managed securely by the backend provider.</span></div></div><div className="form-grid">
        <div><label className="field-label" htmlFor="legal-name">Legal name</label><input id="legal-name" className="field-input" value={company.legalName} onChange={(event)=>setField('legalName',event.target.value)}/></div>
        <div><label className="field-label" htmlFor="trading-name">Trading name</label><input id="trading-name" className="field-input" value={company.tradingName} onChange={(event)=>setField('tradingName',event.target.value)}/></div>
        <div><label className="field-label" htmlFor="registration">Company registration</label><input id="registration" className="field-input" value={company.registrationNumber} onChange={(event)=>setField('registrationNumber',event.target.value)}/></div>
        <div><label className="field-label" htmlFor="tax-number">Tax / VAT number</label><input id="tax-number" className="field-input" value={company.taxNumber} onChange={(event)=>setField('taxNumber',event.target.value)}/></div>
        <div><label className="field-label" htmlFor="company-email">Company email</label><input id="company-email" className="field-input" type="email" value={company.email} onChange={(event)=>setField('email',event.target.value)}/></div>
        <div><label className="field-label" htmlFor="company-phone">Company phone</label><input id="company-phone" className="field-input" value={company.phone} onChange={(event)=>setField('phone',event.target.value)}/></div>
        <div><label className="field-label" htmlFor="website">Website</label><input id="website" className="field-input" type="url" value={company.website} onChange={(event)=>setField('website',event.target.value)}/></div>
        <div><label className="field-label" htmlFor="default-currency">Base currency</label><select id="default-currency" className="field-select" value={company.baseCurrency} onChange={(event)=>setField('baseCurrency',event.target.value)}><option>GBP</option><option>NGN</option><option>CNY</option><option>USD</option><option>EUR</option></select></div>
        <div><label className="field-label" htmlFor="timezone">Company time zone</label><select id="timezone" className="field-select" value={company.timeZone} onChange={(event)=>setField('timeZone',event.target.value)}><option>Europe/London</option><option>Africa/Lagos</option><option>Asia/Shanghai</option></select></div>
        <div className="form-grid-full"><label className="field-label" htmlFor="registered-address">Registered address</label><textarea id="registered-address" className="field-textarea" value={company.registeredAddress} onChange={(event)=>setField('registeredAddress',event.target.value)}/></div>
      </div></div></Card>

      <Card><SectionHeader title="Universal branch controls" description="Bookings, receiving and dispatch are enforced by the backend" action={<StatusPill tone={controlsQuery.isFetching?'amber':'green'}>{controlsQuery.data?.length??0} branches</StatusPill>}/>{controlsQuery.data?.map((row)=>{
        const control={...defaultControl,...row.control}
        const allOn=control.isBookingEnabled&&control.isReceivingEnabled&&control.isDispatchEnabled
        return <div className="branch-control" key={row.branch.id}><div className="branch-head"><div><strong>{row.branch.name}</strong><span className="block mt-1">{row.branch.timeZone} · {row.branch.code}</span></div><StatusPill tone={allOn?'green':'amber'}>{allOn?'All services on':'Some services paused'}</StatusPill></div><div className="control-list">
          {[['isBookingEnabled','Accept bookings'],['isReceivingEnabled','Receive at warehouse'],['isDispatchEnabled','Send goods']].map(([key,label])=><div className="toggle-row" key={key}><span>{label}</span><button aria-label={`Toggle ${row.branch.name} ${label}`} className={`toggle ${control[key as ControlKey]?'on':''}`} onClick={()=>setPendingControl({row,key:key as ControlKey})}/></div>)}
          <div className="toggle-row"><span>Space warning</span><strong className="text-slate-700">{control.capacityAlertPercent}%</strong></div>
          {control.emergencyNotice&&<div className="mt-2 rounded-lg bg-amber-50 p-3 text-[10px] text-amber-800">{control.emergencyNotice}</div>}
        </div></div>
      })}</Card>

      <div className="settings-grid"><Card><SectionHeader title="Current managed prices" description="Price history and publishing stay in Sales → Shipping prices"/>{servicePriceItems.length ? <div className="side-list">{servicePriceItems.slice(0,6).map((item)=><div className="side-item" key={item.id}><div className="exception-icon tone-blue"><Gauge size={15}/></div><div className="side-item-copy"><strong>{item.name}</strong><span>{item.branch} · {item.category}</span></div><div className="text-right"><strong className="block text-[10.5px] text-slate-700">{money(item.price,item.currency)}</strong><span className="text-[9px] text-slate-400">{item.status}</span></div></div>)}</div> : <EmptyState compact icon={<Gauge size={18}/>} eyebrow="Pricing ready" title="No managed prices yet" description="Published service and add-on prices will appear here for the selected hub."/>}</Card>
        <aside className="space-y-3.5"><Card><SectionHeader title="Urgent branch notice" description="Published with the selected branch control"/><div className="form-section"><select className="field-select" value={noticeBranchId} onChange={(event)=>{const id=event.target.value;setNoticeBranchId(id);setNotice(controlsQuery.data?.find((item)=>item.branch.id===id)?.control?.emergencyNotice??'')}}>{controlsQuery.data?.map((row)=><option key={row.branch.id} value={row.branch.id}>{row.branch.name}</option>)}</select><textarea className="field-textarea mt-2" value={notice} onChange={(event)=>setNotice(event.target.value)} placeholder="Explain a delay, closure or operating restriction."/><Button className="mt-2 w-full" disabled={!selectedNoticeRow||busy} onClick={()=>setNoticeOpen(true)}><BellRing size={14}/>Review and publish</Button></div></Card><div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-800"><ShieldCheck size={17}/><div><strong className="block text-[11px]">Protected controls</strong><p className="mt-1 text-[9.5px] leading-4">Every update uses the authenticated API and is recorded by staff auditing.</p></div></div></aside>
      </div>
    </div>
    <ConfirmDialog open={Boolean(pendingControl)} onClose={()=>setPendingControl(null)} onConfirm={()=>void confirmControl()} title="Change this branch control?" description={pendingControl?`${pendingControl.row.branch.name}: this service will be ${({...defaultControl,...pendingControl.row.control})[pendingControl.key]?'paused':'enabled'}.`:''} impact="This changes what staff can book or move through this branch." confirmLabel="Apply change" phrase="CONFIRM"/>
    <ConfirmDialog open={saveOpen} onClose={()=>setSaveOpen(false)} onConfirm={()=>{setSaveOpen(false);void saveCompany()}} title="Save company settings?" description="Check legal, tax and contact details before saving." impact="These details can appear on reports and client documents." confirmLabel="Save settings" phrase="SAVE"/>
    <ConfirmDialog open={noticeOpen} onClose={()=>setNoticeOpen(false)} onConfirm={()=>void publishNotice()} title="Publish this branch notice?" description={`${selectedNoticeRow?.branch.name??'Selected branch'} staff will see the updated operating message.`} impact="Incorrect information may delay bookings or cargo movement." confirmLabel="Publish notice" phrase="PUBLISH"/>
  </>
}
