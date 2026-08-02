import { ApiProblem, apiClient } from './api-client'
import type { ExchangeRateSnapshot, ExternalCarrierUpdate } from '../types'

export type MscReferenceType = 'ContainerNumber' | 'BillOfLading' | 'BookingNumber'
export const MSC_CONTAINER_NUMBER_PATTERN = /^[A-Z]{4}\d{7}$/
export const usesLiveIntegrations = true

export function isValidMscContainerNumber(reference: string) {
  return MSC_CONTAINER_NUMBER_PATTERN.test(reference.trim().toUpperCase().replace(/\s+/g, ''))
}

const inferMscReferenceType = (reference: string): MscReferenceType => {
  const clean = reference.trim().toUpperCase().replace(/\s+/g, '')
  if (MSC_CONTAINER_NUMBER_PATTERN.test(clean)) return 'ContainerNumber'
  if (clean.startsWith('MEDU')) return 'BillOfLading'
  return 'BookingNumber'
}

export function fetchExchangeRates(): Promise<ExchangeRateSnapshot> {
  return apiClient.request<ExchangeRateSnapshot>(
    '/api/integrations/exchange-rates/latest?baseCurrency=GBP',
  )
}

interface TrackingConnection {
  rowVersion: number
  provider: string
  externalReference: string
  referenceType: MscReferenceType
  publicTrackingToken?: string | null
}

interface TrackingEvent {
  id: string
  providerStatus?: string | null
  internalTitle: string
  internalDescription: string
  place?: string | null
  occurredAt: string
  estimatedAt?: string | null
}

interface TrackingSync {
  provider: string
  externalReference: string
  referenceType: MscReferenceType
  isMock: boolean
  events: TrackingEvent[]
}

export async function fetchMscTracking(
  manifestId: string,
  externalTrackingNumber: string,
  referenceType?: MscReferenceType,
): Promise<ExternalCarrierUpdate> {
  const cleanReference = externalTrackingNumber.trim().toUpperCase().replace(/\s+/g, '')
  const selectedReferenceType = referenceType ?? inferMscReferenceType(cleanReference)
  if (selectedReferenceType === 'ContainerNumber' && !isValidMscContainerNumber(cleanReference)) {
    throw new Error('Use four letters followed by seven digits, for example DFSU7298082.')
  }

  let current: TrackingConnection | null = null
  try {
    current = (await apiClient.request<{ connection: TrackingConnection }>(
      `/api/operations/tracking/${encodeURIComponent(manifestId)}`,
    )).connection
  } catch (error) {
    if (!(error instanceof ApiProblem) || error.problem.status !== 404) throw error
  }

  if (!current || current.externalReference !== cleanReference || current.referenceType !== selectedReferenceType) {
    await apiClient.request<TrackingConnection>(
      `/api/operations/tracking/${encodeURIComponent(manifestId)}/connection`, {
        method:'PUT',
        headers:{
          'Idempotency-Key':crypto.randomUUID(),
          ...(current ? { 'If-Match':`"${current.rowVersion}"` } : {}),
        },
        body:JSON.stringify({
          provider:'MSC',
          shippingCompanyName:'Mediterranean Shipping Company',
          externalReference:cleanReference,
          referenceType:selectedReferenceType,
          reason:'Connect MSC reference from the operations tracking screen',
        }),
      })
  }

  const response = await apiClient.request<TrackingSync>(
    `/api/operations/tracking/${encodeURIComponent(manifestId)}/sync`, {
      method:'POST',
      headers:{ 'Idempotency-Key':crypto.randomUUID() },
    })
  const actual = response.events.filter((event) => event.providerStatus === 'ACT')
  const latest = actual[actual.length - 1] ?? response.events[response.events.length - 1]
  if (!latest) throw new Error('MSC returned no movements for this reference.')
  const delivered = latest.internalTitle.includes('DELY')
  const delayed = latest.internalDescription.toLowerCase().includes('delay')
  return {
    provider:response.provider,
    carrierName:'Mediterranean Shipping Company',
    externalTrackingNumber:response.externalReference,
    referenceType:response.referenceType === 'BillOfLading' ? 'Bill of lading'
      : response.referenceType === 'BookingNumber' ? 'Booking' : 'Container',
    externalEventId:latest.id,
    status:delivered ? 'Delivered' : delayed ? 'Delayed' : 'On the move',
    title:latest.internalTitle,
    description:latest.internalDescription,
    location:latest.place ?? 'Location pending from MSC',
    occurredAt:latest.occurredAt,
    estimatedDeliveryAt:latest.estimatedAt ?? '',
    routeEvents:response.events.map((event) => ({
      id:event.id,
      status:event.internalTitle,
      location:event.place ?? 'Location pending',
      occurredAt:event.occurredAt,
      transportMode:event.internalTitle.includes('ARRI') || event.internalTitle.includes('DEPA')
        ? 'Vessel' : 'Terminal',
      customerVisible:false,
    })),
    isException:delayed,
    isMock:response.isMock,
  }
}
