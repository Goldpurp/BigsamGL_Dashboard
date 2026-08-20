import { AppSelect } from '../components/AppSelect'
import { BatteryCharging, Box, CircleAlert, Edit3, PackageCheck, Plus, Search, ShieldCheck, Truck, Warehouse } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Button, Card, ConfirmDialog, Drawer, EmptyState, ExportMenu, FilterBar, PageHeader, Pagination, ReadOnlyValue, StatusPill } from '../components/ui'
import { useApp } from '../context/AppContext'
import { useAuth } from '../context/AuthContext'
import { useOperations } from '../context/OperationsContext'
import { usePagination } from '../hooks/usePagination'
import { branchCurrencies, branchName } from '../lib/branch-scope'
import { money } from '../lib/format'
import { randomPublicReference } from '../lib/public-reference'
import type { Currency, ServicePriceCategory, ServicePriceItem } from '../types'

const defaultCategories: ServicePriceCategory[] = ['UK to Nigeria · Air','UK to Nigeria · Sea','Nigeria to UK/World · Air','Pallet & Container','B2B & Custom','Logistics add-ons']
const branches: ServicePriceItem['branch'][] = ['Manchester','Lagos','Guangzhou']
const categoryIcons = { Compliance:PackageCheck,Packaging:Box,'Special handling':BatteryCharging,Delivery:Truck,Storage:Warehouse,Other:CircleAlert }
const priceIcon = (category:string) => category.includes('Sea')||category.includes('Container')?Warehouse:category.includes('Air')?Truck:categoryIcons[category as keyof typeof categoryIcons]??CircleAlert

