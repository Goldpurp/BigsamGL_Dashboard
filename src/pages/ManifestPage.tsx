import { AppSelect } from '../components/AppSelect'
import { ArrowLeft, CalendarDays, CheckCircle2, CircleAlert, Clock3, Edit3, Eye, FilePlus2, FileSpreadsheet, LockKeyhole, MapPin, PackageCheck, Plane, Plus, Printer, RotateCcw, Scale, Search, Ship, ShieldCheck, SlidersHorizontal, Trash2, UserRound } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { AddressAutocomplete } from '../components/AddressAutocomplete'
import { Button, Card, ConfirmDialog, Drawer, EmptyState, ExportMenu, PageHeader, Pagination, PdfDownloadButton, ReadOnlyValue, RecordActionsMenu, SectionHeader, StatusPill } from '../components/ui'
import { useApp } from '../context/AppContext'
import { useAuth } from '../context/AuthContext'
import { useOperations } from '../context/OperationsContext'
import type { ServiceRouteOption } from '../data/service-routes'
import { usePagination } from '../hooks/usePagination'
import { apiClient, userFacingError } from '../lib/api-client'
import { money } from '../lib/format'
import {
  manifestIsInRegisterView,
  manifestOperationalLabel,
  manifestRegisterViews,
  type ManifestRegisterView,
} from '../lib/manifest-lifecycle'
import { randomDocumentNumber } from '../lib/public-reference'
import { shipmentIsAtOriginWarehouse } from '../lib/shipment-stage'
import {
  countryCodeFromText,
  countryNameFromCode,
  serviceRouteCorridorKey,
  shipmentMatchesManifest,
} from '../lib/manifest-corridor'
import {
  countryWithCode,
  estimatedManifestArrival,
  manifestDirection,
  publishedManifestDirection,
  routeCorridorCountryDisplay,
  routeDestinationDisplay,
  routeOriginHubName,
} from '../lib/manifest-routing'
import type { Currency, Manifest, ManifestLineItem, PaymentMethod } from '../types'

type ModeFilter = 'All' | Manifest['mode']
type ManifestChargeBasis = NonNullable<ManifestLineItem['chargeBasis']>

function originPlace(origin: ServiceRouteOption['origin']) {
  if (origin === 'lagos') return 'Lagos, Nigeria'
  if (origin === 'guangzhou') return 'Guangzhou, China'
  return 'Manchester, United Kingdom'
}

function destinationPlace(route: ServiceRouteOption) {
  if (route.manifestDestinationUsesFinalCountry)
    return countryNameFromCode(route.destinationCountries?.[0] ??
      countryCodeFromText(route.destinationCountry))
  return countryNameFromCode(route.manifestDestinationCountry ??
    countryCodeFromText(route.destinationCountry))
}

function routeByManifest(routes: ServiceRouteOption[], manifest?: Manifest | null) {
  if (!manifest) return routes[0]
  return routes.find((route) => route.id === manifest.serviceRouteId) ?? routes.find((route) =>
    route.mode === manifest.mode &&
    countryFromPlace(originPlace(route.origin)) === countryFromPlace(manifest.portOfLoading) &&
    (route.manifestDestinationUsesFinalCountry
      ? (route.destinationCountries ?? []).includes(
          countryCodeFromText(manifest.portOfDischarge))
      : countryCodeFromText(route.manifestDestinationCountry ?? route.destinationCountry) ===
          countryCodeFromText(manifest.portOfDischarge)),
  )
}

function nextManifestNumber(_manifests: Manifest[]) {
  return randomDocumentNumber('MNF')
}

function manifestDateLabel(value: string) {
  const date = new Date(`${value}T12:00:00`)
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(date)
}

function manifestDateTimeLabel(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat('en-GB', {
        weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
        hour: '2-digit', minute: '2-digit', hour12: false,
      }).format(date)
}

function arrivalPerformanceLabel(manifest: Manifest) {
  if (!manifest.actualArrivalAt)
    return manifest.isArrivalOverdue ? 'ETA reached — arrival update needed' : 'Awaiting arrival'

  const days = Math.abs(manifest.arrivalVarianceDays ?? 0)
  if (manifest.arrivalPerformance === 'On time' || days === 0) return 'Arrived on time'
  return `Arrived ${days} day${days === 1 ? '' : 's'} ${manifest.arrivalPerformance === 'Early' ? 'early' : 'late'}`
}

function arrivalPerformanceClass(manifest: Manifest) {
  if (manifest.isArrivalOverdue && !manifest.actualArrivalAt) return 'is-overdue'
  if (manifest.arrivalPerformance === 'Early') return 'is-early'
  if (manifest.arrivalPerformance === 'Late') return 'is-late'
  if (manifest.actualArrivalAt) return 'is-on-time'
  return 'is-pending'
}

function currentDateTimeLabel() {
  return new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date())
}

function currentIsoDate() {
  const now = new Date()
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000)
  return local.toISOString().slice(0, 10)
}

function cityFrom(address: string, route = '') {
  const text = `${address} ${route}`.toLowerCase()
  const knownCities = ['Lagos', 'Abuja', 'Manchester', 'Guangzhou', 'Liverpool', 'Port Harcourt']
  return knownCities.find((city) => text.includes(city.toLowerCase())) ?? route.split('→').at(-1)?.split(',')[0]?.trim() ?? ''
}

function countryFromPlace(place: string) {
  const value = place.toLowerCase()
  if (/(nigeria|lagos|abuja|apapa|port harcourt)/.test(value)) return 'Nigeria'
  if (/(china|guangzhou)/.test(value)) return 'China'
  if (/(united kingdom|manchester|liverpool|uk)/.test(value)) return 'United Kingdom'
  return place.split(',').at(-1)?.trim() || 'Not set'
}

function directionLabel(manifest: Manifest) {
  return manifestDirection(manifest)
}

function routeLaneLabel(manifest: Manifest) {
  return directionLabel(manifest)
}

function routeLabel(manifest: Manifest) {
  return manifest.portOfLoading && manifest.portOfDischarge
    ? directionLabel(manifest)
    : 'Country route not assigned'
}

function manifestReferenceLabel(mode: Manifest['mode']) {
  return mode === 'Air' ? 'Air Waybill number' : 'Container number'
}

function manifestReference(manifest: Manifest) {
  return manifest.mode === 'Air'
    ? manifest.airwayBillNumber
    : manifest.containerNumber
}

function manifestJourneyLabel(status: Manifest['trackingStatus']) {
  if (status === 'InTransit') return 'On the move'
  if (status === 'Delayed') return 'Delayed'
  if (status === 'Arrived') return 'Arrived'
  if (status === 'Delivered') return 'Delivered'
  return 'At warehouse'
}

function manifestJourneyTone(status: Manifest['trackingStatus']) {
  if (status === 'Delayed') return 'red' as const
  if (status === 'InTransit') return 'blue' as const
  if (status === 'Arrived' || status === 'Delivered') return 'green' as const
  return 'amber' as const
}

function manifestReportRows(manifest: Manifest) {
  return manifest.lineItems.map((item) => ({
    Date: manifest.manifestDate,
    InternalRecord: manifest.manifestNumber,
    Direction: routeLaneLabel(manifest),
    Route: routeLabel(manifest),
    Method: manifest.mode,
    Manifest: manifest.manifestNumber,
    ShippingCompany: manifest.containerName ?? '',
    TransportReference: manifestReference(manifest) ?? '',
    Invoice: item.invoiceNumber,
    Customer: item.clientName,
    CustomerEmail: item.clientEmail ?? '',
    Sender: item.senderName,
    Number: item.clientPhone ?? '',
    Receiver: item.receiverName ?? '',
    Handover: item.handoverMethod,
    DeliveryCategory: manifestDeliveryLabel(item),
    City: item.deliveryCity ?? '',
    Contents: item.contents ?? item.description,
    Quantity: item.pieceCount,
    ActualKg: item.verifiedWeightKg,
    CostWeightKg: item.chargeableWeightKg ?? item.verifiedWeightKg,
    Amount: item.amount ?? 0,
    Currency: item.currency ?? '',
    Payment: item.paymentType ?? '',
    ChargeBasis: item.chargeBasis ?? '',
    PricingBreakdown: item.chargeLines?.map((line) => `${line.type}: ${line.description}; ${line.boxSize ?? ''}; ${line.quantity} × ${line.unitPrice} = ${line.lineAmount}`).join(' | ') ?? '',
    DeliveryAddress: item.deliveryAddress ?? '',
  }))
}

function manifestDeliveryCategory(item: ManifestLineItem) {
  return item.deliveryCategory ??
    (item.handoverMethod === 'Pickup' ? 'HubCollection' : 'HubDelivery')
}

function manifestDeliveryLabel(item: ManifestLineItem) {
  switch (manifestDeliveryCategory(item)) {
    case 'OnwardDelivery': return 'Onward international'
    case 'HubDelivery': return 'Local hub delivery'
    default: return 'Hub pickup'
  }
}

function ManifestPartyCell({ item }: { item: ManifestLineItem }) {
  return (
    <div className="manifest-party-main manifest-full-value">
      <strong>{item.clientName}</strong>
      <small>{item.invoiceNumber || item.shipmentNumber || item.trackingNumber}</small>
    </div>
  )
}

