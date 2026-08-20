import { AppSelect } from '../components/AppSelect'
import {
  Anchor, Check, CheckCircle2, ChevronLeft, Clock3, Copy,
  ExternalLink, Eye, Link2, MapPin, Pencil, Plane, Send, ShieldCheck,
  Ship, UsersRound, X,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import { Button, Card, ConfirmDialog, EmptyState } from '../components/ui'
import { useApp } from '../context/AppContext'
import { useAuth } from '../context/AuthContext'
import { useOperations } from '../context/OperationsContext'
import { userFacingError } from '../lib/api-client'
import {
  connectManifestTracking, getManifestTracking, listCarrierTrackingOptions,
  editManifestTrackingUpdate, publishManifestTrackingUpdate,
  type CarrierTrackingOption, type ManifestTrackingDetail,
  type ManifestTrackingEvent,
} from '../lib/manifest-tracking'
import { sortTrackingJourneyEvents } from '../lib/tracking-journey'

const publicStatuses = ['Departed', 'In transit', 'Arrived'] as const
type PublicStatus = typeof publicStatuses[number]

const statusMessage = (status: PublicStatus, origin: string, destination: string) => {
  if (status === 'Departed') return `Your shipment has departed ${origin} and is on the way.`
  if (status === 'Arrived') return `Your shipment has arrived at ${destination} and is available for pickup.`
  return 'Your shipment is in transit.'
}

const localDateTime = (date = new Date()) => {
  const offset = date.getTimezoneOffset() * 60_000
  return new Date(date.getTime() - offset).toISOString().slice(0, 16)
}

const displayDate = (value?: string | null, includeTime = false) => {
  if (!value) return 'Not confirmed'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('en-GB', {
    day:'2-digit', month:'short', year:'numeric',
    ...(includeTime ? { hour:'2-digit', minute:'2-digit' } : {}),
  }).format(date)
}

const eventStateLabel = (event: ManifestTrackingEvent) => {
  if (event.reviewState === 'Published') return 'Customer visible'
  if (event.reviewState === 'Rejected') return 'Rejected'
  if (event.reviewState === 'Reviewed') return 'Reviewed'
  return 'Staff only'
}

const readableTrackingStatus = (value?: ManifestTrackingDetail['connection']['status']) => {
  if (!value) return 'Carrier not connected'
  return value.replace(/([a-z])([A-Z])/g, '$1 $2')
}

const eventFingerprint = (event: ManifestTrackingEvent) => [
  event.source,
  event.kind,
  event.reviewState,
  event.internalTitle,
  event.internalDescription,
  event.publicTitle,
  event.publicDescription,
  event.place,
  event.occurredAt,
  event.estimatedAt,
].join('|')

export default function ShipmentTrackingPage() {
  const { shipmentId: manifestReference } = useParams()
  const { hasPermission, user } = useAuth()
  const queryClient = useQueryClient()
  const { notify } = useApp()
  const { manifests, refreshOperations } = useOperations()
  const manifest = manifests.find((item) => item.id === manifestReference || item.manifestNumber === manifestReference)
  const manifestId = manifest?.id
  const isAir = manifest?.mode === 'Air'
  const [detail, setDetail] = useState<ManifestTrackingDetail | null>(null)
  const [carriers, setCarriers] = useState<CarrierTrackingOption[]>([])
  const [loading, setLoading] = useState(true)
  const [savingConnection, setSavingConnection] = useState(false)
  const [publishing, setPublishing] = useState(false)
  const [connectConfirmOpen, setConnectConfirmOpen] = useState(false)
  const [publishConfirmOpen, setPublishConfirmOpen] = useState(false)
  const [shippingCompany, setShippingCompany] = useState('')
  const [provider, setProvider] = useState('OTHER')
  const [externalReference, setExternalReference] = useState('')
  const [status, setStatus] = useState<PublicStatus>('Departed')
  const [place, setPlace] = useState('')
  const [message, setMessage] = useState('')
  const [occurredAt, setOccurredAt] = useState(localDateTime())
  const [editingEvent, setEditingEvent] = useState<ManifestTrackingEvent | null>(null)

  const loadTracking = useCallback(async () => {
    if (!manifestId) return
    setLoading(true)
    const [detailResult, carrierResult] = await Promise.allSettled([
      getManifestTracking(manifestId),
      listCarrierTrackingOptions(),
    ])
    const options = carrierResult.status === 'fulfilled' ? carrierResult.value : []
    const next = detailResult.status === 'fulfilled' ? detailResult.value : null
    setCarriers(options)
    setDetail(next)
    if (next) {
      setShippingCompany(next.connection.shippingCompanyName)
      setProvider(options.some((item) => item.provider === next.connection.provider)
        ? next.connection.provider
        : 'OTHER')
      setExternalReference(next.connection.externalReference)
    }
    const failures = [
      detailResult.status === 'rejected' ? `Manifest movements: ${userFacingError(detailResult.reason)}` : '',
      carrierResult.status === 'rejected' ? `Carrier links: ${userFacingError(carrierResult.reason)}` : '',
    ].filter(Boolean)
    if (failures.length) {
      notify({
        title:detailResult.status === 'rejected' ? 'Manifest tracking could not be loaded' : 'Carrier links could not be loaded',
        detail:`${failures.join(' ')} The remaining tracking controls are still available.`,
        tone:'danger',
      })
    }
    setLoading(false)
  }, [manifestId, notify])

  useEffect(() => { void loadTracking() }, [loadTracking])
  useEffect(() => {
    if (!manifest || detail) return
    setShippingCompany(manifest.containerName || '')
    setExternalReference(isAir ? manifest.airwayBillNumber || '' : manifest.containerNumber || '')
  }, [detail, isAir, manifest])
  useEffect(() => {
    if (!manifest || message || editingEvent) return
    setMessage(statusMessage(status, manifest.portOfLoading, manifest.portOfDischarge))
  }, [editingEvent, manifest, message, status])

  const selectedCarrier = carriers.find((item) => item.provider === provider)
  const affected = manifest?.lineItems ?? []
  const invoiceNumbers = affected.map((line) => line.invoiceNumber || line.shipmentNumber || line.trackingNumber).filter(Boolean)
  const validReference = provider !== 'MSC' || isAir
    || /^[A-Z]{4}\d{7}$/.test(externalReference.trim().toUpperCase())
  const companyName = provider === 'OTHER' ? shippingCompany.trim() : selectedCarrier?.name ?? shippingCompany.trim()
  const canCorrectJourney = user?.role === 'MD' || user?.role === 'Manager'
  const connectionClosed = Boolean(detail && ['InTransit','Delayed','Arrived','Delivered'].includes(detail.connection.status))
  const journeyComplete = Boolean(detail && ['Arrived','Delivered'].includes(detail.connection.status))
  const canConnect = Boolean(manifestId && companyName && externalReference.trim()
    && validReference && !connectionClosed && hasPermission('operations:manage'))
  const resolvedPlace = status === 'Departed'
    ? manifest?.portOfLoading ?? ''
    : status === 'Arrived'
      ? manifest?.portOfDischarge ?? ''
      : place.trim()
  const events = useMemo(() => {
    const unique = new Map<string, ManifestTrackingEvent>()
    for (const event of detail?.events.items ?? []) {
      const key = eventFingerprint(event)
      if (!unique.has(key)) unique.set(key, event)
    }
    return [...unique.values()].sort((left, right) =>
      new Date(right.occurredAt).getTime() - new Date(left.occurredAt).getTime())
  }, [detail?.events.items])
  const journeyEvents = useMemo(() => sortTrackingJourneyEvents(events), [events])
  const canPublish = Boolean(detail && message.trim() && occurredAt
    && (!journeyComplete || Boolean(editingEvent))
    && (!editingEvent || canCorrectJourney)
    && hasPermission('operations:manage'))
  const latestPublished = events.find((event) => event.reviewState === 'Published')
  const previewStatus = message.trim() ? status : latestPublished?.publicTitle ?? status
  const previewMessage = message.trim() || latestPublished?.publicDescription || 'Write a checked movement update to preview the customer message.'
  const previewPlace = resolvedPlace || latestPublished?.place || 'Transit location not published'
  const previewTime = message.trim() ? occurredAt : latestPublished?.occurredAt ?? occurredAt

  const changeProvider = (nextProvider: string) => {
    const next = carriers.find((item) => item.provider === nextProvider)
    setProvider(nextProvider)
    if (next && nextProvider !== 'OTHER') setShippingCompany(next.name)
  }

  const changeStatus = (nextStatus: PublicStatus) => {
    if (!manifest) return
    setStatus(nextStatus)
    setPlace('')
    setMessage(statusMessage(nextStatus, manifest.portOfLoading, manifest.portOfDischarge))
  }

  const startEditing = (event: ManifestTrackingEvent) => {
    if (!canCorrectJourney) return
    const nextStatus = (event.publicTitle || event.internalTitle) as PublicStatus
    if (!publicStatuses.includes(nextStatus)) return
    setEditingEvent(event)
    setStatus(nextStatus)
    setPlace(event.place ?? '')
    setMessage(event.publicDescription || event.internalDescription)
    setOccurredAt(localDateTime(new Date(event.occurredAt)))
  }

  const cancelEditing = () => {
    if (!manifest) return
    setEditingEvent(null)
    setStatus('Departed')
    setPlace('')
    setMessage(statusMessage('Departed', manifest.portOfLoading, manifest.portOfDischarge))
    setOccurredAt(localDateTime())
  }

  const saveConnection = async () => {
    if (!manifestId || !canConnect) return
    setConnectConfirmOpen(false)
    setSavingConnection(true)
    try {
      await connectManifestTracking({
        manifestId,
        currentRowVersion:detail?.connection.rowVersion,
        provider,
        shippingCompanyName:companyName,
        externalReference:externalReference.trim().toUpperCase(),
        reason:'Save the external carrier page and reference used for this manifest',
      })
      await Promise.all([
        loadTracking(),
        refreshOperations(),
        queryClient.invalidateQueries({ queryKey:['dashboard-overview'] }),
      ])
      notify({
        title:isAir ? 'Air reference saved' : 'Container number saved',
        detail:isAir
          ? `${companyName} is ready for staff checks. The air reference is now also shown on ${manifest.manifestNumber}.`
          : `${externalReference.trim().toUpperCase()} is now also set on ${manifest.manifestNumber}. You do not need to enter it again.`,
      })
    } catch (error) {
      notify({ title:'Carrier reference was not saved', detail:userFacingError(error), tone:'danger' })
    } finally {
      setSavingConnection(false)
    }
  }

  const copyReference = async () => {
    try {
      await navigator.clipboard.writeText(externalReference)
      notify({ title:'Reference copied', detail:externalReference, presentation:'toast' })
    } catch {
      notify({ title:'Copy was blocked', detail:'Select the reference and copy it manually.', tone:'danger' })
    }
  }

  const publish = async () => {
    if (!manifestId || !detail || !canPublish) return
    setPublishConfirmOpen(false)
    setPublishing(true)
    try {
      if (editingEvent) {
        await editManifestTrackingUpdate({
          manifestId,
          eventId:editingEvent.id,
          rowVersion:editingEvent.rowVersion,
          message:message.trim(),
          place:status === 'In transit' ? place.trim() : undefined,
          occurredAt:new Date(occurredAt).toISOString(),
          reason:'Correct the published BiGSAM customer movement update',
        })
      } else {
        await publishManifestTrackingUpdate({
          manifestId,
          rowVersion:detail.connection.rowVersion,
          status,
          message:message.trim(),
          place:status === 'In transit' ? place.trim() : undefined,
          occurredAt:new Date(occurredAt).toISOString(),
          showToCustomer:true,
          reason:'Publish a checked BiGSAM movement to linked invoice tracking pages',
        })
      }
      setEditingEvent(null)
      setStatus('Departed')
      setPlace('')
      setMessage(manifest ? statusMessage('Departed', manifest.portOfLoading, manifest.portOfDischarge) : '')
      setOccurredAt(localDateTime())
      await Promise.all([
        loadTracking(),
        refreshOperations(),
        queryClient.invalidateQueries({ queryKey:['dashboard-overview'] }),
      ])
      notify({
        title:editingEvent ? 'Tracking update corrected' : 'Tracking update published',
        detail:`${affected.length} linked invoice tracking page${affected.length === 1 ? '' : 's'} now show the same status, time and message.`,
      })
    } catch (error) {
      notify({ title:'Tracking update was not saved', detail:userFacingError(error), tone:'danger' })
    } finally {
      setPublishing(false)
    }
  }

  if (!manifest) return <Card><EmptyState icon={<Ship size={21}/>} eyebrow="Manifest not found" title="This manifest is no longer available" description="Return to tracking and choose an active Air or Sea manifest." action={<Link className="button button-primary button-sm" to="/operations/tracking">Back to tracking</Link>}/></Card>

  const ModeIcon = isAir ? Plane : Ship
  const connectionReady = Boolean(detail)
  const draftReady = Boolean(detail && message.trim() && occurredAt)

  return <>
    <section className="tracking-detail-hero">
      <Link className="tracking-detail-back" to="/operations/tracking"><ChevronLeft size={14}/>All manifest tracking</Link>
      <div className="tracking-detail-heading">
        <div className={`tracking-detail-mode mode-${manifest.mode.toLowerCase()}`}><ModeIcon size={21}/><span>{manifest.mode} manifest</span></div>
        <div><span>{manifest.manifestNumber}</span><h1>Verify the movement. Publish the BiGSAM update.</h1><p>One approved update is sent to every linked invoice without exposing the carrier reference.</p></div>
        <span className={`tracking-state-text ${detail?.connection.status === 'Delayed' ? 'is-attention' : connectionReady ? 'is-ready' : 'is-pending'}`}>{loading ? 'Loading' : readableTrackingStatus(detail?.connection.status)}</span>
      </div>
      <div className="tracking-route-overview">
        <div><span>From</span><strong>{manifest.portOfLoading}</strong></div>
        <div className="tracking-route-line"><span/><ModeIcon size={16}/><span/></div>
        <div><span>To</span><strong>{manifest.portOfDischarge}</strong></div>
        <div className="tracking-route-meta"><div><UsersRound size={14}/><span>Linked invoices</span><strong>{affected.length}</strong></div><div><Clock3 size={14}/><span>Expected arrival</span><strong>{displayDate(detail?.connection.estimatedAt ?? manifest.clearedDate)}</strong></div></div>
      </div>
    </section>

    <div className="tracking-step-strip" aria-label="Tracking update progress">
      <div className={connectionReady ? 'is-complete':'is-current'}><span>{connectionReady ? <Check size={14}/>:'1'}</span><div><strong>Carrier reference</strong><small>Private staff record</small></div></div>
      <i aria-hidden="true"/>
      <div className={connectionReady ? draftReady ? 'is-complete':'is-current':''}><span>{draftReady ? <Check size={14}/>:'2'}</span><div><strong>Checked movement</strong><small>Stage, time and customer message</small></div></div>
      <i aria-hidden="true"/>
      <div className={draftReady ? 'is-current':''}><span>3</span><div><strong>Customer preview</strong><small>Review before publishing</small></div></div>
    </div>

    <div className="tracking-workspace-layout">
      <div className="tracking-edit-stack">
        <Card className="tracking-workflow-card">
          <div className="tracking-workflow-head"><span>1</span><div><small>Private staff check</small><h2>Connect the carrier reference</h2><p>Save the reference used to verify this manifest. Customers never see it.</p></div>{connectionReady && <strong className="tracking-complete-label"><CheckCircle2 size={14}/>Saved</strong>}</div>
          <div className="tracking-workflow-body">
            <div className="form-grid">
              <div><label className="field-label" htmlFor="tracking-provider">Carrier website *</label><AppSelect id="tracking-provider" className="field-select" value={provider} disabled={connectionClosed} onChange={(event) => changeProvider(event.target.value)}>{carriers.map((item) => <option key={item.provider} value={item.provider}>{item.name}</option>)}</AppSelect></div>
              <div><label className="field-label" htmlFor="carrier-reference">{isAir ? 'Air tracking reference':'Container number'} *</label><input id="carrier-reference" className="field-input" value={externalReference} disabled={connectionClosed} onChange={(event) => setExternalReference(event.target.value.toUpperCase())} placeholder={isAir ? 'Enter the carrier reference':'DFSU7298082'}/></div>
              {provider === 'OTHER' && <div className="form-grid-span"><label className="field-label" htmlFor="shipping-company">Carrier or airline name *</label><input id="shipping-company" className="field-input" value={shippingCompany} disabled={connectionClosed} onChange={(event) => setShippingCompany(event.target.value)} placeholder="Enter the official carrier name"/></div>}
            </div>
            {connectionClosed && <div className="issue-caution mt-3" role="status"><ShieldCheck size={15}/><p><strong>Carrier reference locked after departure.</strong> The official journey can only be corrected by the MD or Manager, with a typed confirmation.</p></div>}
            {!validReference && <div className="tracking-field-error">MSC container numbers use four letters followed by seven digits, for example DFSU7298082.</div>}
            <div className="tracking-workflow-actions">
              <Button loading={savingConnection} disabled={!canConnect} onClick={() => setConnectConfirmOpen(true)}><Anchor size={14}/>{connectionClosed ? 'Reference locked after departure' : detail ? 'Update private reference':'Save private reference'}</Button>
              {externalReference ? <Button variant="secondary" onClick={() => void copyReference()}><Copy size={14}/>Copy</Button> : null}
              {selectedCarrier?.trackingPageUrl ? <a className="button button-secondary button-md" href={selectedCarrier.trackingPageUrl} target="_blank" rel="noreferrer"><ExternalLink size={14}/>Check on {selectedCarrier.name}</a> : null}
            </div>
          </div>
        </Card>

        <Card className={`tracking-workflow-card ${!connectionReady ? 'is-locked':''}`}>
          <div className="tracking-workflow-head"><span>2</span><div><small>BiGSAM customer update</small><h2>{editingEvent ? `Edit ${status.toLowerCase()} update` : 'Record the checked movement'}</h2><p>Departed and Arrived use the route hubs automatically. Add as many In transit updates as the journey needs.</p></div>{!connectionReady ? <strong className="tracking-lock-label"><Link2 size={14}/>Connect carrier first</strong> : editingEvent ? <Button variant="secondary" size="sm" onClick={cancelEditing}><X size={13}/>Cancel edit</Button> : null}</div>
          <div className="tracking-workflow-body">
            <div className="form-grid">
              <div><label className="field-label" htmlFor="public-status">Journey stage *</label><AppSelect id="public-status" className="field-select" value={status} disabled={!connectionReady || Boolean(editingEvent) || journeyComplete} onChange={(event) => changeStatus(event.target.value as PublicStatus)}>{publicStatuses.map((item) => <option key={item}>{item}</option>)}</AppSelect></div>
              <div>
                <label className="field-label" htmlFor={status === 'In transit' ? 'public-location' : undefined}>{status === 'In transit' ? 'Transit location' : status === 'Departed' ? 'Departure hub' : 'Arrival hub'}</label>
                {status === 'In transit'
                  ? <><input id="public-location" className="field-input" value={place} disabled={!connectionReady} onChange={(event) => setPlace(event.target.value)} placeholder="Leave blank, or add the checked transit location"/><small className="tracking-field-note">A transit location is optional and can be added on any later update.</small></>
                  : <div className="tracking-fixed-location"><MapPin size={15}/><span>{resolvedPlace}</span><small>Set automatically from this manifest route</small></div>}
              </div>
            </div>
            <div className="tracking-message-field"><label className="field-label" htmlFor="public-message">Description *</label><textarea id="public-message" className="field-textarea" value={message} disabled={!connectionReady} onChange={(event) => setMessage(event.target.value)} placeholder="Write the clear update customers should see."/><small>{message.length}/500 · This description remains editable from the journey below.</small></div>
            <div className="form-grid">
              <div><label className="field-label" htmlFor="movement-time">Movement date and time *</label><input id="movement-time" type="datetime-local" className="field-input" value={occurredAt} disabled={!connectionReady} max={localDateTime(new Date(Date.now() + 5 * 60_000))} onChange={(event) => setOccurredAt(event.target.value)}/></div>
              <div className="tracking-publish-destination"><Eye size={16}/><span><strong>Publishes to every linked invoice</strong><small>{affected.length} customer tracking page{affected.length === 1 ? '' : 's'} will receive this checked update.</small></span></div>
            </div>
          </div>
        </Card>
      </div>

      <aside className="tracking-customer-preview">
        <div className="tracking-preview-head"><div><span><Eye size={12}/>Customer website preview</span><strong>What linked customers will see</strong></div><small>Carrier reference hidden</small></div>
        <div className="tracking-preview-screen">
          <div className="tracking-preview-brand"><span>BGL</span><div><strong>BiGSAM Global Logistics</strong><small>Verified shipment update</small></div></div>
          <div className="tracking-preview-status"><span className={previewStatus.toLowerCase().replace(/\s+/g,'-')}>{previewStatus}</span><small>{displayDate(previewTime, true)}</small><h3>{previewMessage}</h3><p><MapPin size={14}/>{previewPlace}</p></div>
          <div className="tracking-preview-route"><div><span>From</span><strong>{manifest.portOfLoading}</strong></div><div><ModeIcon size={16}/><span/></div><div><span>To</span><strong>{manifest.portOfDischarge}</strong></div></div>
          {detail?.connection.estimatedAt || manifest.clearedDate ? <div className="tracking-preview-eta"><Clock3 size={15}/><span>Expected arrival</span><strong>{displayDate(detail?.connection.estimatedAt || manifest.clearedDate)}</strong></div> : null}
          <div className="tracking-preview-invoices"><span>Applied to</span><strong>{invoiceNumbers.length} customer invoice{invoiceNumbers.length === 1 ? '':'s'}</strong><div>{invoiceNumbers.map((invoice) => <small key={invoice}>{invoice}</small>)}</div></div>
        </div>
        <div className="tracking-preview-safety"><ShieldCheck size={14}/><span>Customers see only BiGSAM wording, route, date, location and ETA.</span></div>
        <Button className="w-full" variant="primary" loading={publishing} disabled={!canPublish} onClick={() => setPublishConfirmOpen(true)}><Send size={14}/>{editingEvent ? 'Review and save changes' : 'Review and publish update'}</Button>
        {!canPublish && <p className="tracking-publish-help">{!connectionReady ? 'Save the carrier reference first.' : journeyComplete && !editingEvent ? 'This manifest has arrived. No further movement can be added; the journey remains in history.' : editingEvent && !canCorrectJourney ? 'Only the MD or Manager can correct an official journey update.' : !message.trim() ? 'Write the customer update to continue.' : 'Complete the required movement details.'}</p>}
      </aside>
    </div>

    <Card className="tracking-history-card">
      <div className="tracking-history-heading"><div><span>Official shipment journey</span><h2>Departed · In transit · Arrived</h2><p>Arrival is the final movement. Older carrier imports and estimates stay archived; only staff-checked updates reach customers.</p></div><strong>{events.length} update{events.length === 1 ? '':'s'}</strong></div>
      {journeyEvents.length ? <ol className="tracking-event-list">{journeyEvents.map((event, index) => <li key={event.id} className={event.reviewState === 'Published' ? 'is-published':'is-internal'}>
        <div className="tracking-event-marker">{index === journeyEvents.length - 1 ? <CheckCircle2 size={14}/>:<span/>}</div>
        <div className="tracking-event-time"><strong>{displayDate(event.occurredAt)}</strong><small>{displayDate(event.occurredAt, true).split(', ').at(-1)}</small></div>
        <div className="tracking-event-copy"><div><strong>{event.publicTitle || event.internalTitle}</strong><span>{eventStateLabel(event)}</span>{canCorrectJourney && <button type="button" className="tracking-event-edit" onClick={() => startEditing(event)}><Pencil size={11}/>Edit</button>}</div><p>{event.publicDescription || event.internalDescription}</p><small><MapPin size={11}/>{event.place || 'Transit location not published'}</small></div>
      </li>)}</ol> : <EmptyState compact icon={<Ship size={19}/>} eyebrow={loading ? 'Loading history':'Journey ready'} title={loading ? 'Loading movement history…':'No movements published yet'} description="The first checked BiGSAM update will appear here and on each linked customer tracking page."/>}
    </Card>

    <ConfirmDialog open={connectConfirmOpen} onClose={() => setConnectConfirmOpen(false)} onConfirm={() => void saveConnection()} title={detail ? 'Update this private carrier reference?':'Save this private carrier reference?'} description={`${externalReference || 'The reference'} will be kept with ${manifest.manifestNumber} for staff checks.`} impact={isAir ? 'The air reference will also update this manifest automatically. Customers continue to track only with their BiGSAM invoice number.' : 'The container number will also update this manifest automatically. Customers continue to track only with their BiGSAM invoice number.'} phrase={detail ? 'UPDATE':'CONNECT'} confirmLabel={detail ? 'Update reference':'Save reference'}/>
    <ConfirmDialog open={publishConfirmOpen} onClose={() => setPublishConfirmOpen(false)} onConfirm={() => void publish()} title={editingEvent ? 'Confirm this protected journey edit?' : 'Publish this customer update?'} description={`${status} · ${resolvedPlace || 'No transit location published'}.`} impact={editingEvent ? 'This changes an official departed journey, updates linked shipments and invoices, and is retained in the audit history.' : `${affected.length} linked invoice tracking page${affected.length === 1 ? '' : 's'} will show this exact stage, description, location and time.`} phrase={editingEvent ? 'CONFIRM EDIT':'PUBLISH'} confirmLabel={editingEvent ? 'Confirm edit':'Publish update'}/>
  </>
}