function PriceDrawer({ item,onClose }: { item:ServicePriceItem|'new'|null;onClose:()=>void }) {
  const { servicePriceItems,saveServicePrice }=useOperations();const { user }=useAuth();const { notify,branch:appBranch }=useApp()
  const categories=useMemo(()=>Array.from(new Set([...defaultCategories,...servicePriceItems.map((value)=>value.category)])),[servicePriceItems])
  const [name,setName]=useState('');const [code,setCode]=useState('');const [category,setCategory]=useState<ServicePriceCategory>('Special handling');const [description,setDescription]=useState('');const [price,setPrice]=useState('');const [currency,setCurrency]=useState<Currency>(branchCurrencies[appBranch==='all'?'manchester':appBranch]);const [branch,setBranch]=useState<ServicePriceItem['branch']>(branchName(appBranch==='all'?'manchester':appBranch));const [unit,setUnit]=useState('per item');const [taxIncluded,setTaxIncluded]=useState(false);const [confirm,setConfirm]=useState(false);const [saving,setSaving]=useState(false)
  useEffect(()=>{if(!item)return;if(item==='new'){const scopedBranch=appBranch==='all'?'manchester':appBranch;setName('');setCode('');setCategory('Special handling');setDescription('');setPrice('');setCurrency(branchCurrencies[scopedBranch]);setBranch(branchName(scopedBranch));setUnit('per item');setTaxIncluded(false)}else{setName(item.name);setCode(item.code);setCategory(item.category);setDescription(item.description);setPrice(String(item.price));setCurrency(item.currency);setBranch(item.branch);setUnit(item.unit);setTaxIncluded(item.taxIncluded)}},[appBranch,item])
  if(!item)return null
  const existing=item==='new'?undefined:item
  const duplicate=servicePriceItems.find((value)=>value.id!==existing?.id&&(value.code.toLowerCase()===code.trim().toLowerCase()||value.name.toLowerCase()===name.trim().toLowerCase())&&value.branch===branch)
  const valid=name.trim().length>2&&code.trim().length>2&&description.trim().length>5&&Number(price)>0&&unit.trim().length>2&&!duplicate
  const save=async()=>{const saved:ServicePriceItem={...existing,id:existing?.id??randomPublicReference('SPR-'),code:code.trim().toUpperCase(),name:name.trim(),category,description:description.trim(),priceKind:existing?.priceKind??'Fixed',price:Number(price),currency,branch,unit:unit.trim(),taxIncluded,status:existing?.status??'Active',updatedAt:'19 Jul 2026 · just now',updatedBy:user?.fullName??'Administrator'};setSaving(true);try{await saveServicePrice(saved);setConfirm(false);notify({title:'Service price saved',detail:`${saved.name} · ${money(saved.price,saved.currency)} ${saved.unit}`});onClose()}catch(error){notify({title:'Service price was not saved',detail:error instanceof Error?error.message:'Please try again.',tone:'danger'})}finally{setSaving(false)}}
  const setPriceBranch=(value:ServicePriceItem['branch'])=>{setBranch(value);if(value==='Lagos')setCurrency('NGN');if(value==='Manchester')setCurrency('GBP');if(value.startsWith('Guangzhou'))setCurrency('USD')}
  return <><Drawer open onClose={onClose} title={existing?'Edit service price':'Add service price'} description="Used for extra logistics charges and clear quotes" width="lg" footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!valid||saving} onClick={()=>setConfirm(true)}><ShieldCheck size={15}/>Review price</Button></>}><div className="form-section"><div className="form-grid"><div><label className="field-label">Item name</label><input className="field-input" value={name} onChange={(event)=>setName(event.target.value)} placeholder="e.g. Battery handling"/></div><div><label className="field-label">Short code</label><input className="field-input" value={code} onChange={(event)=>setCode(event.target.value)} placeholder="e.g. BAT-HND"/></div><div><label className="field-label">Category</label><AppSelect className="field-select" value={category} onChange={(event)=>setCategory(event.target.value as ServicePriceCategory)}>{categories.map((value)=><option key={value}>{value}</option>)}</AppSelect></div><div><label className="field-label">Hub</label><AppSelect className="field-select" value={branch} disabled onChange={(event)=>setPriceBranch(event.target.value as ServicePriceItem['branch'])}>{branches.map((value)=><option key={value}>{value}</option>)}</AppSelect></div><div><label className="field-label">Price</label><input className="field-input" type="number" min="0.01" step="0.01" value={price} onChange={(event)=>setPrice(event.target.value)} placeholder="0.00"/></div><div><span className="field-label">Hub currency</span><ReadOnlyValue value={currency}/></div><div><label className="field-label">Charged by</label><input className="field-input" value={unit} onChange={(event)=>setUnit(event.target.value)} placeholder="per box / per item / per day"/></div><div><label className="field-label">Tax</label><AppSelect className="field-select" value={taxIncluded?'Included':'Not included'} onChange={(event)=>setTaxIncluded(event.target.value==='Included')}><option>Not included</option><option>Included</option></AppSelect></div><div className="form-grid-full"><label className="field-label">Simple description</label><textarea className="field-textarea" value={description} onChange={(event)=>setDescription(event.target.value)} placeholder="Explain when this charge is used."/></div></div>{duplicate&&<div className="match-panel exact mt-4"><div className="match-panel-head"><CircleAlert size={17}/><div><strong>Matching price already exists</strong><span>{duplicate.name} uses {duplicate.code} for {duplicate.branch}. Edit that item instead.</span></div></div></div>}</div></Drawer><ConfirmDialog open={confirm} onClose={()=>setConfirm(false)} onConfirm={()=>void save()} title="Save this service price?" description="Quotes and invoices may use this price after the API is connected." impact={`${name} · ${price} ${currency} ${unit} · ${branch} · tax ${taxIncluded?'included':'not included'}`} phrase="PRICE" confirmLabel={saving?'Saving…':'Save service price'} pending={saving}/></>
}

