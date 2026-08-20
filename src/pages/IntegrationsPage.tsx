import { useQuery } from '@tanstack/react-query'
import { CheckCircle2, CircleAlert, CloudCog, CloudUpload, CreditCard, Mail, MessageCircleMore, MessagesSquare, RefreshCw, Satellite, Smartphone, TriangleAlert } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button, Card, EmptyState, PageHeader, Pagination, SectionHeader, StatusPill } from '../components/ui'
import { usePagination } from '../hooks/usePagination'
import { apiClient } from '../lib/api-client'
import { visibleRecordReference } from '../lib/format'

interface IntegrationProvider {kind:string;provider:string;live:boolean}
interface IntegrationStatus {mode:string;providers:IntegrationProvider[]}
interface IntegrationMessage {
  id:string
  kind:string
  provider:string
  operation:string
  correlationId:string
  status:'Pending'|'Succeeded'|'Failed'
  processedAt:string
}
interface Paged<T>{items:T[];total?:number}

const iconByKind:Record<string,typeof Mail>={
  Email:Mail,Sms:Smartphone,WhatsApp:MessageCircleMore,Payment:CreditCard,
  CarrierTracking:Satellite,DocumentStorage:CloudUpload,
}

export default function IntegrationsPage(){
  const statusQuery=useQuery({
    queryKey:['integration-status'],
    queryFn:()=>apiClient.request<IntegrationStatus>('/api/integrations/status'),
    staleTime:30_000,
  })
  const messagesQuery=useQuery({
    queryKey:['integration-messages'],
    queryFn:()=>apiClient.request<Paged<IntegrationMessage>>('/api/integrations/messages?paged=true&page=1&pageSize=100&includeTotal=true'),
    staleTime:15_000,
  })
  const messages=(messagesQuery.data?.items??[]).map((item)=>({
    ...item,
    correlationId:visibleRecordReference(item.correlationId,'Service message'),
  }))
  const failures=messages.filter((item)=>item.status==='Failed')
  const successes=messages.filter((item)=>item.status==='Succeeded')
  const messagePages=usePagination(messages,10)
  const mode=statusQuery.data?.mode??'Unavailable'
  const live=mode.toLowerCase()==='live'
  const refresh=()=>Promise.all([statusQuery.refetch(),messagesQuery.refetch()])

  return <>
    <PageHeader eyebrow="Connections" title="Connected services" description="Live server configuration and searchable provider messages." actions={<Button disabled={statusQuery.isFetching||messagesQuery.isFetching} onClick={()=>void refresh()}><RefreshCw size={15}/>Refresh</Button>}/>
    <Card className="integration-banner"><TriangleAlert size={23}/><div><h2>{live?'Production providers are enabled':'Safe integration mode is active'}</h2><p>{live?'The API is using configured production providers. Secrets remain on the server.':`The API reports ${mode} mode. Third-party calls use approved local or disabled adapters.`}</p></div><StatusPill tone={live?'green':'amber'}>{mode}</StatusPill></Card>
    {(statusQuery.isError||messagesQuery.isError)&&<div className="mb-3 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-red-700"><CircleAlert size={17}/><div><strong>Connection status is unavailable.</strong><p className="mt-1 text-[10px]">No mock provider status is being substituted. Check the API and refresh.</p></div></div>}
    <div className="mini-stat-grid">{[
      {label:'Configured services',value:String(statusQuery.data?.providers.length??0),meta:`${mode} environment`,icon:CloudCog},
      {label:'Recent messages',value:String(messagesQuery.data?.total??messages.length),meta:'Up to the latest 100 shown',icon:MessagesSquare},
      {label:'Successful',value:String(successes.length),meta:'Recent provider operations',icon:CheckCircle2},
      {label:'Needs attention',value:String(failures.length),meta:'Failed provider operations',icon:CircleAlert},
    ].map((stat)=>{const Icon=stat.icon;return <Card className="mini-stat" key={stat.label}><div className="mini-stat-head"><span>{stat.label}</span><Icon size={15}/></div><strong>{stat.value}</strong><small>{stat.meta}</small></Card>})}</div>
    <div className="integration-grid mb-3.5">{statusQuery.data?.providers.map((provider)=>{
      const Icon=iconByKind[provider.kind]??CloudCog
      const last=messages.find((item)=>item.kind===provider.kind)
      return <Card className="integration-card" key={provider.kind}><div className="integration-head"><div className="integration-icon tone-green"><Icon size={18}/></div><StatusPill tone={provider.live?'green':'amber'}>{provider.live?'Live':'Safe mode'}</StatusPill></div><h3>{provider.kind.replace(/([a-z])([A-Z])/g,'$1 $2')}</h3><p>{provider.provider}</p><div className="integration-meta"><div><span>Last operation</span><strong>{last?new Date(last.processedAt).toLocaleString():'No message yet'}</strong></div><div><span>Message ID</span><strong>{last?.correlationId||'Not recorded'}</strong></div></div></Card>
    })}</div>
    <div className="workspace-grid"><Card className="data-card"><SectionHeader title="Recent service messages" description="Provider operations with permanent correlation IDs" action={<Link className="button button-secondary button-sm" to="/audit">View staff audit</Link>}/>{messages.length ? <div className="table-scroll"><table className="data-table"><thead><tr><th>Time</th><th>Channel</th><th>Operation</th><th>Provider</th><th>Message ID</th><th>Result</th></tr></thead><tbody>{messagePages.pageItems.map((item)=><tr key={item.id}><td>{new Date(item.processedAt).toLocaleString()}</td><td className="font-bold text-slate-700">{item.kind}</td><td>{item.operation}</td><td>{item.provider}</td><td className="table-id">{item.correlationId}</td><td><StatusPill tone={item.status==='Failed'?'red':item.status==='Pending'?'amber':'green'}>{item.status}</StatusPill></td></tr>)}</tbody></table></div> : <EmptyState compact icon={<MessagesSquare size={19}/>} eyebrow="Provider log ready" title="No service messages yet" description="Email, carrier, document and payment provider activity will appear here after the first operation."/>}<Pagination page={messagePages.page} total={messages.length} pageSize={messagePages.pageSize} noun="service messages" onPageChange={messagePages.setPage} onPageSizeChange={messagePages.setPageSize}/></Card><aside className="space-y-3"><Card><SectionHeader title="Production safety" description="Controlled by the backend"/><div className="side-list">{['Provider secrets stay on the server','Incoming webhooks require signatures','Environment headers prevent data mixing','Every call receives a correlation ID','Failures remain searchable'].map((item)=><div className="side-item" key={item}><div className="exception-icon tone-green"><CheckCircle2 size={15}/></div><div className="side-item-copy"><strong>{item}</strong><span>Enforced</span></div></div>)}</div></Card><Card><SectionHeader title="MSC container movement" description="Original MSC details remain private"/><p className="record-note">Connect and review MSC tracking from the shipment tracking workspace, then publish only approved BiGSAM updates to clients.</p><Link className="button button-primary button-sm mt-3 w-full" to="/operations/tracking">Open tracking</Link></Card></aside></div>
  </>
}