function ManifestSheet({ manifest, onEditLine, onDeleteLine, onDownloadReport, readOnly = false }: { manifest: Manifest; onEditLine: (line: ManifestLineItem) => void; onDeleteLine: (line: ManifestLineItem) => void; onDownloadReport: () => void; readOnly?: boolean }) {
  const totals = manifest.lineItems.reduce((sum, item) => ({
    pieces: sum.pieces + item.pieceCount,
    amount: sum.amount + (item.amount ?? 0),
    outstanding: sum.outstanding + (item.outstanding ?? 0),
  }), { pieces: 0, amount: 0, outstanding: 0 })
  const currencies = [...new Set(manifest.lineItems.map((item) => item.currency).filter(Boolean))] as Currency[]
  const amountLabel = currencies.length === 1 ? money(totals.amount, currencies[0]) : currencies.length > 1 ? 'Separate currencies' : 'Not added'
  const outstandingLabel = currencies.length === 1 ? money(totals.outstanding, currencies[0]) : currencies.length > 1 ? 'Separate currencies' : 'Not added'
  return <Card className="manifest-sheet simple-manifest-sheet manifest-print-area">
    <div className="manifest-head"><div><span>BiGSAM Global Logistics</span><h2>Shipment manifest</h2><p>{manifest.manifestNumber}</p></div><div className="text-right"><StatusPill tone={manifest.operationalStatus === 'Closed' ? 'slate' : 'amber'}>{manifestOperationalLabel(manifest.operationalStatus)}</StatusPill><StatusPill tone={manifestJourneyTone(manifest.trackingStatus)}>{manifestJourneyLabel(manifest.trackingStatus)}</StatusPill><StatusPill tone={manifest.mode === 'Air' ? 'blue' : 'green'}>{manifest.mode}</StatusPill><small>{manifestDateLabel(manifest.manifestDate)}</small></div></div>
    <div className="manifest-meta"><div><span>Manifest date</span><strong>{manifestDateLabel(manifest.manifestDate)}</strong></div><div><span>{manifestReferenceLabel(manifest.mode)}</span><strong>{manifestReference(manifest) || 'Not added yet'}</strong></div><div><span>Expected arrival</span><strong>{manifest.clearedDate ? manifestDateLabel(manifest.clearedDate) : 'To be confirmed'}</strong></div><div><span>Actual arrival</span><strong>{manifest.actualArrivalAt ? manifestDateTimeLabel(manifest.actualArrivalAt) : 'Not arrived'}</strong><small className={`manifest-arrival-state ${arrivalPerformanceClass(manifest)}`}>{arrivalPerformanceLabel(manifest)}</small></div><div><span>Items / boxes</span><strong>{totals.pieces.toLocaleString()}</strong></div></div>
    <div className="manifest-delivery-legend">
      <span className="manifest-delivery-legend-pickup">Hub pickup</span>
      <span className="manifest-delivery-legend-local">Local hub delivery</span>
      <span className="manifest-delivery-legend-onward">Onward international</span>
    </div>
    <div className="table-scroll"><table className="data-table manifest-customer-table manifest-summary-table"><thead><tr><th>Shipment / customer</th><th>Delivery</th><th>Items / boxes</th><th>Amount</th><th>Outstanding</th><th className="no-print">Actions</th></tr></thead><tbody>{manifest.lineItems.map((item) => {
      const reference = item.invoiceNumber || item.shipmentNumber || item.trackingNumber
      const deliveryClass = manifestDeliveryCategory(item).toLowerCase()
      return <tr className={`manifest-line-row manifest-delivery-${deliveryClass}`} key={item.id} tabIndex={readOnly ? undefined : 0} onClick={() => { if (!readOnly) onEditLine(item) }} onKeyDown={(event) => { if (!readOnly && (event.key === 'Enter' || event.key === ' ')) onEditLine(item) }}><td><ManifestPartyCell item={item} /></td><td><span className={`manifest-delivery-badge manifest-delivery-badge-${deliveryClass}`}>{manifestDeliveryLabel(item)}</span></td><td>{item.pieceCount.toLocaleString()}</td><td><strong>{item.amount != null && item.currency ? money(item.amount, item.currency) : '—'}</strong></td><td><strong className={(item.outstanding ?? 0) > 0 ? 'text-red-600' : 'text-emerald-700'}>{item.outstanding != null && item.currency ? money(item.outstanding, item.currency) : '—'}</strong></td><td className="no-print">{readOnly ? <StatusPill tone="slate">Locked</StatusPill> : <div className="manifest-line-actions"><button className="row-action" aria-label={`Edit ${reference}`} onClick={(event) => { event.stopPropagation(); onEditLine(item) }}><Edit3 size={14} /></button><button className="row-action danger" aria-label={`Remove ${reference}`} onClick={(event) => { event.stopPropagation(); onDeleteLine(item) }}><Trash2 size={14} /></button></div>}</td></tr>
    })}</tbody></table></div>
    {manifest.lineItems.length ? <div className="manifest-totals manifest-commercial-totals"><div><span>Total items / boxes</span><strong>{totals.pieces.toLocaleString()}</strong></div><div><span>Total amount</span><strong>{amountLabel}</strong></div><div><span>Total outstanding</span><strong>{outstandingLabel}</strong></div><div className="no-print"><Button onClick={onDownloadReport}><FileSpreadsheet size={14} />Full report</Button></div></div> : <EmptyState compact className="manifest-empty-packages no-print" icon={<PackageCheck size={20}/>} eyebrow="Manifest ready" title="No customer shipments attached" description="New shipments enter their selected route manifest automatically. Removed shipments can be added back here."/>}
    <div className="manifest-foot no-print"><Scale size={15} /><span>The manifest keeps the customer shipment list, {manifest.mode === 'Air' ? 'Air Waybill' : 'container'}, date, quantities, total amount and outstanding balance together. The controlled report keeps the full operational detail.</span></div>
  </Card>
}

function ManifestRouteDates({ items, onOpen, onEdit, onReviseEta, onPrint, onReport }: {
  items: Manifest[]
  onOpen: (item: Manifest) => void
  onEdit: (item: Manifest) => void
  onReviseEta: (item: Manifest) => void
  onPrint: (item: Manifest) => void | Promise<void>
  onReport: (item: Manifest) => void | Promise<void>
}) {
  const dateGroups = Object.entries(items.reduce<Record<string, Manifest[]>>((result, item) => {
    ; (result[item.manifestDate] ??= []).push(item)
    return result
  }, {})).sort(([a], [b]) => b.localeCompare(a))

  return <div className="manifest-route-dates">{dateGroups.map(([date, datedItems]) => <section className="manifest-date-group" key={date}>
    <div className="manifest-date-heading"><div><CalendarDays size={16} /><div><strong>{manifestDateLabel(date)}</strong><span>{datedItems.length} manifest{datedItems.length === 1 ? '' : 's'} on this route</span></div></div></div>
    <Card className="data-card"><div className="table-scroll"><table className="data-table manifest-register-table"><thead><tr><th>Shipment manifest</th><th>Status</th><th>Air Waybill / Container</th><th>Arrival schedule</th><th>Customers</th><th>Items / boxes</th><th>Amount</th><th>Outstanding</th><th>Actions</th></tr></thead><tbody>{datedItems.map((item) => {
      const itemsOrBoxes = item.totalItemsOrBoxes ?? item.lineItems.reduce((sum, entry) => sum + entry.pieceCount, 0)
      const totalAmount = item.totalAmount ?? item.lineItems.reduce((sum, entry) => sum + (entry.amount ?? 0), 0)
      const totalOutstanding = item.totalOutstanding ?? item.lineItems.reduce((sum, entry) => sum + (entry.outstanding ?? 0), 0)
      const currencies = [...new Set(item.lineItems.map((entry) => entry.currency).filter(Boolean))] as Currency[]
      const amountLabel = currencies.length === 1 ? money(totalAmount, currencies[0]) : currencies.length > 1 ? 'Separate currencies' : '—'
      const outstandingLabel = currencies.length === 1 ? money(totalOutstanding, currencies[0]) : currencies.length > 1 ? 'Separate currencies' : '—'
      const customerList = item.lineItems.map((entry) => entry.clientName).join(', ')
      return <tr key={item.id} onClick={() => onOpen(item)}><td><span className="table-id manifest-full-value">{item.manifestNumber}</span><small className="block text-slate-400">{item.mode} · {routeLaneLabel(item)}</small></td><td><StatusPill tone={manifestJourneyTone(item.trackingStatus)}>{manifestJourneyLabel(item.trackingStatus)}</StatusPill><small className="block text-slate-400">{manifestOperationalLabel(item.operationalStatus)}</small></td><td><strong className="manifest-full-value">{manifestReference(item) || 'Not supplied'}</strong><small className="block text-slate-400">{manifestReferenceLabel(item.mode)}</small></td><td><div className="manifest-arrival-cell"><strong>{item.clearedDate ? manifestDateLabel(item.clearedDate) : 'To be confirmed'}</strong><small>Expected</small>{item.actualArrivalAt && <><strong>{manifestDateTimeLabel(item.actualArrivalAt)}</strong><small>Actual arrival</small></>}<span className={`manifest-arrival-state ${arrivalPerformanceClass(item)}`}>{arrivalPerformanceLabel(item)}</span></div></td><td><strong className="manifest-full-value">{customerList || 'No customers attached'}</strong></td><td><strong>{itemsOrBoxes.toLocaleString()}</strong></td><td><strong>{amountLabel}</strong></td><td><strong className={totalOutstanding > 0 ? 'text-red-600' : 'text-emerald-700'}>{outstandingLabel}</strong></td><td><RecordActionsMenu label="Select action" actions={[
        { label:'Open manifest', icon:Eye, onSelect:() => onOpen(item) },
        { label:'Edit manifest', icon:Edit3, disabled:item.operationalStatus === 'Closed', onSelect:() => onEdit(item) },
        { label:'Update expected arrival', icon:Clock3, onSelect:() => onReviseEta(item) },
        { label:'Download PDF', icon:Printer, onSelect:() => onPrint(item) },
        { label:'Download Excel', icon:FileSpreadsheet, onSelect:() => onReport(item) },
      ]}/></td></tr>
    })}</tbody></table></div><div className="table-footer"><span>{datedItems.length} manifest{datedItems.length === 1 ? '' : 's'} saved on this date</span><span>Air and Sea never share this table</span></div></Card>
  </section>)}</div>
}

