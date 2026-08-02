import { Anchor, CircleAlert, Container, Link2, MapPin, Plane, RefreshCw, Search, Ship, ShieldCheck } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button, Card, EmptyState, ExportMenu, PageHeader, Pagination, StatusPill } from '../components/ui'
import { MscTrackingPreview } from '../components/MscTrackingPreview'
import { useApp } from '../context/AppContext'
import { useOperations } from '../context/OperationsContext'
import { usePagination } from '../hooks/usePagination'
import { fetchMscTracking, isValidMscContainerNumber, type MscReferenceType } from '../lib/integration-adapters'
import { userFacingError } from '../lib/api-client'
import type { ExternalCarrierUpdate } from '../types'

export default function OperationsTrackingPage() {
  const { manifests, shipments } = useOperations()
  const { notify } = useApp()
  const [query, setQuery] = useState('')
  const [mode, setMode] = useState('All')
  const [mscReference, setMscReference] = useState('')
  const [mscReferenceType, setMscReferenceType] = useState<MscReferenceType>('ContainerNumber')
  const [mscUpdate, setMscUpdate] = useState<ExternalCarrierUpdate | null>(null)
  const [mscFetching, setMscFetching] = useState(false)
  const validMscReference = mscReferenceType !== 'ContainerNumber' ||
    isValidMscContainerNumber(mscReference)
  const rows = useMemo(() => manifests.map((manifest) => {
    const shipment = shipments.find((item) => item.id === manifest.batchId || item.batch === manifest.manifestNumber || item.batch === manifest.shipmentName)
    const provider = shipment?.carrier?.provider ?? manifest.containerName ?? ''
    return { manifest, shipment, provider }
  }).filter(({ manifest, shipment, provider }) => (mode === 'All' || manifest.mode === mode) && `${manifest.manifestNumber} ${manifest.containerNumber ?? ''} ${manifest.airwayBillNumber} ${manifest.portOfLoading} ${manifest.portOfDischarge} ${provider} ${shipment?.status ?? ''} ${shipment?.location ?? ''}`.toLowerCase().includes(query.toLowerCase())), [manifests, mode, query, shipments])
  const pages = usePagination(rows, 10, `${query}-${mode}`)
  const connected = rows.filter((item) => item.shipment).length
  const delayed = rows.filter((item) => item.shipment?.status === 'Delayed').length
  const exportRows = rows.map(({ manifest, shipment, provider }) => ({ Manifest:manifest.manifestNumber, Invoices:manifest.lineItems.map((line) => line.invoiceNumber).filter(Boolean).join(', '), TransportReference:manifest.mode === 'Air' ? manifest.airwayBillNumber : manifest.containerNumber ?? '', Method:manifest.mode, Route:`${manifest.portOfLoading} → ${manifest.portOfDischarge}`, ShippingCompany:provider || 'Not connected', ExternalTracking:shipment?.carrier?.externalTrackingNumber ?? manifest.containerNumber ?? '', Status:shipment?.status ?? 'Not connected', LastKnownPlace:shipment?.location ?? '', ExpectedDate:shipment?.eta ?? manifest.clearedDate ?? 'To be confirmed', LastCarrierCheck:shipment?.carrier?.lastSync ?? '' }))
  const directMscMatch = useMemo(() => {
    const clean = mscReference.trim().toLowerCase()
    if (!clean) return null
    return rows.find(({ manifest, shipment }) => [
      manifest.containerNumber,
      manifest.airwayBillNumber,
      shipment?.carrier?.externalTrackingNumber,
      shipment?.carrier?.containerNumber,
      shipment?.carrier?.billOfLading,
    ].some((value) => value?.toLowerCase().includes(clean))) ?? null
  }, [mscReference, rows])
  const fetchDirectMsc = async () => {
    const clean = mscReference.trim().toUpperCase()
    if (!clean) return
    if (!validMscReference) {
      notify({ title:'Check the container number', detail:'Use four letters followed by seven digits, for example DFSU7298082.' })
      return
    }
    if (!directMscMatch?.manifest.id) {
      notify({ title:'Choose a manifest first', detail:'Live MSC sync must be attached to a BiGSAM shipment manifest before it can be fetched.' })
      return
    }
    setMscFetching(true)
    try {
      const update = await fetchMscTracking(directMscMatch?.manifest.id ?? 'direct-msc-lookup', clean, mscReferenceType)
      setMscUpdate(update)
      notify({ title:'MSC movement fetched', detail:`${clean} is now shown inside BiGSAM for staff review.` })
    } catch (error) {
      notify({ title:'MSC movement could not be fetched', detail:userFacingError(error), tone:'danger' })
    } finally {
      setMscFetching(false)
    }
  }
  return <>
    <PageHeader eyebrow="Operations · Tracking" title="Track every manifest shipment" description="Connect each manifest to the partner moving it, check carrier updates and publish only confirmed information to clients." actions={<><ExportMenu filename="manifest-shipment-tracking" rows={exportRows}/><Button onClick={() => notify({ title:'Tracking check ready', detail:`${connected} linked shipments can be checked from their individual tracking records.` })}><RefreshCw size={14}/>Check connected services</Button></>}/>
    <div className="finance-control-strip"><ShieldCheck size={17}/><div><strong>Third-party tracking stays server-side</strong><span>MSC and future carrier credentials are kept away from the browser. Staff check each fetched event before it reaches the customer website.</span></div></div>
    <Card className="msc-direct-panel">
      <div className="msc-direct-copy"><div className="integration-icon tone-blue"><Ship size={18}/></div><div><strong>Direct MSC lookup</strong><span>Enter the MSC container, booking or bill number. BiGSAM fetches the movement inside the app and keeps it internal until staff publish it.</span></div></div>
      <div className="msc-direct-form"><select className="field-select compact-select" aria-label="MSC reference type" value={mscReferenceType} onChange={(event) => setMscReferenceType(event.target.value as MscReferenceType)}><option value="ContainerNumber">Container number</option><option value="BillOfLading">Bill of lading</option><option value="BookingNumber">Booking number</option></select><div className="search-field"><Container size={15}/><input value={mscReference} onChange={(event) => setMscReference(event.target.value.toUpperCase())} placeholder={mscReferenceType === 'ContainerNumber' ? 'DFSU7298082':'Enter the MSC reference'}/></div><Button loading={mscFetching} disabled={!mscReference.trim() || !validMscReference || !directMscMatch} onClick={() => void fetchDirectMsc()}><RefreshCw size={14}/>Fetch MSC</Button></div>
      {mscReference.trim() && !validMscReference && <small className="text-red-600">Container numbers use four letters and seven digits, for example DFSU7298082.</small>}
      <div className="msc-direct-meta"><StatusPill tone="green">Live MSC adapter</StatusPill>{directMscMatch && <span>Matched to {directMscMatch.manifest.manifestNumber} · {directMscMatch.manifest.mode}</span>}</div>
      {mscUpdate && <MscTrackingPreview update={mscUpdate}/>}
    </Card>
    <div className="mini-stat-grid">{[
      {label:'Manifest shipments',value:String(manifests.length),meta:'Air and sea records',icon:Anchor},
      {label:'Tracking connected',value:String(manifests.filter((manifest) => shipments.some((item) => item.id === manifest.batchId || item.batch === manifest.manifestNumber || item.batch === manifest.shipmentName)).length),meta:'Ready for partner updates',icon:Link2},
      {label:'Needs connection',value:String(manifests.filter((manifest) => !shipments.some((item) => item.id === manifest.batchId || item.batch === manifest.manifestNumber || item.batch === manifest.shipmentName)).length),meta:'Connect the carrier when supplied',icon:CircleAlert},
      {label:'Delayed',value:String(delayed),meta:'Check and update linked clients',icon:CircleAlert},
    ].map((item) => { const Icon=item.icon; return <Card className="mini-stat" key={item.label}><div className="mini-stat-head"><span>{item.label}</span><Icon size={15}/></div><strong>{item.value}</strong><small>{item.meta}</small></Card> })}</div>
    <div className="toolbar"><div className="search-field"><Search size={15}/><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Shipment, carrier reference, manifest, company or place…"/></div><select className="field-select compact-select" aria-label="Tracking method" value={mode} onChange={(event) => setMode(event.target.value)}><option>All</option><option>Air</option><option>Sea</option></select></div>
    {rows.length ? <Card className="data-card"><div className="table-scroll"><table className="data-table"><thead><tr><th>Manifest</th><th>Method & route</th><th>Shipping company</th><th>Partner tracking</th><th>Latest move</th><th>Expected arrival</th><th/></tr></thead><tbody>{pages.pageItems.map(({ manifest, shipment, provider }) => <tr key={manifest.id}><td><span className="table-id">{manifest.manifestNumber}</span><strong className="block text-slate-700">{manifest.lineItems.length} customer shipment{manifest.lineItems.length === 1 ? '':'s'}</strong><small className="block text-slate-400">{manifest.mode === 'Air' ? 'Air Waybill' : 'Container'} · {(manifest.mode === 'Air' ? manifest.airwayBillNumber : manifest.containerNumber) || 'Not supplied'}</small></td><td><div className="entity-cell"><div className="grid size-7 place-items-center rounded-lg bg-slate-100 text-slate-600">{manifest.mode === 'Air' ? <Plane size={13}/>:<Ship size={13}/>}</div><div><strong>{manifest.mode}</strong><span>{manifest.portOfLoading} → {manifest.portOfDischarge}</span></div></div></td><td><strong>{provider || 'Not connected'}</strong><small className="block text-slate-400">{shipment?.carrier ? `${shipment.carrier.provider} service` : (manifest.mode === 'Air' ? manifest.airwayBillNumber : manifest.containerNumber) || 'Not supplied'}</small></td><td>{shipment ? <><StatusPill tone={shipment.status === 'Delayed' ? 'red' : shipment.status === 'Delivered' ? 'green':'blue'}>{shipment.status}</StatusPill><small className="block text-slate-400">{shipment.carrier?.externalTrackingNumber ?? shipment.trackingNumber}</small></> : <StatusPill tone="amber">Not connected</StatusPill>}</td><td>{shipment ? <><span className="inline-flex items-center gap-1"><MapPin size={11}/>{shipment.location}</span><small className="block text-slate-400">{shipment.carrier?.lastSync ?? 'Internal update'}</small></> : <span className="text-slate-400">No carrier update yet</span>}</td><td>{shipment?.eta ?? manifest.clearedDate ?? 'To be confirmed'}</td><td>{shipment ? <Link className="button button-secondary button-sm" to={`/operations/shipments/${shipment.id}`}>Open tracking</Link>:<Link className="button button-secondary button-sm" to={`/operations/manifests/${manifest.id}`}>Connect</Link>}</td></tr>)}</tbody></table></div><Pagination page={pages.page} pageSize={pages.pageSize} total={rows.length} onPageChange={pages.setPage} onPageSizeChange={pages.setPageSize} noun="tracked manifests"/></Card> : <Card><EmptyState icon={<Ship size={21}/>} eyebrow={manifests.length ? 'No filter results':'Tracking workspace ready'} title={manifests.length ? 'No tracked manifests match':'No manifests ready for tracking'} description={manifests.length ? 'Clear the search or choose another transport method.':'Create a dated Air or Sea manifest first. Carrier references and movement updates will then appear here.'} action={<Link className="button button-primary button-sm" to="/operations/manifests">Open manifests</Link>}/></Card>}
  </>
}