export default function ServicePricingPage(){
  const { servicePriceItems,setServicePriceStatus }=useOperations()
  const { user,hasPermission }=useAuth()
  const { branch:appBranch,notify }=useApp()
  const [query,setQuery]=useState('')
  const [category,setCategory]=useState('All')
  const [status,setStatus]=useState('Active')
  const [selected,setSelected]=useState<ServicePriceItem|'new'|null>(null)
  const [statusItem,setStatusItem]=useState<ServicePriceItem|null>(null)
  const [statusSaving,setStatusSaving]=useState(false)
  const categories=useMemo(()=>Array.from(new Set([...defaultCategories,...servicePriceItems.map((value)=>value.category)])),[servicePriceItems])
  const canManage=hasPermission('settings:manage')
  const visible=useMemo(()=>servicePriceItems.filter((item)=>item.branch.toLowerCase().startsWith(appBranch==='guangzhou'?'guangzhou':appBranch)&&`${item.name} ${item.code} ${item.description}`.toLowerCase().includes(query.toLowerCase())&&(category==='All'||item.category===category)&&(status==='All'||item.status===status)),[appBranch,category,query,servicePriceItems,status])
  const pages=usePagination(visible,10,`${query}-${category}-${status}`)
  const rows=visible.map((item)=>({Code:item.code,Item:item.name,Category:item.category,Branch:item.branch,Price:item.price,Currency:item.currency,Unit:item.unit,Tax:item.taxIncluded?'Included':'Not included',Status:item.status,Updated:item.updatedAt,UpdatedBy:item.updatedBy}))
  const changeStatus=async()=>{if(!statusItem||statusSaving)return;const item=statusItem;setStatusSaving(true);try{await setServicePriceStatus(item.id,item.status==='Active'?'Inactive':'Active',user?.fullName??'Administrator');setStatusItem(null);notify({title:item.status==='Active'?'Service price turned off':'Service price reactivated',detail:`${item.code} · ${item.name}`})}catch(error){notify({title:'Service price status was not changed',detail:error instanceof Error?error.message:'Refresh the price list and try again.',tone:'danger'})}finally{setStatusSaving(false)}}
  const clear=()=>{setQuery('');setCategory('All');setStatus('Active')}

  return <>
    <PageHeader eyebrow="Finance · Service price list" title="Extra logistics charges, kept clear" description="Manage prices for batteries, NAFDAC support, boxes, delivery, storage and other add-on services by hub." actions={<><ExportMenu filename="service-price-list" rows={rows}/>{canManage&&<Button variant="primary" onClick={()=>setSelected('new')}><Plus size={15}/>Add price</Button>}</>}/>
    <div className="finance-control-strip"><ShieldCheck size={17}/><div><strong>Each hub keeps its own price list</strong><span>Manchester uses GBP, Lagos uses NGN and Guangzhou uses USD. Switch hubs to manage a different list.</span></div></div>
    <div className="mini-stat-grid">{categories.slice(0,4).map((value)=>{const Icon=priceIcon(value);return <Card className="mini-stat" key={value}><div className="mini-stat-head"><span>{value}</span><Icon size={15}/></div><strong>{servicePriceItems.filter((item)=>item.category===value&&item.status==='Active').length}</strong><small>Active price items</small></Card>})}</div>
    <FilterBar
      searchValue={query}
      onSearchChange={setQuery}
      searchPlaceholder="Search item, code or description…"
      selects={[
        { label:'Category', value:category, onChange:setCategory, options:['All',...categories] },
        { label:'State', value:status, onChange:setStatus, options:['All','Active','Inactive'] },
      ]}
      onClear={clear}
    />
    <Card className="data-card">{visible.length ? <div className="service-price-grid">{pages.pageItems.map((item)=>{const Icon=priceIcon(item.category);return <Card className="service-price-card" key={item.id}><div className="service-price-head"><div className="exception-icon tone-blue"><Icon size={16}/></div><StatusPill tone={item.status==='Active'?'green':'amber'}>{item.status}</StatusPill></div><span className="table-id">{item.code}</span><h3>{item.name}</h3><p>{item.description}</p><div className="service-price-value"><strong>{money(item.price,item.currency)}</strong><span>{item.unit}</span></div><div className="service-price-meta"><span>{item.branch}</span><span>Tax {item.taxIncluded?'included':'not included'}</span></div>{canManage&&<div className="service-price-actions"><Button size="sm" onClick={()=>setSelected(item)}><Edit3 size={13}/>Edit</Button><Button size="sm" variant={item.status==='Active'?'danger':'secondary'} onClick={()=>setStatusItem(item)}>{item.status==='Active'?'Turn off':'Reactivate'}</Button></div>}</Card>})}</div> : <EmptyState icon={<Search size={19}/>} eyebrow={servicePriceItems.length?'No filter results':'Pricing ready'} title={servicePriceItems.length?'No prices match':'No service prices yet'} description={servicePriceItems.length?'Clear a filter or choose another hub.':'Add the first hub price when the service is ready to publish.'} action={canManage ? <Button variant="primary" onClick={()=>setSelected('new')}><Plus size={14}/>Add service price</Button> : undefined}/>}<Pagination {...pages} itemLabel="prices"/></Card>
    <PriceDrawer item={selected} onClose={()=>setSelected(null)}/>
    <ConfirmDialog open={Boolean(statusItem)} onClose={()=>setStatusItem(null)} onConfirm={()=>void changeStatus()} title={`${statusItem?.status==='Active'?'Turn off':'Reactivate'} this price?`} description="The price record stays in history. Turning it off stops new use after the API is connected." impact={statusItem?`${statusItem.name} · ${money(statusItem.price,statusItem.currency)} ${statusItem.unit}`:''} phrase={statusItem?.status==='Active'?'STOP':'START'} confirmLabel={statusSaving?'Saving…':statusItem?.status==='Active'?'Turn off price':'Reactivate price'} pending={statusSaving}/>
  </>
}