function AttachShipmentsDrawer({ open, manifest, onClose }: { open: boolean; manifest: Manifest; onClose: () => void }) {
  const { manifests, invoices, customers, customerShipments, serviceRoutes, saveManifest } = useOperations()
  const { notify } = useApp()
  const { user } = useAuth()
  const [query, setQuery] = useState('')
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setQuery('')
    setSelectedIds([])
    setSaving(false)
  }, [open, manifest.id])

  const attachedShipmentNumbers = useMemo(() => new Set(manifests.flatMap((item) =>
    item.lineItems.flatMap((line) =>
      [line.shipmentNumber, line.trackingNumber, line.invoiceNumber]
        .filter((value): value is string => Boolean(value))))), [manifests])

  const eligibleShipments = useMemo(() => customerShipments.filter((shipment) => {
    if (attachedShipmentNumbers.has(shipment.id)) return false
    if (!shipment.invoiceNumber) return false
    if (!shipmentIsAtOriginWarehouse(shipment, manifests)) return false
    return shipmentMatchesManifest(shipment, manifest, serviceRoutes)
  }), [attachedShipmentNumbers, customerShipments, manifest, manifests, serviceRoutes])

  const visibleShipments = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase()
    if (!normalizedQuery) return eligibleShipments
    return eligibleShipments.filter((shipment) =>
      `${shipment.id} ${shipment.invoiceNumber ?? ''} ${shipment.customer} ${shipment.customerPhone ?? ''} ${shipment.route} ${shipment.contents ?? ''}`
        .toLowerCase()
        .includes(normalizedQuery))
  }, [eligibleShipments, query])

  const selectedShipments = useMemo(() =>
    eligibleShipments.filter((shipment) => selectedIds.includes(shipment.id)),
  [eligibleShipments, selectedIds])

  const toggleShipment = (shipmentId: string) => {
    setSelectedIds((current) => current.includes(shipmentId)
      ? current.filter((id) => id !== shipmentId)
      : [...current, shipmentId])
  }

  const toggleVisible = () => {
    const visibleIds = visibleShipments.map((shipment) => shipment.id)
    const allVisibleSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id))
    setSelectedIds((current) => allVisibleSelected
      ? current.filter((id) => !visibleIds.includes(id))
      : [...new Set([...current, ...visibleIds])])
  }

  const attachSelected = async () => {
    if (!selectedShipments.length || saving) return
    setSaving(true)
    const timestamp = Date.now()
    const newLines = selectedShipments.map((shipment, index): ManifestLineItem => {
      const invoice = invoices.find((item) => item.id === shipment.invoiceNumber)
      const customer = customers.find((item) => item.id === (shipment.clientId ?? invoice?.customerId))
      const amount = invoice?.amount ?? shipment.amount
      const actualWeight = shipment.actualWeightKg ?? 0
      const chargedWeight = shipment.chargeableWeightKg ?? actualWeight
      const description = shipment.contents || shipment.description || 'Shipment items'
      const chargeBasis: ManifestChargeBasis = shipment.pricingMethod === 'Weight'
        ? 'Air kilograms'
        : shipment.service === 'Sea freight' ? 'Sea boxes & items' : 'Fixed items'
      const boxCount = shipment.boxes?.reduce((sum, box) => sum + box.quantity, 0) ?? 0
      const chargeLines: NonNullable<ManifestLineItem['chargeLines']> = shipment.pricingMethod === 'Weight'
        ? [{ type:'Air weight', description, quantity:Math.max(shipment.pieces, 1), unitPrice:amount / Math.max(chargedWeight, 1), actualWeightKg:actualWeight, billableWeightKg:chargedWeight, lineAmount:amount }]
        : shipment.boxes?.length
          ? shipment.boxes.map((box) => ({ type:'Sea box' as const, description, boxSize:box.size, quantity:box.quantity, unitPrice:amount / Math.max(boxCount, 1), lineAmount:(amount / Math.max(boxCount, 1)) * box.quantity }))
          : [{ type:'Fixed item', description, quantity:Math.max(shipment.pieces, 1), unitPrice:amount / Math.max(shipment.pieces, 1), lineAmount:amount }]
      return {
        id:`MNF-L-${timestamp}-${index}`,
        markerCode:`SGMC-${String(timestamp + index).slice(-5)}`,
        trackingNumber:shipment.id,
        shipmentNumber:shipment.invoiceNumber ?? shipment.id,
        clientName:shipment.customer,
        clientEmail:shipment.customerEmail || invoice?.customerEmail || customer?.email || '',
        senderName:invoice?.customerContactName || customer?.name || shipment.customer,
        clientPhone:shipment.customerPhone || invoice?.customerPhone || customer?.phone || '',
        receiverName:shipment.receiver?.name || shipment.customer,
        handoverMethod:shipment.handoverMethod || 'Pickup',
        description,
        contents:description,
        pieceCount:Math.max(shipment.pieces, 1),
        verifiedWeightKg:actualWeight,
        chargeableWeightKg:chargedWeight,
        volumeCbm:0,
        invoiceNumber:invoice?.id ?? shipment.invoiceNumber,
        amount,
        outstanding:invoice?.balance ?? Math.max(amount - shipment.amountPaid - (shipment.creditApplied ?? 0), 0),
        currency:invoice?.currency ?? shipment.currency,
        paymentType:invoice?.paymentMethod ?? shipment.paymentMethod ?? 'Bank transfer',
        chargeBasis,
        chargeLines,
        deliveryAddress:shipment.deliveryAddress || '',
        deliveryCity:shipment.deliveryCity || shipment.city || cityFrom(shipment.route, shipment.route),
      }
    })
    try {
      await saveManifest({
        ...manifest,
        capiumInvoiceNumber:manifest.capiumInvoiceNumber || newLines[0]?.invoiceNumber,
        lineItems:[...manifest.lineItems, ...newLines],
        updatedAt:'just now',
        updatedBy:user?.fullName ?? 'Operations staff',
      })
      notify({
        title:`${newLines.length} shipment${newLines.length === 1 ? '' : 's'} attached`,
        detail:`Added to ${manifest.manifestNumber} · ${manifest.mode} · ${manifestReference(manifest) || `${manifestReferenceLabel(manifest.mode)} pending`}.`,
      })
      onClose()
    } catch (error) {
      notify({ title:'Shipments were not attached', detail:userFacingError(error), tone:'danger' })
    } finally {
      setSaving(false)
    }
  }

  const ModeIcon = manifest.mode === 'Air' ? Plane : Ship
  const allVisibleSelected = visibleShipments.length > 0 && visibleShipments.every((shipment) => selectedIds.includes(shipment.id))

  return <Drawer
    open={open}
    onClose={onClose}
    title="Select shipments for this manifest"
    description={`${manifest.manifestNumber} · ${manifest.mode} · ${manifestDateLabel(manifest.manifestDate)}`}
    width="lg"
    footer={<>
      <div className="manifest-selection-footer-count" aria-live="polite"><strong>{selectedShipments.length}</strong><span>selected</span></div>
      <Button onClick={onClose}>Cancel</Button>
      <Button variant="primary" disabled={!selectedShipments.length || saving} onClick={attachSelected}>
        <CheckCircle2 size={15}/>{saving ? 'Attaching…' : `Attach ${selectedShipments.length || ''} shipment${selectedShipments.length === 1 ? '' : 's'}`}
      </Button>
    </>}
  >
    <div className={`manifest-selection-summary ${manifest.mode.toLowerCase()}`}>
      <div className="manifest-selection-mode"><ModeIcon size={22}/><div><span>Shipping method</span><strong>{manifest.mode} only</strong></div></div>
      <div><span>Country route</span><strong>{routeLaneLabel(manifest)}</strong></div>
      <div><span>{manifestReferenceLabel(manifest.mode)}</span><strong>{manifestReference(manifest) || 'Not supplied'}</strong></div>
      <div><span>Manifest date</span><strong>{manifestDateLabel(manifest.manifestDate)}</strong></div>
    </div>

    <div className="manifest-selection-toolbar">
      <div className="search-field"><Search size={16}/><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search invoice, customer, phone or contents…"/></div>
      <Button disabled={!visibleShipments.length} onClick={toggleVisible}>{allVisibleSelected ? 'Clear visible' : 'Select all visible'}</Button>
    </div>

    <div className="manifest-selection-counts">
      <span><strong>{eligibleShipments.length}</strong> matching {manifest.mode.toLowerCase()} shipment{eligibleShipments.length === 1 ? '' : 's'}</span>
      <span><strong>{selectedShipments.length}</strong> selected</span>
    </div>

    {visibleShipments.length ? <div className="manifest-shipment-picker" role="group" aria-label={`Select ${manifest.mode} shipments`}>
      {visibleShipments.map((shipment) => {
        const selected = selectedIds.includes(shipment.id)
        return <label className={`manifest-shipment-choice ${selected ? 'selected' : ''}`} key={shipment.id}>
          <input type="checkbox" checked={selected} onChange={() => toggleShipment(shipment.id)}/>
          <span className="manifest-choice-check" aria-hidden="true"><CheckCircle2 size={17}/></span>
          <span className="manifest-choice-person"><strong>{shipment.customer}</strong><small>{shipment.customerPhone || 'No phone supplied'}</small></span>
          <span className="manifest-choice-reference"><strong>{shipment.invoiceNumber || shipment.id}</strong><small>{shipment.route}</small></span>
          <span className="manifest-choice-items"><strong>{shipment.pieces.toLocaleString()} item{shipment.pieces === 1 ? '' : 's'}</strong><small>{shipment.contents || shipment.description || 'No contents added'}</small></span>
          <span className="manifest-choice-amount"><strong>{money(shipment.amount, shipment.currency)}</strong><small>{shipment.paymentStatus}</small></span>
        </label>
      })}
    </div> : <EmptyState compact className="manifest-selection-empty" icon={<PackageCheck size={20}/>} eyebrow={eligibleShipments.length ? 'No search results':'Manifest ready'} title={eligibleShipments.length ? 'No shipment matches this search' : `No unassigned ${manifest.mode.toLowerCase()} shipment matches this country route`} description={eligibleShipments.length ? 'Clear the search to see the available shipments.' : 'Create the customer shipment first. It will appear here when its countries and Air/Sea method match this manifest.'}/>} 
  </Drawer>
}

