import { useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { CircleAlert, Mail, Paperclip, Plus, RefreshCw, Search, Send, ShieldCheck, Users, X } from 'lucide-react'
import { Button, Card, ConfirmDialog, Drawer, EmptyState, PageHeader, Pagination, SectionHeader, StatusPill } from '../components/ui'
import { useOperations } from '../context/OperationsContext'
import { useBusinessOperations } from '../context/BusinessOperationsContext'
import { useApp } from '../context/AppContext'
import { usePagination } from '../hooks/usePagination'
import { apiClient } from '../lib/api-client'
import { maskedEmail } from '../lib/format'

type Purpose='General'|'Operational'|'Marketing'
interface Campaign {
  id:string
  campaignNumber:string
  name:string
  subject:string
  purpose:Purpose
  status:string
  scheduledFor?:string|null
  totalRecipients:number
  sentRecipients:number
  failedRecipients:number
  skippedRecipients:number
  createdAt:string
  completedAt?:string|null
}
interface Paged<T>{items:T[];total?:number}
interface Audience {
  allClients:boolean
  allContacts:boolean
  allSuppliers:boolean
  allActiveStaff:boolean
  customerIds:string[]
  contactIds:string[]
  supplierIds:string[]
  staffUserIds:string[]
  contactTypes:string[]
  excludeEmails:string[]
}
interface AudiencePreview {
  totalUniqueRecipients:number
  eligibleRecipients:number
  skippedRecipients:number
  duplicatesRemoved:number
  sampleTruncated:boolean
  sample:Array<{sourceType:string;sourceId:string;name:string;email:string;eligible:boolean;skipReason?:string|null}>
}
interface RecipientOption {key:string;kind:'customer'|'supplier'|'contact'|'staff';id:string;name:string;email:string}

const emptyAudience:Audience={
  allClients:false,allContacts:false,allSuppliers:false,allActiveStaff:false,
  customerIds:[],contactIds:[],supplierIds:[],staffUserIds:[],contactTypes:[],excludeEmails:[],
}

function toBase64(bytes:Uint8Array){
  let binary=''
  const chunk=0x8000
  for(let index=0;index<bytes.length;index+=chunk){
    binary+=String.fromCharCode(...bytes.subarray(index,index+chunk))
  }
  return btoa(binary)
}

export default function CommunicationsPage(){
  const {customers,staffMembers}=useOperations()
  const {suppliers,partnerContacts}=useBusinessOperations()
  const {notify}=useApp()
  const queryClient=useQueryClient()
  const [composeOpen,setComposeOpen]=useState(false)
  const [confirmOpen,setConfirmOpen]=useState(false)
  const [name,setName]=useState('')
  const [subject,setSubject]=useState('')
  const [body,setBody]=useState('')
  const [replyTo,setReplyTo]=useState('')
  const [purpose,setPurpose]=useState<Purpose>('Operational')
  const [audience,setAudience]=useState<Audience>(emptyAudience)
  const [files,setFiles]=useState<File[]>([])
  const [recipientQuery,setRecipientQuery]=useState('')
  const [preview,setPreview]=useState<AudiencePreview|null>(null)
  const [busy,setBusy]=useState(false)

  const campaignQuery=useQuery({
    queryKey:['email-broadcasts'],
    queryFn:()=>apiClient.request<Paged<Campaign>>('/api/communications/broadcasts?page=1&pageSize=100&includeTotal=true'),
    staleTime:15_000,
  })
  const campaigns=campaignQuery.data?.items??[]
  const campaignPages=usePagination(campaigns,10)

  const recipients=useMemo<RecipientOption[]>(()=>[
    ...customers.filter((item)=>item.email).map((item)=>({key:`customer:${item.id}`,kind:'customer' as const,id:item.id,name:item.name,email:item.email})),
    ...suppliers.filter((item)=>item.email).map((item)=>({key:`supplier:${item.id}`,kind:'supplier' as const,id:item.id,name:item.name,email:item.email})),
    ...partnerContacts.filter((item)=>item.email).map((item)=>({key:`contact:${item.id}`,kind:'contact' as const,id:item.id,name:item.name,email:item.email})),
    ...staffMembers.filter((item)=>item.email&&item.apiUserId).map((item)=>({key:`staff:${item.apiUserId}`,kind:'staff' as const,id:item.apiUserId!,name:item.name,email:item.email})),
  ],[customers,partnerContacts,staffMembers,suppliers])
  const shownRecipients=recipients.filter((item)=>`${item.name} ${item.email} ${item.kind}`.toLowerCase().includes(recipientQuery.toLowerCase())).slice(0,50)
  const selectedKeys=new Set([
    ...audience.customerIds.map((id)=>`customer:${id}`),
    ...audience.supplierIds.map((id)=>`supplier:${id}`),
    ...audience.contactIds.map((id)=>`contact:${id}`),
    ...audience.staffUserIds.map((id)=>`staff:${id}`),
  ])
  const allGroupSelected=audience.allClients||audience.allContacts||audience.allSuppliers||audience.allActiveStaff
  const hasAudience=allGroupSelected||selectedKeys.size>0
  const totalAttachmentBytes=files.reduce((sum,file)=>sum+file.size,0)
  const validFiles=files.length<=10&&files.every((file)=>(file.type.startsWith('image/')||file.type==='application/pdf')&&file.size<=20_000_000)&&totalAttachmentBytes<=25_000_000
  const valid=name.trim().length>=3&&subject.trim().length>=3&&body.trim().length>=10&&hasAudience&&validFiles

  const reset=()=>{
    setName('');setSubject('');setBody('');setReplyTo('');setPurpose('Operational')
    setAudience(emptyAudience);setFiles([]);setRecipientQuery('');setPreview(null)
  }
  const close=()=>{if(!busy){setComposeOpen(false);setConfirmOpen(false);reset()}}

  const setAll=(key:keyof Pick<Audience,'allClients'|'allContacts'|'allSuppliers'|'allActiveStaff'>,value:boolean)=>
    setAudience((current)=>({...current,[key]:value}))

  const toggleRecipient=(option:RecipientOption)=>{
    const field=option.kind==='customer'?'customerIds':option.kind==='supplier'?'supplierIds':option.kind==='contact'?'contactIds':'staffUserIds'
    setAudience((current)=>{
      const values=current[field]
      return {...current,[field]:values.includes(option.id)?values.filter((id)=>id!==option.id):[...values,option.id]}
    })
  }

  const review=async()=>{
    if(!valid)return
    setBusy(true)
    try{
      const result=await apiClient.request<AudiencePreview>('/api/communications/broadcasts/audience/preview',{
        method:'POST',body:JSON.stringify({purpose,audience}),
      })
      setPreview(result)
      setConfirmOpen(true)
    }catch(error){
      notify({title:'Audience could not be checked',detail:error instanceof Error?error.message:'Please try again.',tone:'warning'})
    }finally{setBusy(false)}
  }

  const createCampaign=async(queue:boolean)=>{
    setBusy(true)
    try{
      const campaign=await apiClient.request<Campaign>('/api/communications/broadcasts',{
        method:'POST',body:JSON.stringify({name:name.trim(),subject:subject.trim(),body:body.trim(),replyTo:replyTo.trim()||null,purpose,audience}),
      })
      for(const file of files){
        const bytes=new Uint8Array(await file.arrayBuffer())
        await apiClient.request(`/api/communications/broadcasts/${campaign.id}/attachments`,{
          method:'POST',
          body:JSON.stringify({fileName:file.name,contentType:file.type,sizeBytes:file.size,contentBase64:toBase64(bytes)}),
        })
      }
      if(queue){
        await apiClient.request(`/api/communications/broadcasts/${campaign.id}/queue`,{
          method:'POST',body:JSON.stringify({scheduledFor:null}),
        })
      }
      await queryClient.invalidateQueries({queryKey:['email-broadcasts']})
      notify({title:queue?'Broadcast queued':'Broadcast draft saved',detail:`${campaign.campaignNumber} · ${preview?.eligibleRecipients??0} eligible recipients.`})
      close()
    }catch(error){
      notify({title:'Broadcast was not completed',detail:error instanceof Error?error.message:'The draft remains available for review.',tone:'warning'})
    }finally{setBusy(false);setConfirmOpen(false)}
  }

  const retry=async(id:string)=>{
    setBusy(true)
    try{
      await apiClient.request(`/api/communications/broadcasts/${id}/retry-failed`,{method:'POST',body:JSON.stringify({})})
      await queryClient.invalidateQueries({queryKey:['email-broadcasts']})
      notify({title:'Failed deliveries queued again',detail:'Only failed recipients will be retried.'})
    }catch(error){notify({title:'Retry was not queued',detail:error instanceof Error?error.message:'Please try again.',tone:'warning'})}
    finally{setBusy(false)}
  }

  return <>
    <PageHeader eyebrow="Communications" title="Email broadcasts" description="Send one controlled email to selected clients, contacts, suppliers or staff—with pictures and PDF attachments." actions={<><Button disabled={campaignQuery.isFetching} onClick={()=>void campaignQuery.refetch()}><RefreshCw size={15}/>Refresh</Button><Button variant="primary" onClick={()=>setComposeOpen(true)}><Plus size={15}/>Create broadcast</Button></>}/>
    <div className="finance-control-strip"><ShieldCheck size={17}/><div><strong>Audience is resolved by the backend before sending</strong><span>Duplicate emails, consent rules, exclusions, attachments and delivery results remain auditable.</span></div></div>
    <div className="mini-stat-grid">{[
      {label:'Campaigns',value:String(campaignQuery.data?.total??campaigns.length),meta:'Draft and sent history',icon:Mail},
      {label:'Sent recipients',value:String(campaigns.reduce((sum,item)=>sum+item.sentRecipients,0)),meta:'Current campaign page',icon:Send},
      {label:'Failed deliveries',value:String(campaigns.reduce((sum,item)=>sum+item.failedRecipients,0)),meta:'Can be retried safely',icon:CircleAlert},
      {label:'Available contacts',value:String(recipients.length),meta:'With an email address',icon:Users},
    ].map((item)=>{const Icon=item.icon;return <Card className="mini-stat" key={item.label}><div className="mini-stat-head"><span>{item.label}</span><Icon size={15}/></div><strong>{item.value}</strong><small>{item.meta}</small></Card>})}</div>
    <Card className="data-card"><SectionHeader title="Broadcast history" description="Permanent delivery counts and campaign state"/>{campaigns.length ? <><div className="table-scroll"><table className="data-table"><thead><tr><th>Campaign</th><th>Purpose</th><th>Recipients</th><th>Delivery</th><th>Created</th><th>Status</th><th/></tr></thead><tbody>{campaignPages.pageItems.map((item)=><tr key={item.id}><td><span className="table-id">{item.campaignNumber}</span><strong className="block text-slate-700">{item.name}</strong><small>{item.subject}</small></td><td>{item.purpose}</td><td>{item.totalRecipients}<small className="block text-slate-400">{item.skippedRecipients} skipped</small></td><td><strong>{item.sentRecipients} sent</strong><small className="block text-slate-400">{item.failedRecipients} failed</small></td><td>{new Date(item.createdAt).toLocaleString()}</td><td><StatusPill tone={item.status==='Sent'?'green':item.status==='PartiallyFailed'?'red':item.status==='Draft'?'slate':'amber'}>{item.status}</StatusPill></td><td>{item.failedRecipients>0&&<Button size="sm" disabled={busy} onClick={()=>void retry(item.id)}>Retry failed</Button>}</td></tr>)}</tbody></table></div><Pagination {...campaignPages} itemLabel="campaigns"/></> : <EmptyState icon={<Mail size={21}/>} eyebrow="Communications ready" title="No broadcasts yet" description="Create the first targeted email when clients, suppliers, contacts or staff need an update." action={<Button variant="primary" onClick={()=>setComposeOpen(true)}><Plus size={14}/>Create first broadcast</Button>}/>}</Card>

    <Drawer open={composeOpen} onClose={close} title="Create email broadcast" description="Select whole groups or individual recipients" width="xl" footer={<><Button disabled={busy} onClick={close}>Cancel</Button><Button disabled={!valid||busy} onClick={()=>void createCampaign(false)}>Save draft</Button><Button variant="primary" disabled={!valid||busy} onClick={()=>void review()}><Send size={15}/>Review recipients</Button></>}>
      <div className="form-section"><SectionHeader title="Message" description="The subject and content are shared with the selected recipients"/><div className="form-grid mt-3"><div><label className="field-label" htmlFor="campaign-name">Internal campaign name</label><input id="campaign-name" className="field-input" value={name} onChange={(event)=>setName(event.target.value)} placeholder="July sea shipment update"/></div><div><label className="field-label" htmlFor="campaign-purpose">Purpose</label><select id="campaign-purpose" className="field-select" value={purpose} onChange={(event)=>setPurpose(event.target.value as Purpose)}><option>Operational</option><option>General</option><option>Marketing</option></select></div><div className="form-grid-full"><label className="field-label" htmlFor="campaign-subject">Email subject</label><input id="campaign-subject" className="field-input" value={subject} onChange={(event)=>setSubject(event.target.value)} maxLength={250}/></div><div className="form-grid-full"><label className="field-label" htmlFor="campaign-body">Message</label><textarea id="campaign-body" className="field-textarea min-h-40" value={body} onChange={(event)=>setBody(event.target.value)} maxLength={10000}/></div><div className="form-grid-full"><label className="field-label" htmlFor="reply-to">Reply-to email </label><input id="reply-to" className="field-input" type="email" value={replyTo} onChange={(event)=>setReplyTo(event.target.value)}/></div></div></div>
      <div className="form-section"><SectionHeader title="Audience groups" description="Choose one or more whole groups"/><div className="grid gap-2 sm:grid-cols-2">{[
        ['allClients','All clients'],['allContacts','All other contacts'],['allSuppliers','All suppliers'],['allActiveStaff','All active staff'],
      ].map(([key,label])=><label className="flex items-center gap-3 rounded-xl border border-slate-200 p-3 text-[11px] font-bold text-slate-700" key={key}><input type="checkbox" checked={audience[key as keyof Audience] as boolean} onChange={(event)=>setAll(key as keyof Pick<Audience,'allClients'|'allContacts'|'allSuppliers'|'allActiveStaff'>,event.target.checked)}/>{label}</label>)}</div></div>
      <div className="form-section"><SectionHeader title="Individual recipients" description={`${selectedKeys.size} specifically selected`}/><div className="search-field mb-3"><Search size={14}/><input value={recipientQuery} onChange={(event)=>setRecipientQuery(event.target.value)} placeholder="Search name, email or contact type…"/></div>{shownRecipients.length ? <div className="max-h-72 space-y-2 overflow-y-auto">{shownRecipients.map((item)=><label className="flex items-center gap-3 rounded-xl border border-slate-200 p-3" key={item.key}><input type="checkbox" checked={selectedKeys.has(item.key)} onChange={()=>toggleRecipient(item)}/><div className="min-w-0"><strong className="block text-[11px] text-slate-700">{item.name}</strong><span className="block truncate text-[9.5px] text-slate-400">{item.kind} · {maskedEmail(item.email)}</span></div></label>)}</div> : <EmptyState compact icon={<Users size={18}/>} eyebrow={recipients.length ? 'No search results':'Contact list ready'} title={recipients.length ? 'No recipients match':'No email recipients yet'} description={recipients.length ? 'Try a different name, email or contact type.':'Add customer, supplier, contact or staff email addresses before selecting individuals.'}/>}</div>
      <div className="form-section"><SectionHeader title="Picture and PDF attachments" description="Maximum 10 files, 20 MB each and 25 MB combined"/><label className="button button-secondary cursor-pointer"><Paperclip size={14}/>Choose attachments<input className="sr-only" type="file" multiple accept="image/png,image/jpeg,image/gif,image/webp,application/pdf" onChange={(event)=>setFiles(Array.from(event.target.files??[]))}/></label><div className="mt-3 space-y-2">{files.map((file)=><div className="flex items-center justify-between rounded-xl border border-slate-200 p-3" key={`${file.name}-${file.size}`}><div><strong className="block text-[10.5px] text-slate-700">{file.name}</strong><span className="text-[9px] text-slate-400">{(file.size/1_000_000).toFixed(2)} MB · {file.type}</span></div><button className="row-action" onClick={()=>setFiles((current)=>current.filter((item)=>item!==file))} aria-label={`Remove ${file.name}`}><X size={14}/></button></div>)}</div>{!validFiles&&<div className="issue-caution mt-3"><CircleAlert size={15}/><p>Remove unsupported or oversized files before continuing.</p></div>}</div>
    </Drawer>
    <ConfirmDialog open={confirmOpen} onClose={()=>setConfirmOpen(false)} onConfirm={()=>void createCampaign(true)} title="Queue this email broadcast?" description={`${preview?.eligibleRecipients??0} eligible recipient${preview?.eligibleRecipients===1?'':'s'} will receive “${subject}”.`} impact={`${preview?.skippedRecipients??0} recipients will be skipped and ${preview?.duplicatesRemoved??0} duplicate email addresses were removed. Once sending starts, delivered emails cannot be recalled.`} confirmLabel="Queue broadcast" phrase="SEND"/>
  </>
}
