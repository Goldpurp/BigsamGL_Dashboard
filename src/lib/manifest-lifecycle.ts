import type { Manifest } from '../types'

export const manifestRegisterViews = [
  'Preparing manifests',
  'Shipped manifests',
  'All history',
] as const

export type ManifestRegisterView = (typeof manifestRegisterViews)[number]

/**
 * Departure is the permanent manifest boundary. Pending records are still
 * being prepared at the origin hub; closed records have shipped and remain in
 * immutable history while tracking advances through transit and destination.
 */
export function manifestIsInRegisterView(
  operationalStatus: Manifest['operationalStatus'],
  view: ManifestRegisterView,
): boolean {
  if (view === 'All history') return true
  if (view === 'Preparing manifests') return operationalStatus === 'Pending'
  return operationalStatus === 'Closed'
}

export function manifestOperationalLabel(
  operationalStatus: Manifest['operationalStatus'],
): 'Preparing manifest' | 'Shipped manifest' {
  return operationalStatus === 'Closed' ? 'Shipped manifest' : 'Preparing manifest'
}
