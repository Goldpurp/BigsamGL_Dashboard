import { Anchor, ChevronLeft, Clock3, Eye, EyeOff, MapPin, PackageCheck, RefreshCw, Send, ShieldCheck } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Avatar, Button, Card, ConfirmDialog, EmptyState, ExportMenu, PageHeader, SectionHeader, StatusPill } from '../components/ui'
import { MscTrackingPreview } from '../components/MscTrackingPreview'
import { useAuth } from '../context/AuthContext'
import { useOperations } from '../context/OperationsContext'
import { fetchMscTracking, isValidMscContainerNumber, usesLiveIntegrations, type MscReferenceType } from '../lib/integration-adapters'
import { maskedEmail, maskedPhone } from '../lib/format'
import type { ExternalCarrierUpdate, ShipmentStatus } from '../types'

const statuses: ShipmentStatus[] = ['Incoming','Pickup booked','In warehouse','Ready to leave','On the move','Delayed','Delivered']

export default function ShipmentTrackingPage() {
  const { shipmentId } = useParams()
  const navigate = useNavigate()
  const { user, hasPermission } = useAuth()
  const { shipments, manifests, customers, publishShipmentUpdate } = useOperations()
  const shipment = shipments.find((item) => item.id === shipmentId) ?? shipments[0]
  const manifest = manifests.find((item) => item.batchId === shipment.id || item.manifestNumber === shipment.batch || item.shipmentName === shipment.batch)
  const [status, setStatus] = useState<ShipmentStatus>(shipment.status)
  const [location, setLocation] = useState(shipment.location)
  const [note, setNote] = useState('')
  const [customerVisible, setCustomerVisible] = useState(true)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [carrierConfirmOpen, setCarrierConfirmOpen] = useState(false)
  const [provider, setProvider] = useState('MSC')
  const [referenceType, setReferenceType] = useState<MscReferenceType>('ContainerNumber')
  const [externalTracking, setExternalTracking] = useState(shipment.carrier?.externalTrackingNumber ?? '')
  const [carrierUpdate, setCarrierUpdate] = useState<ExternalCarrierUpdate | null>(null)
  const [fetchingCarrier, setFetchingCarrier] = useState(false)
  const validMscReference = referenceType !== 'ContainerNumber' ||
    isValidMscContainerNumber(externalTracking)
  const affected = useMemo(() => customers.filter((customer) => shipment.clientIds.includes(customer.id)), [shipment.clientIds])
  const publish = () => { publishShipmentUpdate({ shipmentId:shipment.id, status, location, note, customerVisible, actor:user?.fullName ?? 'Staff user' }); setConfirmOpen(false); setNote(''); setCarrierUpdate(null) }
  const exportRows = shipment.milestones.map((item) => ({ Date:item.timestamp, Status:item.status, Location:item.location, Update:item.note, 'Shown to customer':item.customerVisible ? 'Yes':'No', 'Changed by':item.editedBy }))

  const fetchCarrier = async () => {
    setCarrierConfirmOpen(false)
    if (usesLiveIntegrations && !manifest) return
    setFetchingCarrier(true)
    try {
      const update = await fetchMscTracking(manifest?.id ?? shipment.id, externalTracking, referenceType)
      setCarrierUpdate(update)
      setStatus(update.status)
      setLocation(update.location)
      setNote(`${update.title}. ${update.description} Expected delivery: ${update.estimatedDeliveryAt}.`)
      setCustomerVisible(true)
    } finally { setFetchingCarrier(false) }
  }

  return <>
    <Link className="text-link mb-3" to="/operations/tracking"><ChevronLeft size={14}/>Back to manifest tracking</Link>
    <PageHeader eyebrow={`${shipment.batch} · shared ${shipment.mode.toLowerCase()} load`} title={shipment.trackingNumber} description={`${shipment.route} · ${shipment.pieces} customer pieces · ${shipment.weight} · moved by a partner carrier`} actions={<><ExportMenu filename={`${shipment.trackingNumber}-history`} rows={exportRows}/><StatusPill>{shipment.status}</StatusPill></>}/>
    <div className="finance-control-strip"><ShieldCheck size={17}/><div><strong>Confirmed milestones—not live GPS</strong><span>BiGSAM publishes checked warehouse, customs and partner-carrier events so customers receive useful updates without claiming direct control of the ship or aircraft.</span></div></div>
    <div className="workspace-grid">
      <div className="space-y-3.5">
        <Card>
          <SectionHeader title="Third-party tracking" description="Fetch from the carrier, check it, then decide what clients see" action={<StatusPill tone="green">Live carrier</StatusPill>}/>
          <div className="tracking-provider">
            <div className="tracking-provider-head"><div className="integration-icon tone-blue"><Anchor size={19}/></div><div><strong>MSC container tracking</strong><span>Uses the BiGSAM server adapter. MSC credentials never enter the browser.</span></div></div>
            <div className="form-grid mt-4"><div><label className="field-label" htmlFor="carrier-provider">Carrier</label><select id="carrier-provider" className="field-select" value={provider} onChange={(event) => setProvider(event.target.value)}><option>MSC</option><option disabled>More carriers coming later</option></select></div><div><label className="field-label" htmlFor="msc-reference-type">Reference type</label><select id="msc-reference-type" className="field-select" value={referenceType} onChange={(event) => setReferenceType(event.target.value as MscReferenceType)}><option value="ContainerNumber">Container number</option><option value="BillOfLading">Bill of lading</option><option value="BookingNumber">Booking number</option></select></div><div><label className="field-label" htmlFor="external-tracking">MSC reference</label><input id="external-tracking" className="field-input" value={externalTracking} onChange={(event) => setExternalTracking(event.target.value.toUpperCase())} placeholder={referenceType === 'ContainerNumber' ? 'DFSU7298082':'Enter the MSC reference'}/>{externalTracking.trim() && !validMscReference && <small className="text-red-600">Use four letters and seven digits, for example DFSU7298082.</small>}</div></div>
            <div className="tracking-steps"><div><span>1</span>Fetch MSC data</div><div><span>2</span>Staff checks it</div><div><span>3</span>Publish to clients</div></div>
            <Button className="mt-4" loading={fetchingCarrier} disabled={!externalTracking.trim() || !validMscReference || provider !== 'MSC' || !hasPermission('operations:manage') || !manifest} onClick={() => setCarrierConfirmOpen(true)}><RefreshCw size={14}/>Fetch latest MSC event</Button>
          </div>
          {carrierUpdate && <div className="mt-4"><MscTrackingPreview update={carrierUpdate}/></div>}
        </Card>
        <Card><SectionHeader title="Shared-load history" description="Checked internal events and customer website updates"/>{shipment.milestones.length ? <div className="timeline">{shipment.milestones.map((item,index) => <div className="timeline-item" key={item.id}><div className={`timeline-marker ${index === 0 ? 'current':''}`}><PackageCheck size={13}/></div><div className="timeline-copy"><div><strong>{item.status}</strong><StatusPill tone={item.customerVisible ? 'green':'slate'}>{item.customerVisible ? 'Shown to client':'Internal only'}</StatusPill></div><p>{item.note}</p><span><MapPin size={11}/>{item.location} · <Clock3 size={11}/>{item.timestamp} · {item.editedBy}</span></div></div>)}</div> : <EmptyState compact icon={<Clock3 size={18}/>} eyebrow="Tracking history ready" title="No movement updates yet" description="The first checked warehouse or carrier event will start this permanent timeline."/>}</Card>
        <Card><SectionHeader title="Receiver details" description="Used only for delivery or hub pickup"/><div className="detail-list"><div className="detail-row"><span>Name</span><strong>{shipment.receiver.name}</strong></div><div className="detail-row"><span>Phone</span><strong>{shipment.receiver.phone}</strong></div><div className="detail-row"><span>Email</span><strong>{shipment.receiver.email}</strong></div><div className="detail-row"><span>Delivery</span><strong>{shipment.receiver.deliveryType}</strong></div>{shipment.receiver.deliveryType === 'Home delivery' && <div className="detail-row"><span>Address</span><strong>{shipment.receiver.address}</strong></div>}<div className="detail-row"><span>Invoice</span><strong>{shipment.receiver.invoiceNumber}</strong></div></div></Card>
      </div>
      <aside className="space-y-3.5">
        <Card><SectionHeader title="Publish a tracking update" description="Edit and check it before clients are told"/><div className="form-section"><label className="field-label" htmlFor="shipment-status">New status</label><select id="shipment-status" className="field-select" value={status} onChange={(event) => setStatus(event.target.value as ShipmentStatus)}>{statuses.map((item) => <option key={item}>{item}</option>)}</select><label className="field-label mt-3" htmlFor="shipment-location">Current location</label><input id="shipment-location" className="field-input" value={location} onChange={(event) => setLocation(event.target.value)}/><label className="field-label mt-3" htmlFor="shipment-note">Simple client update</label><textarea id="shipment-note" className="field-textarea" value={note} onChange={(event) => setNote(event.target.value)} placeholder="Example: The ship will leave one day later because of port checks."/><button className={`visibility-choice ${customerVisible ? 'active':''}`} onClick={() => setCustomerVisible((value) => !value)}>{customerVisible ? <Eye size={15}/>:<EyeOff size={15}/>}<span><strong>{customerVisible ? 'Show on customer website':'Keep internal only'}</strong><small>{customerVisible ? `This updates ${affected.length} clients.`:'Clients will not see this update.'}</small></span></button><Button variant="primary" className="mt-3 w-full" disabled={!note.trim() || !hasPermission('operations:manage')} onClick={() => setConfirmOpen(true)}><Send size={14}/>Review and publish</Button></div></Card>
        {shipment.carrier && <Card><SectionHeader title="Carrier link" description="Current external tracking binding"/><div className="detail-list"><div className="detail-row"><span>Carrier</span><strong>{shipment.carrier.provider}</strong></div><div className="detail-row"><span>Container</span><strong>{shipment.carrier.containerNumber}</strong></div><div className="detail-row"><span>Bill of lading</span><strong>{shipment.carrier.billOfLading}</strong></div><div className="detail-row"><span>Last fetch</span><strong>{shipment.carrier.lastSync}</strong></div></div></Card>}
        <Card><SectionHeader title="Customers in this shared load" description={`${affected.length} customers receive the same confirmed carrier update`}/>{affected.length ? <div className="side-list">{affected.map((customer) => <button className="side-item w-full text-left" key={customer.id} onClick={() => navigate(`/customers/${customer.id}/history`)}><Avatar initials={customer.initials} size="sm" tone="blue"/><div className="side-item-copy"><strong>{customer.name}</strong><span>{maskedPhone(customer.phone)} · {maskedEmail(customer.email)}</span></div></button>)}</div> : <EmptyState compact icon={<PackageCheck size={18}/>} eyebrow="Shared load ready" title="No customers linked yet" description="Attach customer shipments to this manifest before publishing a shared tracking update."/>}</Card>
      </aside>
    </div>
    <ConfirmDialog open={carrierConfirmOpen} onClose={() => setCarrierConfirmOpen(false)} onConfirm={() => void fetchCarrier()} title="Fetch this MSC shipment?" description={`${externalTracking} will be sent to the server-side MSC adapter as a ${referenceType}.`} impact="The fetched event remains an internal draft until a staff member checks and publishes it." phrase="FETCH" confirmLabel="Fetch MSC event"/>
    <ConfirmDialog open={confirmOpen} onClose={() => setConfirmOpen(false)} onConfirm={publish} title="Publish this cargo update?" description={`${affected.length} customers linked to ${shipment.batch} may see this checked milestone.`} impact={`${status} · ${location} · ${customerVisible ? 'Visible on the customer website and added to client history.':'Internal staff only.'}`} phrase={customerVisible ? 'PUBLISH':undefined} confirmLabel={customerVisible ? 'Publish update':'Save internal update'}/>
  </>
}