function ManifestEditor({ open, manifest, initialLineId, onClose }: { open: boolean; manifest: Manifest | null; initialLineId?: string | null; onClose: () => void }) {
  const { manifests, invoices, customers, customerShipments, serviceRoutes, saveManifest } = useOperations()
  const { notify } = useApp()
  const { user } = useAuth()
  const editorMode = !manifest ? 'new' : initialLineId === undefined ? 'shipment' : initialLineId === null ? 'add-package' : 'edit-package'
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [manifestDate, setManifestDate] = useState(currentIsoDate)
  const [clearedDate, setClearedDate] = useState('')
  const [selectedRouteId, setSelectedRouteId] = useState('')
  const [mode, setMode] = useState<Manifest['mode']>('Air')
  const [origin, setOrigin] = useState('Manchester, United Kingdom')
  const [destination, setDestination] = useState('Lagos, Nigeria')
  const [shippingCompany, setShippingCompany] = useState('')
  const [entryId, setEntryId] = useState('')
  const [sourceShipmentId, setSourceShipmentId] = useState('')
  const [invoiceNumber, setInvoiceNumber] = useState('')
  const [clientName, setClientName] = useState('')
  const [clientEmail, setClientEmail] = useState('')
  const [senderName, setSenderName] = useState('')
  const [clientPhone, setClientPhone] = useState('')
  const [receiverName, setReceiverName] = useState('')
  const [receiverPhone, setReceiverPhone] = useState('')
  const [receiverEmail, setReceiverEmail] = useState('')
  const [handoverMethod, setHandoverMethod] = useState<ManifestLineItem['handoverMethod']>('Pickup')
  const [description, setDescription] = useState('')
  const [quantity, setQuantity] = useState('')
  const [actualKg, setActualKg] = useState('')
  const [costWeightKg, setCostWeightKg] = useState('')
  const [amount, setAmount] = useState('')
  const [currency, setCurrency] = useState<Currency>('GBP')
  const [paymentType, setPaymentType] = useState<PaymentMethod>('Bank transfer')
  const [paymentReference, setPaymentReference] = useState('')
  const [referralId, setReferralId] = useState('')
  const [invoiceIssuedAt, setInvoiceIssuedAt] = useState(currentDateTimeLabel())
  const [deliveryAddress, setDeliveryAddress] = useState('')
  const [deliveryCity, setDeliveryCity] = useState('')
  const [chargeBasis, setChargeBasis] = useState<ManifestChargeBasis>('Air kilograms')
  const manifestRouteOptions = useMemo(() => {
    const corridors = new Map<string, ServiceRouteOption>()
    serviceRoutes.forEach((route) => {
      const key = serviceRouteCorridorKey(route)
      if (!corridors.has(key)) corridors.set(key, route)
    })
    return [...corridors.values()].sort((first, second) =>
      serviceRouteCorridorKey(first).localeCompare(serviceRouteCorridorKey(second)))
  }, [serviceRoutes])
  const selectedRoute = serviceRoutes.find((route) => route.id === selectedRouteId)
  const destinationCountryOptions = selectedRoute?.manifestDestinationUsesFinalCountry
    ? selectedRoute.destinationCountries ?? []
    : []
  const changeManifestDate = (value: string) => {
    setManifestDate(value)
    if (selectedRoute) setClearedDate(estimatedManifestArrival(value, selectedRoute.timing))
  }
  const clearPackage = () => {
    setEntryId(''); setSourceShipmentId(''); setInvoiceNumber(''); setClientName(''); setClientEmail(''); setSenderName(''); setClientPhone(''); setReceiverName(''); setReceiverPhone(''); setReceiverEmail(''); setHandoverMethod('Pickup'); setDescription(''); setQuantity(''); setActualKg(''); setCostWeightKg(''); setAmount(''); setCurrency('GBP'); setPaymentType('Bank transfer'); setPaymentReference(''); setReferralId(''); setInvoiceIssuedAt(currentDateTimeLabel()); setDeliveryAddress(''); setDeliveryCity(''); setChargeBasis((manifest?.mode ?? mode) === 'Air' ? 'Air kilograms' : 'Sea boxes & items')
  }
  useEffect(() => {
    if (!open) return
    setConfirmOpen(false)
    const activeRoute = routeByManifest(serviceRoutes, manifest)
    const activeManifestDate = manifest?.manifestDate ?? currentIsoDate()
    setManifestDate(activeManifestDate)
    setSelectedRouteId(activeRoute?.id ?? manifest?.serviceRouteId ?? '')
    setMode(manifest?.mode ?? activeRoute?.mode ?? 'Air')
    setOrigin(manifest?.portOfLoading ?? (activeRoute ? originPlace(activeRoute.origin) : ''))
    setDestination(manifest?.portOfDischarge ?? (activeRoute ? destinationPlace(activeRoute) : ''))
    setClearedDate(manifest?.clearedDate ??
      (activeRoute ? estimatedManifestArrival(activeManifestDate, activeRoute.timing) : ''))
    setShippingCompany(manifest ? manifestReference(manifest) ?? '' : '')
    clearPackage()
    if (manifest && editorMode === 'edit-package') {
      const line = manifest.lineItems.find((item) => item.id === initialLineId)
      if (!line) return
      const invoice = invoices.find((item) => item.id === line.invoiceNumber)
      const customer = invoice && customers.find((item) => item.id === invoice.customerId)
      setEntryId(line.id); setSourceShipmentId(line.invoiceNumber ?? line.shipmentNumber ?? line.trackingNumber); setInvoiceNumber(line.invoiceNumber ?? line.shipmentNumber ?? line.trackingNumber); setClientName(line.clientName); setClientEmail(line.clientEmail || invoice?.customerEmail || customer?.email || ''); setSenderName(line.senderName || invoice?.customerContactName || customer?.name || ''); setClientPhone(line.clientPhone || invoice?.customerPhone || customer?.phone || ''); setReceiverName(line.receiverName || line.clientName); setReceiverPhone(line.receiverPhone ?? ''); setReceiverEmail(line.receiverEmail ?? ''); setHandoverMethod(line.handoverMethod); setDescription(line.contents ?? line.description); setQuantity(String(line.pieceCount)); setActualKg(line.verifiedWeightKg > 0 ? String(line.verifiedWeightKg) : ''); setCostWeightKg((line.chargeableWeightKg ?? 0) > 0 ? String(line.chargeableWeightKg) : ''); setAmount(String(line.amount ?? invoice?.amount ?? '')); setCurrency(line.currency ?? invoice?.currency ?? 'GBP'); setPaymentType(line.paymentType ?? invoice?.paymentMethod ?? 'Bank transfer'); setPaymentReference(invoice?.paymentReference ?? 'Not recorded'); setReferralId(invoice?.referredByCustomerId ?? ''); setInvoiceIssuedAt(invoice?.issued ?? currentDateTimeLabel()); setDeliveryAddress(line.deliveryAddress ?? ''); setDeliveryCity(line.deliveryCity ?? cityFrom(line.deliveryAddress ?? '')); setChargeBasis(line.chargeBasis ?? (manifest.mode === 'Air' ? 'Air kilograms' : 'Sea boxes & items'))
    }
  }, [open, manifest?.id, initialLineId, serviceRoutes])

  const actual = Number(actualKg)
  const costWeight = Number(costWeightKg)
  const effectiveCostWeight = Math.max(actual, costWeight || actual)
  const weightError = actual > 0 && effectiveCostWeight > 0 && effectiveCostWeight < actual
  const attachedShipmentNumbers = new Set(manifests.flatMap((item) =>
    item.lineItems.flatMap((line) =>
      [line.shipmentNumber, line.trackingNumber, line.invoiceNumber]
        .filter((value): value is string => Boolean(value)))))
  const eligibleCustomerShipments = manifest ? customerShipments.filter((item) => {
    if (attachedShipmentNumbers.has(item.id)) return false
    if (!shipmentIsAtOriginWarehouse(item, manifests)) return false
    return shipmentMatchesManifest(item, manifest, serviceRoutes)
  }) : []
  const selectedBookedShipment = customerShipments.find((item) => item.id === sourceShipmentId)
  const selectedBookedInvoice = invoices.find((item) =>
    item.id === selectedBookedShipment?.invoiceNumber)
  const protectedInvoiceRecord = selectedBookedInvoice ?? invoices.find((item) => item.id === invoiceNumber)

  const selectRoute = (routeId: string) => {
    const route = serviceRoutes.find((item) => item.id === routeId) ?? serviceRoutes[0]
    if (!route) return
    const destinationCode = route.manifestDestinationUsesFinalCountry
      ? route.destinationCountries?.[0] ?? countryCodeFromText(route.destinationCountry)
      : route.manifestDestinationCountry ?? countryCodeFromText(route.destinationCountry)
    setSelectedRouteId(route.id)
    setMode(route.mode)
    setShippingCompany('')
    setOrigin(originPlace(route.origin))
    setDestination(countryNameFromCode(destinationCode))
    setClearedDate(estimatedManifestArrival(manifestDate, route.timing))
  }

  const selectBookedShipment = (shipmentId: string) => {
    setSourceShipmentId(shipmentId)
    const booked = customerShipments.find((item) => item.id === shipmentId)
    const invoice = invoices.find((item) => item.id === booked?.invoiceNumber)
    if (!booked) {
      clearPackage()
      return
    }
    const customer = customers.find((item) => item.id === (booked.clientId ?? invoice?.customerId))
    const basis: ManifestChargeBasis = booked.pricingMethod === 'Weight'
      ? 'Air kilograms'
      : booked.service === 'Sea freight' ? 'Sea boxes & items' : 'Fixed items'
    setInvoiceNumber(invoice?.id ?? 'Not issued')
    setClientName(booked.customer)
    setSenderName(invoice?.customerContactName || customer?.name || booked.customer)
    setClientPhone(booked.customerPhone || invoice?.customerPhone || customer?.phone || '')
    setClientEmail(booked.customerEmail || invoice?.customerEmail || customer?.email || '')
    setReceiverName(booked.receiver?.name || booked.customer)
    setHandoverMethod(booked.handoverMethod || 'Pickup')
    setDescription(booked.contents || booked.description || '')
    setQuantity(String(booked.pieces))
    setActualKg(booked.actualWeightKg ? String(booked.actualWeightKg) : '')
    setCostWeightKg(booked.chargeableWeightKg ? String(booked.chargeableWeightKg) : '')
    setAmount(String(invoice?.amount ?? booked.amount))
    setCurrency(invoice?.currency ?? booked.currency)
    setPaymentType(invoice?.paymentMethod ?? 'Bank transfer')
    setPaymentReference(invoice?.paymentReference || 'Not recorded')
    setReferralId(invoice?.referredByCustomerId || '')
    setInvoiceIssuedAt(invoice?.issued ?? 'Not issued')
    setDeliveryCity(booked.city || cityFrom(booked.route, booked.route))
    setDeliveryAddress(booked.handoverMethod === 'Pickup' ? `${booked.originHub || booked.branch} hub` : '')
    setChargeBasis(basis)
  }

  const normalizedTransportReference = shippingCompany.trim().toLowerCase()
  const duplicateTransportReference = manifests.find((item) => item.id !== manifest?.id &&
    Boolean(normalizedTransportReference && manifestReference(item)?.trim().toLowerCase() === normalizedTransportReference))
  const validNewShipment = Boolean(selectedRouteId && manifestDate && clearedDate && origin.trim() && destination.trim() && origin.trim().toLowerCase() !== destination.trim().toLowerCase() && !duplicateTransportReference)
  const customerValid = editorMode === 'edit-package' || Boolean(selectedBookedShipment)
  const receiverValid = Boolean(receiverName.trim())
  const addressValid = Boolean(deliveryCity.trim() && (handoverMethod === 'Pickup' || deliveryAddress.trim()))
  const requiresKilograms = selectedBookedShipment?.pricingMethod === 'Weight' ||
    (editorMode === 'edit-package' && chargeBasis === 'Air kilograms')
  const validWeight = requiresKilograms
    ? actual > 0 && effectiveCostWeight >= actual
    : actual >= 0 && effectiveCostWeight >= actual
  const validPackage = Boolean(customerValid && receiverValid && Number(quantity) > 0 && validWeight && addressValid)
  const valid = editorMode === 'new' ? validNewShipment : editorMode === 'shipment' ? Boolean(manifestDate && clearedDate && !duplicateTransportReference) : validPackage

  const save = async () => {
    if (!valid) return
    const actor = user?.fullName ?? 'Operations staff'
    const now = '16 Jul 2026 · just now'
    if (editorMode === 'new') {
      const selectedRoute = serviceRoutes.find((item) => item.id === selectedRouteId)
      if (!selectedRoute) return
      const recordNumber = nextManifestNumber(manifests)
      const nextManifest: Manifest = {
        id:`MNF-${Date.now()}`,
        operationalStatus:'Pending',
        trackingStatus:'NotConnected',
        serviceRouteId:selectedRoute.id,
        batchId:selectedRoute.id,
        batchCode:recordNumber,
        manifestNumber:recordNumber,
        shipmentName:recordNumber,
        shipmentBookingId:'',
        manifestDate,
        clearedDate:clearedDate || undefined,
        mode:selectedRoute.mode,
        containerNumber:selectedRoute.mode === 'Sea' ? shippingCompany.trim() || undefined : undefined,
        airwayBillNumber:selectedRoute.mode === 'Air' ? shippingCompany.trim() : '',
        vesselName:'',
        voyageNumber:'',
        portOfLoading:originPlace(selectedRoute.origin),
        portOfDischarge:routeDestinationDisplay(selectedRoute, destination),
        scheduledReleaseDate:'',
        createdAt:now,
        createdBy:actor,
        lineItems:[],
      }
      await saveManifest(nextManifest)
      notify({ title: 'Shipment manifest created', detail: `${nextManifest.manifestNumber} · ${manifestDateLabel(nextManifest.manifestDate)}. Every matching city in this country corridor can now use it.` })
      onClose(); return
    }
    if (!manifest) return
    if (editorMode === 'shipment') {
      const nextManifest: Manifest = { ...manifest, manifestDate, clearedDate:clearedDate || undefined, containerNumber:manifest.mode === 'Sea' ? shippingCompany.trim() || undefined : undefined, airwayBillNumber:manifest.mode === 'Air' ? shippingCompany.trim() : manifest.airwayBillNumber, updatedAt: now, updatedBy: actor }
      await saveManifest(nextManifest)
      notify({ title: 'Manifest details updated', detail: `${nextManifest.manifestNumber} · ${manifestDateLabel(nextManifest.manifestDate)}. Attached customer shipments were not changed.` })
      onClose(); return
    }
    const existing = manifest.lineItems.find((item) => item.id === entryId)
    const protectedInvoiceNumber = (editorMode === 'add-package'
      ? selectedBookedInvoice?.id ?? selectedBookedShipment?.invoiceNumber
      : existing?.invoiceNumber ?? existing?.shipmentNumber ?? existing?.trackingNumber) ?? ''
    const protectedClientName = editorMode === 'add-package' ? selectedBookedShipment?.customer ?? '' : clientName.trim()
    const protectedAmount = editorMode === 'add-package' ? selectedBookedInvoice?.amount ?? selectedBookedShipment?.amount ?? 0 : existing?.amount ?? Number(amount)
    const protectedCurrency = editorMode === 'add-package' ? selectedBookedInvoice?.currency ?? selectedBookedShipment?.currency ?? currency : existing?.currency ?? currency
    const protectedPaymentType = editorMode === 'add-package' ? selectedBookedInvoice?.paymentMethod ?? paymentType : existing?.paymentType ?? paymentType
    let protectedChargeLines: NonNullable<ManifestLineItem['chargeLines']> = existing?.chargeLines ?? []
    if (editorMode === 'add-package') {
      if (!selectedBookedShipment) return
      const safeQuantity = Math.max(Number(quantity), 1)
      if (selectedBookedShipment.pricingMethod === 'Weight') {
        protectedChargeLines = [{ type: 'Air weight', description: description.trim() || 'Booked air shipment', quantity: safeQuantity, unitPrice: protectedAmount / Math.max(effectiveCostWeight, 1), actualWeightKg: actual, billableWeightKg: effectiveCostWeight, lineAmount: protectedAmount }]
      } else if (selectedBookedShipment.pricingMethod === 'Box sizes and items' && selectedBookedShipment.boxes?.length) {
        const boxCount = selectedBookedShipment.boxes.reduce((sum, box) => sum + box.quantity, 0)
        protectedChargeLines = selectedBookedShipment.boxes.map((box) => ({ type: 'Sea box', description: description.trim() || 'Booked sea shipment', boxSize: box.size, quantity: box.quantity, unitPrice: protectedAmount / Math.max(boxCount, 1), lineAmount: (protectedAmount / Math.max(boxCount, 1)) * box.quantity }))
      } else {
        const fixedSelections = selectedBookedShipment.catalogueSelections ?? []
        protectedChargeLines = fixedSelections.length > 0
          ? fixedSelections.map((selection) => ({
              type:'Fixed item' as const,
              description:selection.name,
              quantity:selection.quantity,
              unitPrice:selection.unitPrice,
              lineAmount:selection.quantity * selection.unitPrice,
            }))
          : [{ type:'Fixed item', description:description.trim() || 'Booked fixed-price item', quantity:safeQuantity,
              unitPrice:protectedAmount / safeQuantity, lineAmount:protectedAmount }]
      }
    }
    const line: ManifestLineItem = { id: entryId || `MNF-L-${Date.now()}`, markerCode: existing?.markerCode || `SGMC-${String(Date.now()).slice(-5)}`, trackingNumber: protectedInvoiceNumber, shipmentNumber:protectedInvoiceNumber, clientName: protectedClientName, clientEmail: clientEmail.trim(), senderName: senderName.trim(), clientPhone: clientPhone.trim(), receiverName: receiverName.trim(), receiverPhone: receiverPhone.trim(), receiverEmail: receiverEmail.trim(), handoverMethod, description: description.trim(), contents: description.trim(), pieceCount: Number(quantity), verifiedWeightKg: actual, chargeableWeightKg: effectiveCostWeight, volumeCbm: existing?.volumeCbm ?? 0, invoiceNumber: protectedInvoiceNumber, amount: protectedAmount, outstanding:existing?.outstanding ?? selectedBookedShipment?.amount, currency: protectedCurrency, paymentType: protectedPaymentType, chargeBasis: editorMode === 'add-package' ? chargeBasis : existing?.chargeBasis, chargeLines: protectedChargeLines, deliveryAddress: deliveryAddress.trim(), deliveryCity: deliveryCity.trim() }
    const lineItems = entryId ? manifest.lineItems.map((item) => item.id === entryId ? line : item) : [...manifest.lineItems, line]
    await saveManifest({ ...manifest, capiumInvoiceNumber: manifest.capiumInvoiceNumber || protectedInvoiceNumber, lineItems, updatedAt: now, updatedBy: actor })
    notify({ title: entryId ? 'Customer package updated' : 'Booked shipment attached', detail: `${protectedInvoiceNumber} · ${protectedClientName} · ${manifest.manifestNumber}.` })
    onClose()
  }

  const title = editorMode === 'new' ? 'Create route manifest' : editorMode === 'shipment' ? 'Edit manifest details' : editorMode === 'add-package' ? 'Attach booked shipment' : 'Edit customer package'
  const drawerDescription = editorMode === 'new' ? 'Create one dated Air or Sea manifest for one country-to-country route' : editorMode === 'shipment' ? `${manifest?.manifestNumber} · date and transport details remain editable` : `${manifest?.manifestNumber} · ${editorMode === 'edit-package' ? `${clientName} · ${invoiceNumber}` : 'choose an existing customer shipment'}`
  const saveLabel = editorMode === 'new' ? 'Create manifest' : editorMode === 'shipment' ? 'Review changes' : editorMode === 'add-package' ? 'Attach shipment' : 'Save package'
  const saveWithFeedback = async () => {
    if (saving) return
    setSaving(true)
    try {
      await save()
    } catch (error) {
      notify({
        title:editorMode === 'new' ? 'Manifest was not created':'Manifest change was not saved',
        detail:userFacingError(error),
        tone:'danger',
      })
    } finally {
      setSaving(false)
    }
  }
  const requestSave = () => editorMode === 'shipment' ? setConfirmOpen(true) : void saveWithFeedback()

  return <><Drawer open={open} onClose={onClose} title={title} description={drawerDescription} width="xl" footer={<><Button onClick={onClose} disabled={saving}>Cancel</Button><Button variant="primary" loading={saving} disabled={!valid || saving} onClick={requestSave}><CheckCircle2 size={15} />{saving ? 'Saving…':saveLabel}</Button></>}>
    <div className="form-section quick-manifest-form">
      {editorMode === 'edit-package' && <div className="manifest-client-lock"><div className="exception-icon tone-blue"><UserRound size={17} /></div><div><span>Client shipping in this shipment</span><strong>{clientName}</strong><small>{invoiceNumber}</small></div></div>}
      <div className="manifest-form-intro"><PackageCheck size={17} /><div><strong>{editorMode === 'new' ? 'One manifest keeps one method, country route and date' : editorMode === 'shipment' ? 'Update the dated manifest details' : editorMode === 'add-package' ? 'Add back or move an invoiced shipment' : 'Edit the attached shipment details'}</strong><span>{editorMode === 'new' ? 'Select the published service first. Its Air or Sea method, origin hub, destination hub and expected arrival are applied automatically.' : editorMode === 'shipment' ? `The manifest date, expected arrival and ${manifestReferenceLabel(mode)} can change. The published service and country corridor stay protected.` : editorMode === 'add-package' ? 'Only invoiced shipments using the same origin country, destination country and Air/Sea method are available.' : 'The protected invoice identity stays linked while permitted shipment details are corrected.'}</span></div></div>
      {(editorMode === 'new' || editorMode === 'shipment') && <>
        <SectionHeader title="Published service and direction" description={editorMode === 'new' ? 'Choose this first; it sets the method and manifest corridor' : 'This route is protected after the manifest is created'} />
        <div className="form-grid mt-3">
          {editorMode === 'new' ? <div className="form-grid-full"><label className="field-label" htmlFor="manifest-service-route">Published service / direction <span className="field-required">*</span></label><AppSelect id="manifest-service-route" className="field-select" value={selectedRouteId} onChange={(event) => selectRoute(event.target.value)} required><option value="">Choose a published service</option>{manifestRouteOptions.map((route) => <option key={route.id} value={route.id}>{publishedManifestDirection(route)} · {route.mode}</option>)}</AppSelect>{manifestRouteOptions.length === 0 && <div className="issue-caution mt-2"><CircleAlert size={15} /><p>No active country route is available for this hub. Add one in the managed service route setup before creating a manifest.</p></div>}</div> : <div className="form-grid-full manifest-route-display"><div><span>Published service / direction</span><strong>{selectedRoute ? publishedManifestDirection(selectedRoute, destination) : manifest ? routeLaneLabel(manifest) : ''}</strong></div></div>}
          {(selectedRouteId || editorMode === 'shipment') && <div className="form-grid-full manifest-derived-route" aria-label="Manifest route details"><div><span>Shipping method</span><strong>{mode}</strong></div><div><span>Origin country / hub</span><strong>{selectedRoute ? routeOriginHubName(selectedRoute) : origin.split(',')[0]}</strong></div><div><span>BiGSAM corridor destination</span>{destinationCountryOptions.length > 1 && editorMode === 'new' && selectedRoute ? <AppSelect id="manifest-destination-country" className="field-select" aria-label="BiGSAM corridor destination" value={countryCodeFromText(destination)} onChange={(event) => setDestination(countryNameFromCode(event.target.value))}>{destinationCountryOptions.map((code) => <option key={code} value={code}>{routeCorridorCountryDisplay(selectedRoute, code)}</option>)}</AppSelect> : <strong>{selectedRoute ? routeCorridorCountryDisplay(selectedRoute, destination) : countryWithCode(destination)}</strong>}</div></div>}
          {selectedRouteId && <div className="form-grid-full manifest-route-note">{selectedRoute?.manifestDestinationUsesFinalCountry ? 'This service requires a separate destination-country choice for its manifest.' : 'Final delivery may continue beyond this BiGSAM hub corridor with an onward carrier.'}</div>}
        </div>
        <SectionHeader title="Manifest details" description="The manifest number is generated automatically" />
        <div className="form-grid mt-3">
          <div><label className="field-label" htmlFor="manifest-date">Manifest date <span className="field-required">*</span></label><input id="manifest-date" className="field-input" type="date" value={manifestDate} onChange={(event) => changeManifestDate(event.target.value)} required /></div>
          <div><label className="field-label" htmlFor="manifest-transport-reference">{manifestReferenceLabel(mode)}</label><input id="manifest-transport-reference" className="field-input" value={shippingCompany} onChange={(event) => setShippingCompany(event.target.value.toUpperCase())} placeholder={mode === 'Air' ? 'For example, 125-12345675' : 'For example, DFSU7298082'} /></div>
          <div><label className="field-label" htmlFor="manifest-cleared-date">Expected arrival date <span className="field-required">*</span></label><input id="manifest-cleared-date" className="field-input" type="date" min={manifestDate} value={clearedDate} onChange={(event) => setClearedDate(event.target.value)} required /><small className="field-help">Calculated from the latest end of the published {selectedRoute?.timing || 'route timeline'}; update it if operations confirm a revised ETA.</small></div>
          {duplicateTransportReference && <div className="form-grid-full issue-caution danger"><CircleAlert size={16} /><p><strong>Transport reference already used:</strong> {duplicateTransportReference.manifestNumber} already has this {manifestReferenceLabel(mode).toLowerCase()}.</p></div>}
        </div>
      </>}
      {(editorMode === 'add-package' || editorMode === 'edit-package') && <>
        <SectionHeader title="Booked customer shipment" description={editorMode === 'add-package' ? 'Choose a shipment created from the Shipments page' : 'The protected shipment identity cannot be replaced'} /><div className="form-grid mt-3">
          {editorMode === 'add-package' ? <div className="form-grid-full"><label className="field-label" htmlFor="manifest-booked-shipment">Invoice / shipment number <span className="field-required">*</span></label><AppSelect id="manifest-booked-shipment" className="field-select" value={sourceShipmentId} onChange={(event) => selectBookedShipment(event.target.value)} required><option value="">Choose an unassigned {manifest?.mode.toLowerCase()} shipment for {manifest ? routeLaneLabel(manifest) : 'this route'}</option>{eligibleCustomerShipments.map((item) => <option key={item.id} value={item.id}>{item.invoiceNumber ?? item.id} · {item.customer} · {item.route}</option>)}</AppSelect>{eligibleCustomerShipments.length === 0 && <div className="issue-caution mt-2"><CircleAlert size={15} /><p><strong>No unassigned shipment matches this manifest.</strong> New shipments are assigned during creation. Only a removed or corrected shipment will appear here.</p></div>}</div> : <div className="manifest-client-lock form-grid-full"><div className="exception-icon tone-blue"><UserRound size={17} /></div><div><span>Protected invoice, shipment and customer</span><strong>{clientName}</strong><small>{invoiceNumber}</small></div></div>}
          <div><label className="field-label" htmlFor="manifest-sender">Sender name</label><input id="manifest-sender" className="field-input" value={senderName} onChange={(event) => setSenderName(event.target.value)} /></div><div><span className="field-label">Customer phone number</span><ReadOnlyValue value={clientPhone}/></div>
          <div className="form-grid-full"><span className="field-label">Customer email</span><ReadOnlyValue value={clientEmail}/></div>
        </div>
        <SectionHeader title="Receiver" description="Only the receiver name is needed" /><div className="form-grid mt-3">
          <div className="form-grid-full"><label className="field-label" htmlFor="manifest-receiver-name">Receiver&apos;s name <span className="field-required">*</span></label><input id="manifest-receiver-name" className="field-input" value={receiverName} onChange={(event) => setReceiverName(event.target.value)} placeholder="Person collecting or receiving" required /></div>
        </div>
        <SectionHeader title="Linked invoice and shipment" description="The protected BGL…INV number identifies both records" /><div className="form-grid mt-3 protected-invoice-grid">
          <div><span className="field-label">Invoice number</span><ReadOnlyValue value={invoiceNumber}/></div><div><span className="field-label">Issued date and time</span><ReadOnlyValue value={invoiceIssuedAt}/></div>
          <div><span className="field-label">Payment status</span><ReadOnlyValue value={protectedInvoiceRecord?.paymentStatus} empty="Not selected"/></div><div><span className="field-label">Referral</span><ReadOnlyValue value={customers.find((item) => item.id === referralId)?.company} empty="No referral"/></div>
          <div><span className="field-label">Payment method</span><ReadOnlyValue value={paymentType}/></div><div><span className="field-label">Payment reference</span><ReadOnlyValue value={paymentReference}/></div>
        </div>
        <SectionHeader title="Booked package details" description="Invoice identity and money stay locked; package operations can be corrected" /><div className="form-grid mt-3">
          <div><span className="field-label">Charge method</span><ReadOnlyValue value={chargeBasis}/></div>
          <div><label className="field-label" htmlFor="manifest-quantity">Package quantity <span className="field-required">*</span></label><input id="manifest-quantity" className="field-input" type="number" min="1" step="1" value={quantity} onChange={(event) => setQuantity(event.target.value)} required /></div>
          <div className="form-grid-full"><label className="field-label" htmlFor="manifest-description">Package description / contents</label><textarea id="manifest-description" className="field-textarea" value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Describe the package and supplied contents" /></div>
          <div><label className="field-label" htmlFor="manifest-actual">Actual weight (kg) {requiresKilograms && <span className="field-required">*</span>}</label><input id="manifest-actual" className="field-input" type="number" min={requiresKilograms ? 0.01 : 0} step="0.01" value={actualKg} onChange={(event) => setActualKg(event.target.value)} required={requiresKilograms} /></div><div><label className="field-label" htmlFor="manifest-cost-weight">Charged / cost weight (kg) {requiresKilograms && <span className="field-required">*</span>}</label><input id="manifest-cost-weight" className="field-input" type="number" min={requiresKilograms ? actual || 0.01 : actual || 0} step="0.01" value={costWeightKg} onChange={(event) => setCostWeightKg(event.target.value)} required={requiresKilograms} />{weightError && <small className="field-error">Charged weight cannot be less than actual weight.</small>}</div>
          <div><span className="field-label">Invoice amount</span><div className="manifest-money-field"><ReadOnlyValue value={currency} className="compact"/><ReadOnlyValue value={amount} className="money"/></div></div>
          <div><label className="field-label" htmlFor="manifest-handover">Package handover <span className="field-required">*</span></label><AppSelect id="manifest-handover" className="field-select" value={handoverMethod} onChange={(event) => setHandoverMethod(event.target.value as ManifestLineItem['handoverMethod'])} required><option>Pickup</option><option>Delivery</option></AppSelect></div><div><label className="field-label" htmlFor="manifest-city">{handoverMethod === 'Pickup' ? 'Pickup city' : 'Delivery city'} <span className="field-required">*</span></label><input id="manifest-city" className="field-input" value={deliveryCity} onChange={(event) => setDeliveryCity(event.target.value)} required /></div>
          <AddressAutocomplete id="manifest-address" className="form-grid-full" label={handoverMethod === 'Pickup' ? 'Hub pickup location' : 'Delivery address'} value={deliveryAddress} onChange={(value) => { setDeliveryAddress(value); if (!deliveryCity) setDeliveryCity(cityFrom(value)) }} onCityChange={setDeliveryCity} countryCodes={[countryCodeFromText(manifest?.portOfDischarge ?? '')]} required={handoverMethod === 'Delivery'}/>
        </div>
      </>}
      <div className="issue-caution mt-4"><ShieldCheck size={16} /><p><strong>Check before saving:</strong> {editorMode === 'shipment' ? `the manifest date, expected arrival and ${manifestReferenceLabel(mode)} will change. Customer invoices stay attached.` : editorMode === 'new' ? 'this creates one dated manifest for the selected hub corridor and Air/Sea method. Its expected arrival uses the published route timeline.' : editorMode === 'add-package' ? 'this restores or reassigns the selected invoiced shipment without changing its invoice, receipt or payment.' : 'receiver name and permitted shipment details can change; invoice identity, amount and payment stay protected.'}</p></div>
    </div>
  </Drawer><ConfirmDialog open={confirmOpen} onClose={() => setConfirmOpen(false)} onConfirm={() => { setConfirmOpen(false); void saveWithFeedback() }} title="Update this manifest?" description={`${manifest?.manifestNumber ?? 'This manifest'} will keep its generated number.`} impact={`The manifest date, expected arrival and ${manifestReferenceLabel(mode)} can change. Air or Sea, the country route and ${manifest?.lineItems.length ?? 0} attached customer shipments stay unchanged.`} phrase="UPDATE" confirmLabel="Update manifest" /></>
}

