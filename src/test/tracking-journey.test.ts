import { describe, expect, it } from 'vitest'
import type { ManifestTrackingEvent } from '../lib/manifest-tracking'
import { sortTrackingJourneyEvents } from '../lib/tracking-journey'

function trackingEvent(
  id: string,
  title: string,
  occurredAt: string,
): ManifestTrackingEvent {
  return {
    id,
    rowVersion:1,
    source:'Staff',
    kind:'Movement',
    reviewState:'Published',
    internalTitle:title,
    internalDescription:`${title} update`,
    publicTitle:title,
    publicDescription:`${title} customer update`,
    occurredAt,
  }
}

describe('official tracking journey order', () => {
  it('always presents departed, transit, arrival and delivery in journey order', () => {
    const events = [
      trackingEvent('delivered', 'Delivered', '2026-08-18T10:00:00Z'),
      trackingEvent('transit-late', 'In transit', '2026-08-17T14:50:00Z'),
      trackingEvent('arrived', 'Arrived', '2026-08-17T14:50:00Z'),
      trackingEvent('departed', 'Departed', '2026-08-15T12:37:00Z'),
      trackingEvent('transit-early', 'In transit', '2026-08-16T09:00:00Z'),
    ]

    expect(sortTrackingJourneyEvents(events).map((event) => event.id)).toEqual([
      'departed',
      'transit-early',
      'transit-late',
      'arrived',
      'delivered',
    ])
  })

  it('keeps unclassified carrier movements between departure and arrival', () => {
    const events = [
      trackingEvent('arrived', 'Arrived', '2026-08-17T14:50:00Z'),
      trackingEvent('carrier-stop', 'Carrier checkpoint', '2026-08-16T09:00:00Z'),
      trackingEvent('departed', 'Departed', '2026-08-15T12:37:00Z'),
    ]

    expect(sortTrackingJourneyEvents(events).map((event) => event.id)).toEqual([
      'departed',
      'carrier-stop',
      'arrived',
    ])
  })

  it('does not mutate the API event collection', () => {
    const events = [
      trackingEvent('arrived', 'Arrived', '2026-08-17T14:50:00Z'),
      trackingEvent('departed', 'Departed', '2026-08-15T12:37:00Z'),
    ]

    sortTrackingJourneyEvents(events)

    expect(events.map((event) => event.id)).toEqual(['arrived', 'departed'])
  })
})
