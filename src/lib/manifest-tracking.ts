import { ApiProblem, apiClient } from './api-client'
import { createUuid } from './uuid'

export type TrackingReferenceType =
  | 'ContainerNumber'
  | 'BillOfLading'
  | 'BookingNumber'
  | 'AirWaybill'
  | 'TrackingNumber'

export type TrackingEventKind = 'Movement' | 'Estimate'

export type TrackingReviewState = 'Draft' | 'Reviewed' | 'Published' | 'Rejected'

export interface ManifestTrackingConnection {
  id: string
  rowVersion: number
  manifestId: string
  manifestNumber: string
  branch: string
  provider: string
  shippingCompanyName: string
  externalReference: string
  referenceType: TrackingReferenceType
  status: 'NotConnected' | 'Connected' | 'InTransit' | 'Delayed' | 'Arrived' | 'Delivered'
  operationalStatus: 'Pending' | 'Closed'
  shipmentStatus: 'AtWarehouse' | 'OnTheMove' | 'Arrived' | 'Delivered'
  trackingPageUrl?: string | null
  providerStatus?: string | null
  lastKnownPlace?: string | null
  estimatedAt?: string | null
  lastSuccessfulSyncAt?: string | null
  nextSyncAt?: string | null
}

export interface ManifestTrackingEvent {
  id: string
  rowVersion: number
  source: 'Provider' | 'Staff'
  kind: TrackingEventKind
  reviewState: TrackingReviewState
  internalTitle: string
  internalDescription: string
  providerStatus?: string | null
  publicTitle?: string | null
  publicDescription?: string | null
  place?: string | null
  occurredAt: string
  estimatedAt?: string | null
  reviewedAt?: string | null
  publishedAt?: string | null
}

export interface ManifestTrackingDetail {
  connection: ManifestTrackingConnection
  events: {
    items: ManifestTrackingEvent[]
    page: number
    pageSize: number
    total: number
    totalPages: number
  }
}

interface Paged<T> {
  items: T[]
  page: number
  pageSize: number
  total: number
  totalPages: number
}

export interface CarrierTrackingOption {
  provider: string
  name: string
  trackingPageUrl?: string | null
  methods: Array<'Air' | 'Sea' | 'Courier'>
  referenceTypes: TrackingReferenceType[]
}

export async function listCarrierTrackingOptions() {
  return apiClient.request<CarrierTrackingOption[]>('/api/operations/tracking/carriers')
}

export async function listManifestTracking() {
  const response = await apiClient.request<Paged<ManifestTrackingConnection>>(
    '/api/operations/tracking?page=1&pageSize=100',
  )
  return response.items
}

export async function getManifestTracking(manifestId: string) {
  try {
    return await apiClient.request<ManifestTrackingDetail>(
      `/api/operations/tracking/${encodeURIComponent(manifestId)}?page=1&pageSize=100`,
    )
  } catch (error) {
    if (error instanceof ApiProblem && error.problem.status === 404) return null
    throw error
  }
}

export async function connectManifestTracking(input: {
  manifestId: string
  currentRowVersion?: number
  provider: string
  shippingCompanyName: string
  externalReference: string
  reason: string
}) {
  return apiClient.request<ManifestTrackingConnection>(
    `/api/operations/tracking/${encodeURIComponent(input.manifestId)}/connection`, {
      method:'PUT',
      headers:{
        'Idempotency-Key':createUuid(),
        ...(input.currentRowVersion
          ? { 'If-Match':`"${input.currentRowVersion}"` }
          : {}),
      },
      body:JSON.stringify({
        provider:input.provider,
        shippingCompanyName:input.shippingCompanyName,
        externalReference:input.externalReference,
        reason:input.reason,
      }),
    },
  )
}

export async function publishManifestTrackingUpdate(input: {
  manifestId: string
  rowVersion: number
  status: string
  message: string
  place?: string
  occurredAt: string
  estimatedAt?: string
  showToCustomer: boolean
  reason: string
}) {
  return apiClient.request<ManifestTrackingEvent>(
    `/api/operations/manifests/${encodeURIComponent(input.manifestId)}/client-tracking-update`, {
      method:'PATCH',
      headers:{
        'Idempotency-Key':createUuid(),
        'If-Match':`"${input.rowVersion}"`,
      },
      body:JSON.stringify({
        customerVisibleStatus:input.status,
        customerVisibleMessage:input.message,
        showToCustomer:input.showToCustomer,
        place:input.place || null,
        occurredAt:input.occurredAt,
        estimatedAt:input.estimatedAt || null,
        reason:input.reason,
      }),
    },
  )
}

export async function editManifestTrackingUpdate(input: {
  manifestId: string
  eventId: string
  rowVersion: number
  message: string
  place?: string
  occurredAt: string
  reason: string
}) {
  return apiClient.request<ManifestTrackingEvent>(
    `/api/operations/tracking/${encodeURIComponent(input.manifestId)}/events/${encodeURIComponent(input.eventId)}`, {
      method:'PATCH',
      headers:{ 'If-Match':`"${input.rowVersion}"` },
      body:JSON.stringify({
        customerVisibleMessage:input.message,
        place:input.place || null,
        occurredAt:input.occurredAt,
        reason:input.reason,
        confirmation:'CONFIRM EDIT',
      }),
    },
  )
}
