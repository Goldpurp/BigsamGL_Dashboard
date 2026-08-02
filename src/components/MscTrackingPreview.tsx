import { Anchor, CalendarDays, Check, Container, MapPin, Minus, Printer, Search } from 'lucide-react'
import type { ExternalCarrierUpdate } from '../types'
import { Button, StatusPill } from './ui'

interface MscTrackingPreviewProps {
  update: ExternalCarrierUpdate
  referenceLabel?: string
  onPrint?: () => void
}

function formatDate(value?: string) {
  if (!value) return 'Not supplied'
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return value
  return parsed.toLocaleDateString('en-GB')
}

function formatDateTime(value?: string) {
  if (!value) return 'Not supplied'
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return value
  return parsed.toLocaleString('en-GB', { day:'2-digit', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit' })
}

function referenceHeading(update: ExternalCarrierUpdate, referenceLabel?: string) {
  const type = referenceLabel ?? update.referenceType ?? 'MSC reference'
  return `${type}: ${update.externalTrackingNumber}`
}

export function MscTrackingPreview({ update, referenceLabel, onPrint }: MscTrackingPreviewProps) {
  const latest = update.routeEvents?.[update.routeEvents.length - 1]
  const movementRows = update.routeEvents?.length ? update.routeEvents : [{
    id:update.externalEventId,
    status:update.title,
    location:update.location,
    occurredAt:update.occurredAt,
    transportMode:'Unknown' as const,
    vesselName:update.vesselName,
    voyageNumber:update.voyageNumber,
    customerVisible:false,
  }]

  return <section className="msc-site-card">
    <div className="msc-site-top">
      <div className="msc-site-brand">
        <span>BiGSAM</span>
        <strong>MSC tracking view</strong>
        <small>Fetched from the server adapter, then checked by staff before clients see it.</small>
      </div>
      <Button onClick={onPrint ?? (() => window.print())}><Printer size={14}/>Print</Button>
    </div>

    <div className="msc-site-search">
      <label className={update.referenceType === 'Booking' ? '' : 'active'}><span/>Container/Bill of Lading Number</label>
      <label className={update.referenceType === 'Booking' ? 'active' : ''}><span/>Booking Number</label>
      <div className="msc-site-searchbox"><strong>{update.externalTrackingNumber}</strong><Search size={18}/></div>
    </div>

    <div className="msc-site-heading">
      <h2>{referenceHeading(update, referenceLabel)}</h2>
      <StatusPill tone={update.isException ? 'red' : update.status === 'Delivered' ? 'green' : 'blue'}>{update.status}</StatusPill>
    </div>

    <div className="msc-site-summary">
      <div><span>{update.referenceType ?? 'Reference'}</span><strong>{update.externalTrackingNumber}</strong></div>
      <div><span>Shipped from</span><strong>{update.origin ?? 'Origin pending'}</strong></div>
      <div><span>Port of load</span><strong>{update.origin ?? 'Port pending'}</strong></div>
      <div><span>Port of discharge</span><strong>{update.destination ?? 'Destination pending'}</strong></div>
      <div><span>Latest move</span><strong>{update.location}</strong></div>
      <div><span>Expected date</span><strong>{formatDate(update.estimatedDeliveryAt)}</strong></div>
    </div>

    <h3 className="msc-site-section-title">Containers</h3>
    <div className="msc-site-container-card">
      <div><Container size={22}/><span>Container</span><strong>{update.externalTrackingNumber}</strong></div>
      <div><Anchor size={22}/><span>Vessel / voyage</span><strong>{[update.vesselName, update.voyageNumber].filter(Boolean).join(' · ') || 'Pending'}</strong></div>
      <div><MapPin size={22}/><span>Latest move</span><strong>{latest?.location ?? update.location}</strong></div>
      <div className="msc-site-state"><Check size={22}/></div>
      <div className="msc-site-state muted"><Minus size={22}/></div>
    </div>

    <div className="msc-site-events">
      <div className="msc-site-events-head">
        <span>Date</span>
        <span>Location</span>
        <span>Description</span>
        <span>Empty/Laden/Vessel/Voyage</span>
        <span>Handling facility</span>
      </div>
      {movementRows.map((event, index) => <div className="msc-site-event-row" key={event.id}>
        <div className="msc-site-event-marker"><span className={index === movementRows.length - 1 ? 'current' : ''}><CalendarDays size={14}/></span></div>
        <strong>{formatDate(event.occurredAt)}</strong>
        <span>{event.location}</span>
        <span>{event.status}</span>
        <span>{[event.transportMode, event.vesselName, event.voyageNumber].filter(Boolean).join(' · ') || 'Pending'}</span>
        <span>{event.customerVisible ? 'Approved for customer view' : 'Staff review needed'}</span>
      </div>)}
    </div>

    <div className="msc-site-note">
      <strong>Staff check required:</strong> this is not published to the customer website until BiGSAM reviews and approves the wording.
      <span> Last MSC check: {formatDateTime(update.occurredAt)}</span>
    </div>
  </section>
}