function EtaRevisionDrawer({ manifest, onClose }: { manifest: Manifest | null; onClose: () => void }) {
  const { updateManifestExpectedArrival } = useOperations()
  const { notify } = useApp()
  const [expectedDate, setExpectedDate] = useState('')
  const [reason, setReason] = useState('')
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!manifest) return
    setExpectedDate(manifest.clearedDate ?? '')
    setReason('')
    setError('')
    setConfirmOpen(false)
    setSaving(false)
  }, [manifest])

  const valid = Boolean(manifest && expectedDate && expectedDate >= manifest.manifestDate && reason.trim().length >= 8)

  const save = async () => {
    if (!manifest || !valid || saving) return
    setSaving(true)
    setError('')
    try {
      await updateManifestExpectedArrival(manifest.id, manifest.rowVersion ?? 1, expectedDate, reason.trim())
      notify({
        title: 'Expected arrival updated',
        detail: `${manifest.manifestNumber} now has an ETA of ${manifestDateLabel(expectedDate)}.`,
        tone: 'success',
      })
      setConfirmOpen(false)
      onClose()
    } catch (requestError) {
      const message = userFacingError(requestError)
      setError(message)
      notify({ title: 'Expected arrival was not updated', detail: message, tone: 'danger' })
    } finally {
      setSaving(false)
    }
  }

  return <>
    <Drawer
      open={Boolean(manifest)}
      onClose={onClose}
      title="Update expected arrival"
      description={manifest ? `${manifest.manifestNumber} · ${routeLaneLabel(manifest)}` : undefined}
      footer={<><Button onClick={onClose} disabled={saving}>Cancel</Button><Button variant="primary" disabled={!valid || saving} onClick={() => setConfirmOpen(true)}><Clock3 size={15}/>{saving ? 'Saving…' : 'Review ETA update'}</Button></>}
    >
      {manifest && <div className="form-section eta-revision-form">
        <div className="eta-revision-summary">
          <div><span>Current expected arrival</span><strong>{manifest.clearedDate ? manifestDateLabel(manifest.clearedDate) : 'Not confirmed'}</strong></div>
          <div><span>Actual arrival</span><strong>{manifest.actualArrivalAt ? manifestDateTimeLabel(manifest.actualArrivalAt) : 'Not arrived'}</strong><small className={`manifest-arrival-state ${arrivalPerformanceClass(manifest)}`}>{arrivalPerformanceLabel(manifest)}</small></div>
        </div>
        <div className="mt-4"><label className="field-label" htmlFor="manifest-revised-eta">Revised expected arrival <span className="field-required">*</span></label><input id="manifest-revised-eta" className="field-input" type="date" min={manifest.manifestDate} value={expectedDate} onChange={(event) => setExpectedDate(event.target.value)} required/><small className="field-help">This estimate can be changed whenever the carrier provides a new date, including after arrival for a corrected audit record.</small></div>
        <div className="mt-4"><label className="field-label" htmlFor="manifest-eta-reason">Reason for the change <span className="field-required">*</span></label><textarea id="manifest-eta-reason" className="field-textarea" value={reason} onChange={(event) => setReason(event.target.value)} placeholder="For example: carrier supplied a revised flight schedule"/><small className="field-help">Use at least 8 characters. The reason is kept in the activity log.</small></div>
        {error && <div className="issue-caution danger mt-4" role="alert"><CircleAlert size={16}/><p>{error}</p></div>}
        <div className="issue-caution mt-4"><ShieldCheck size={16}/><p><strong>Safe schedule correction.</strong> This updates the ETA only. It does not reopen a shipped manifest, change its route, or add movement after arrival.</p></div>
      </div>}
    </Drawer>
    <ConfirmDialog open={confirmOpen} onClose={() => setConfirmOpen(false)} onConfirm={() => void save()} pending={saving} title="Confirm the revised ETA" description={`${manifest?.manifestNumber ?? 'This manifest'} will show ${expectedDate ? manifestDateLabel(expectedDate) : 'the selected date'} as its expected arrival.`} impact="The old date remains visible through the audit history. Tracking state and actual arrival are not changed." phrase="UPDATE ETA" confirmLabel="Update expected arrival"/>
  </>
}

export default function ManifestPage() {
  const { manifestId } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const { manifests, removeManifestLine } = useOperations()
  const { notify } = useApp()
  const { user } = useAuth()
  const [editorOpen, setEditorOpen] = useState(location.pathname.endsWith('/new'))
  const [editorManifest, setEditorManifest] = useState<Manifest | null>(null)
  const [editorLineId, setEditorLineId] = useState<string | null | undefined>(undefined)
  const [deleteTarget, setDeleteTarget] = useState<ManifestLineItem | null>(null)
  const [registerView, setRegisterView] = useState<ManifestRegisterView>('Preparing manifests')
  const [modeFilter, setModeFilter] = useState<ModeFilter>('All')
  const [directionFilter, setDirectionFilter] = useState('All routes')
  const [query, setQuery] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [documentBusy, setDocumentBusy] = useState<'print' | 'report' | null>(null)
  const [etaManifest, setEtaManifest] = useState<Manifest | null>(null)
  const manifest = manifests.find((item) => item.id === manifestId || item.manifestNumber === manifestId)

  useEffect(() => { if (location.pathname.endsWith('/new')) { setEditorManifest(null); setEditorLineId(undefined); setEditorOpen(true) } }, [location.pathname])
  const closeEditor = () => { setEditorOpen(false); setEditorManifest(null); setEditorLineId(undefined); if (location.pathname.endsWith('/new')) navigate('/operations/manifests', { replace: true }) }
  const editManifest = (item: Manifest) => { setEditorManifest(item); setEditorLineId(undefined); setEditorOpen(true) }
  const editLine = (item: Manifest, line: ManifestLineItem) => {
    const reference = line.invoiceNumber || line.shipmentNumber || line.trackingNumber
    const params = new URLSearchParams({
      edit:reference,
      return:`/operations/manifests/${item.manifestNumber}`,
    })
    navigate(`/shipments?${params.toString()}`)
  }
  const addLine = (item: Manifest) => { setEditorManifest(item); setEditorLineId(null); setEditorOpen(true) }
  const newManifest = () => { setEditorManifest(null); setEditorLineId(undefined); setEditorOpen(true) }
  const requestDelete = (line: ManifestLineItem) => {
    setDeleteTarget(line)
  }
  const confirmDelete = async () => {
    if (!manifest || !deleteTarget) return
    const removed = await removeManifestLine(manifest.id, deleteTarget.id, user?.fullName ?? 'Operations staff')
    notify({ title: removed ? 'Package removed' : 'Package was not removed', detail: removed ? `${deleteTarget.invoiceNumber} was removed from ${manifest.manifestNumber}.` : 'The package entry could not be found.', tone:removed ? 'success':'warning' })
    setDeleteTarget(null)
  }
  const downloadDocument = async (item: Manifest, kind: 'print' | 'report') => {
    setDocumentBusy(kind)
    try {
      const path = kind === 'print'
        ? `/api/documents/manifests/${item.id}/print`
        : `/api/documents/manifests/${item.id}/report?format=xlsx`
      await apiClient.download(path, `${item.manifestNumber}-${kind}.${kind === 'print' ? 'pdf' : 'xlsx'}`)
      notify({
        title: kind === 'print' ? 'Clean manifest downloaded' : 'Full report downloaded',
        detail: kind === 'print' ? 'Commercial, contents and cost fields were excluded by the backend.' : 'The controlled workbook includes the full authorised manifest details.',
        presentation:'toast',
      })
    } catch (error) {
      notify({
        title: 'Document could not be downloaded',
        detail: userFacingError(error),
        tone:'danger',
      })
    } finally {
      setDocumentBusy(null)
    }
  }

  const registerManifests = useMemo(
    () => manifests.filter((item) => manifestIsInRegisterView(item.operationalStatus, registerView)),
    [manifests, registerView],
  )
  const directions = useMemo(() => [...new Set(registerManifests.map(routeLaneLabel))].sort(), [registerManifests])
  const filtered = useMemo(() => registerManifests.filter((item) => {
    const matchesMode = modeFilter === 'All' || item.mode === modeFilter
    const matchesDirection = directionFilter === 'All routes' || routeLaneLabel(item) === directionFilter
    const matchesDate = (!dateFrom || item.manifestDate >= dateFrom) &&
      (!dateTo || item.manifestDate <= dateTo)
    const haystack = `${item.manifestNumber} ${item.manifestDate} ${item.mode} ${routeLaneLabel(item)} ${directionLabel(item)} ${routeLabel(item)} ${item.containerName} ${manifestReference(item) ?? ''} ${item.lineItems.map((line) => `${line.invoiceNumber} ${line.clientName} ${line.clientEmail} ${line.senderName} ${line.clientPhone} ${line.receiverName} ${line.receiverPhone} ${line.receiverEmail} ${line.chargeBasis} ${line.handoverMethod} ${line.description} ${line.deliveryCity} ${line.deliveryAddress}`).join(' ')}`.toLowerCase()
    return matchesMode && matchesDirection && matchesDate &&
      haystack.includes(query.trim().toLowerCase())
  }).sort((a, b) => b.manifestDate.localeCompare(a.manifestDate) || b.createdAt.localeCompare(a.createdAt)), [dateFrom, dateTo, registerManifests, modeFilter, directionFilter, query])
  const pages = usePagination(filtered, 10,
    `${registerView}-${modeFilter}-${directionFilter}-${dateFrom}-${dateTo}-${query}`)

  if (manifest) {
    const pickupCount = manifest.lineItems.filter((item) => item.handoverMethod === 'Pickup').length
    const deliveryCount = manifest.lineItems.filter((item) => item.handoverMethod === 'Delivery').length
    const isClosed = manifest.operationalStatus === 'Closed'
    return <>
      <Link className="text-link mb-3" to="/operations/manifests">
        <ArrowLeft size={14} />Back to all manifests
      </Link>
      <PageHeader
        eyebrow={`${manifest.mode} route manifest · ${routeLaneLabel(manifest)}`}
        title={manifest.manifestNumber}
        description={`${manifestDateLabel(manifest.manifestDate)} · ${manifest.lineItems.length} customer shipment${manifest.lineItems.length === 1 ? '' : 's'} attached · ${manifestOperationalLabel(manifest.operationalStatus)} · ${manifestJourneyLabel(manifest.trackingStatus)}`}
        actions={<>
          <PdfDownloadButton loading={documentBusy === 'print'} disabled={documentBusy !== null} onClick={() => downloadDocument(manifest, 'print')} />
          <Button disabled={documentBusy !== null} onClick={() => downloadDocument(manifest, 'report')}><FileSpreadsheet size={15} />{documentBusy === 'report' ? 'Preparing Excel…' : 'Download Excel'}</Button>
          <Button onClick={() => setEtaManifest(manifest)}><Clock3 size={15} />Update ETA</Button>
          <Button disabled={isClosed} onClick={() => addLine(manifest)}><Plus size={15} />Select shipments</Button>
          <Button disabled={isClosed} variant="primary" onClick={() => editManifest(manifest)}><Edit3 size={15} />Edit manifest</Button>
        </>}
      />
      {isClosed && <div className="issue-caution mb-4" role="status"><LockKeyhole size={16}/><p><strong>Shipped manifest.</strong> It has left the origin hub, is excluded from active warehouse shipments, and remains locked in history while tracking continues.</p></div>}
      {manifest.isArrivalOverdue && !manifest.actualArrivalAt && <div className="issue-caution danger mb-4" role="alert"><Clock3 size={16}/><p><strong>Expected arrival reached.</strong> This manifest has not been updated to Arrived. Verify the carrier movement and publish the correct tracking state.</p></div>}
      {manifest.actualArrivalAt && <div className="manifest-arrival-summary mb-4" role="status"><CheckCircle2 size={17}/><div><strong>{arrivalPerformanceLabel(manifest)}</strong><span>Actual arrival: {manifestDateTimeLabel(manifest.actualArrivalAt)} · Expected: {manifest.clearedDate ? manifestDateLabel(manifest.clearedDate) : 'not confirmed'}</span></div><Button onClick={() => setEtaManifest(manifest)}><Clock3 size={14}/>Correct ETA</Button></div>}
      <div className="print-note no-print"><Printer size={15} /><span>The clean PDF contains the shareable manifest details. The Excel workbook contains the full authorised operational report.</span></div>
      <div className="workspace-grid">
        <ManifestSheet manifest={manifest} readOnly={isClosed} onEditLine={(line) => editLine(manifest, line)} onDeleteLine={requestDelete} onDownloadReport={() => downloadDocument(manifest, 'report')} />
        <aside className="no-print">
          <Card>
            <SectionHeader title="Manifest identity" description="Preparing manifests stay at the hub; departure moves them permanently into shipped history" />
            <div className="detail-list">
              <div className="detail-row"><span>Manifest state</span><StatusPill tone={isClosed ? 'slate' : 'amber'}>{manifestOperationalLabel(manifest.operationalStatus)}</StatusPill></div>
              <div className="detail-row"><span>Shipment status</span><StatusPill tone={manifestJourneyTone(manifest.trackingStatus)}>{manifestJourneyLabel(manifest.trackingStatus)}</StatusPill></div>
              <div className="detail-row"><span>Manifest number</span><strong>{manifest.manifestNumber}</strong></div>
              <div className="detail-row"><span>Method</span><strong>{manifest.mode}</strong></div>
              <div className="detail-row"><span>Route</span><strong>{routeLabel(manifest)}</strong></div>
              <div className="detail-row"><span>{manifestReferenceLabel(manifest.mode)}</span><strong>{manifestReference(manifest) || 'Not supplied'}</strong></div>
              <div className="detail-row"><span>Expected arrival</span><strong>{manifest.clearedDate ? manifestDateLabel(manifest.clearedDate) : 'Not confirmed'}</strong></div>
              <div className="detail-row"><span>Actual arrival</span><strong>{manifest.actualArrivalAt ? manifestDateTimeLabel(manifest.actualArrivalAt) : 'Not arrived'}</strong></div>
              <div className="detail-row"><span>Arrival result</span><strong className={`manifest-arrival-state ${arrivalPerformanceClass(manifest)}`}>{arrivalPerformanceLabel(manifest)}</strong></div>
            </div>
            <Button className="w-full mt-3" onClick={() => setEtaManifest(manifest)}><Clock3 size={14} />Update expected arrival</Button>
            <Button disabled={isClosed} className="w-full mt-3" onClick={() => editManifest(manifest)}><Edit3 size={14} />Edit manifest details</Button>
          </Card>
          <Card className="mt-3">
            <SectionHeader title="Customer shipments" description={isClosed ? 'Departed shipment list is locked' : 'Choose one or more matching shipments'} />
            <div className="manifest-handover-cards">
              <div className="handover-card collection"><UserRound size={16} /><div><strong>{pickupCount} pickup{pickupCount === 1 ? '' : 's'}</strong><span>Customer collects from the hub</span></div></div>
              <div className="handover-card delivery"><MapPin size={16} /><div><strong>{deliveryCount} deliver{deliveryCount === 1 ? 'y' : 'ies'}</strong><span>Package leaves the hub for delivery</span></div></div>
            </div>
            <Button disabled={isClosed} className="w-full mt-3" onClick={() => addLine(manifest)}><Plus size={14} />Select shipments</Button>
          </Card>
          <Card className="mt-3"><SectionHeader title="Create another manifest" description="Air and Sea stay separated" /><Button className="w-full" onClick={newManifest}><FilePlus2 size={14} />Create route manifest</Button></Card>
        </aside>
      </div>
      {!isClosed && (editorLineId === null && editorManifest
        ? <AttachShipmentsDrawer open={editorOpen} manifest={editorManifest} onClose={closeEditor}/>
        : <ManifestEditor open={editorOpen} manifest={editorManifest} initialLineId={editorLineId} onClose={closeEditor}/>)}
      <ConfirmDialog open={!isClosed && Boolean(deleteTarget)} onClose={() => setDeleteTarget(null)} onConfirm={confirmDelete} title="Remove this customer package?" description={`${deleteTarget?.shipmentNumber || deleteTarget?.trackingNumber || ''} · ${deleteTarget?.clientName ?? ''} will be removed from ${manifest.manifestNumber}.`} impact="The shipment, protected invoice and receipts stay in their own records. Only this manifest entry is removed, and the change is recorded in the audit history." phrase="REMOVE" confirmLabel="Remove package" />
      <EtaRevisionDrawer manifest={etaManifest} onClose={() => setEtaManifest(null)}/>
    </>
  }

  const exportRows = filtered.flatMap(manifestReportRows)
  const airCount = manifests.filter((item) => item.mode === 'Air').length
  const seaCount = manifests.filter((item) => item.mode === 'Sea').length
  const pendingCount = manifests.filter((item) => item.operationalStatus === 'Pending').length
  const closedCount = manifests.filter((item) => item.operationalStatus === 'Closed').length
  const visibleModes: Manifest['mode'][] = modeFilter === 'All' ? ['Air', 'Sea'] : [modeFilter]
  const filtersActive = registerView !== 'Preparing manifests' || modeFilter !== 'All' || directionFilter !== 'All routes' || Boolean(query || dateFrom || dateTo)
  const resetFilters = () => {
    setRegisterView('Preparing manifests')
    setModeFilter('All')
    setDirectionFilter('All routes')
    setQuery('')
    setDateFrom('')
    setDateTo('')
  }

  return <><PageHeader eyebrow="Operations · Country-route manifests" title="Manifests organised by country, method and date" description="Prepare loads at the origin hub, then keep every departed load permanently in shipped-manifest history." actions={<><ExportMenu filename="shipment-manifests" rows={exportRows} /><Button variant="primary" onClick={newManifest}><FilePlus2 size={15} />Create manifest</Button></>} />
    <div className="mini-stat-grid">{[{ label: 'All manifests', value: String(manifests.length), meta: 'Preparing and shipped history', icon: FileSpreadsheet }, { label: 'Preparing manifests', value: String(pendingCount), meta: 'Still physically at the origin hub', icon: CircleAlert }, { label: 'Shipped manifests', value: String(closedCount), meta: 'Departed, locked and kept in history', icon: LockKeyhole }, { label: 'Air manifests', value: String(airCount), meta: 'Separate Air loads', icon: Plane }, { label: 'Sea manifests', value: String(seaCount), meta: 'Separate Sea loads', icon: Ship }].map((item) => { const Icon = item.icon; return <Card className="mini-stat" key={item.label}><div className="mini-stat-head"><span>{item.label}</span><Icon size={15} /></div><strong>{item.value}</strong><small>{item.meta}</small></Card> })}</div>
    <section className="manifest-filter-stack" aria-labelledby="manifest-filter-heading">
      <div className="manifest-filter-header">
        <div className="manifest-filter-title"><span><SlidersHorizontal size={18}/></span><div><small>Manifest filters</small><strong id="manifest-filter-heading">Find the exact load</strong></div></div>
        <div className="manifest-filter-result"><span><strong>{filtered.length}</strong> result{filtered.length === 1 ? '' : 's'}</span><Button disabled={!filtersActive} onClick={resetFilters}><RotateCcw size={14}/>Reset</Button></div>
      </div>
      <div className="manifest-filter-groups">
        <fieldset><legend>Register</legend><div className="tabs" aria-label="Manifest lifecycle register">{manifestRegisterViews.map((item) => <button type="button" className={`tab ${registerView === item ? 'active' : ''}`} key={item} onClick={() => { setRegisterView(item); setDirectionFilter('All routes') }}>{item === 'Shipped manifests' && <LockKeyhole size={13} />}{item}</button>)}</div></fieldset>
        <fieldset><legend>Transport</legend><div className="tabs" aria-label="Shipment method filter">{(['All', 'Air', 'Sea'] as ModeFilter[]).map((item) => <button type="button" className={`tab ${modeFilter === item ? 'active' : ''}`} key={item} onClick={() => setModeFilter(item)}>{item === 'Air' && <Plane size={13} />}{item === 'Sea' && <Ship size={13} />}{item === 'All' ? 'Air and Sea' : item}</button>)}</div></fieldset>
      </div>
      <div className="manifest-filter-search"><label className="field-label" htmlFor="manifest-search">Search manifests</label><div className="search-field"><Search size={15}/><input id="manifest-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Manifest, invoice, customer or delivery city…" /></div></div>
      <div className="manifest-filter-range">
        <div><label className="field-label" htmlFor="manifest-date-from">From date</label><input id="manifest-date-from" className="field-input" type="date" value={dateFrom} max={dateTo || undefined} onChange={(event) => setDateFrom(event.target.value)}/></div>
        <div><label className="field-label" htmlFor="manifest-date-to">To date</label><input id="manifest-date-to" className="field-input" type="date" value={dateTo} min={dateFrom || undefined} onChange={(event) => setDateTo(event.target.value)}/></div>
      </div>
      <div className="manifest-filter-routes"><span className="field-label">Country route</span><div className="manifest-route-switch" aria-label="Shipment country route direction"><button type="button" className={directionFilter === 'All routes' ? 'active' : ''} onClick={() => setDirectionFilter('All routes')}>All country routes <small>{registerManifests.length}</small></button>{directions.map((direction) => <button type="button" className={directionFilter === direction ? 'active' : ''} key={direction} onClick={() => setDirectionFilter(direction)}>{direction}<small>{registerManifests.filter((item) => routeLaneLabel(item) === direction).length}</small></button>)}</div></div>
    </section>
    {filtered.length ? <div className="manifest-mode-sections">{visibleModes.map((manifestMode) => {
      const modeItems = pages.pageItems.filter((item) => item.mode === manifestMode)
      if (!modeItems.length) return null
      const routeGroups = Object.entries(modeItems.reduce<Record<string, Manifest[]>>((result, item) => {
        ; (result[routeLaneLabel(item)] ??= []).push(item)
        return result
      }, {})).sort(([a], [b]) => a.localeCompare(b))
      const ModeIcon = manifestMode === 'Air' ? Plane : Ship
      return <section className={`manifest-mode-section ${manifestMode.toLowerCase()}`} key={manifestMode}><div className="manifest-mode-heading"><div className="manifest-mode-icon"><ModeIcon size={20} /></div><div><span>{manifestMode} freight only</span><h2>{manifestMode} shipment manifests</h2><p>{modeItems.length} manifest{modeItems.length === 1 ? '' : 's'} · {routeGroups.length} country route{routeGroups.length === 1 ? '' : 's'}</p></div></div><div className="manifest-route-lanes">{routeGroups.map(([route, routeItems]) => <section className="manifest-route-lane" key={`${manifestMode}-${route}`}><div className="manifest-route-heading"><div><MapPin size={16} /><div><span>Country route</span><h3>{route}</h3><p>All delivery cities in this country corridor</p></div></div><StatusPill tone={manifestMode === 'Air' ? 'blue' : 'green'}>{manifestMode} only</StatusPill></div><ManifestRouteDates items={routeItems} onOpen={(item) => navigate(`/operations/manifests/${item.manifestNumber}`)} onEdit={editManifest} onReviseEta={setEtaManifest} onPrint={(item) => downloadDocument(item, 'print')} onReport={(item) => downloadDocument(item, 'report')} /></section>)}</div></section>
    })}</div> : <Card><EmptyState icon={<Search size={22}/>} eyebrow={manifests.length ? 'No filter results':'Operations ready'} title={manifests.length ? 'No manifests match this view':'No manifests yet'} description={manifests.length ? 'Change the country route, date or Air and Sea filter.':'Create the first dated manifest after publishing a service route.'}/></Card>}
    <Pagination {...pages} itemLabel="manifests" />
    {editorLineId === null && editorManifest ? <AttachShipmentsDrawer open={editorOpen} manifest={editorManifest} onClose={closeEditor}/> : <ManifestEditor open={editorOpen} manifest={editorManifest} initialLineId={editorLineId} onClose={closeEditor}/>}
    <EtaRevisionDrawer manifest={etaManifest} onClose={() => setEtaManifest(null)}/>
  </>
}
