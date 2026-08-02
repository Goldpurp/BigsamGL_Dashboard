import type { BranchId, Currency } from '../types'

export type OperatingBranchId = Exclude<BranchId, 'all'>
export type OperatingBranchName = 'Manchester' | 'Lagos' | 'Guangzhou'

export const branchNames: Record<OperatingBranchId, OperatingBranchName> = {
  manchester: 'Manchester',
  lagos: 'Lagos',
  guangzhou: 'Guangzhou',
}

export const branchCurrencies: Record<OperatingBranchId, Currency> = {
  manchester: 'GBP',
  lagos: 'NGN',
  guangzhou: 'USD',
}

export function branchIdFromText(value?: string | null): OperatingBranchId | null {
  const normalized = value?.trim().toLowerCase() ?? ''
  if (!normalized) return null
  if (normalized.includes('manchester') || normalized.includes('liverpool') || normalized.includes('united kingdom') || normalized === 'uk') return 'manchester'
  if (normalized.includes('lagos') || normalized.includes('nigeria')) return 'lagos'
  if (normalized.includes('guangzhou') || normalized.includes('china')) return 'guangzhou'
  return null
}

export function originBranchFromRoute(value?: string | null): OperatingBranchId | null {
  const origin = value?.split(/\s*(?:→|->|\bto\b)\s*/i)[0] ?? value
  return branchIdFromText(origin)
}

export function branchName(branch: BranchId) {
  return branch === 'all' ? 'All branches' : branchNames[branch]
}

export function branchMatches(value: string | undefined | null, branch: BranchId, includeCompanyWide = false) {
  if (branch === 'all') return true
  if (includeCompanyWide && value?.trim().toLowerCase() === 'all branches') return true
  return branchIdFromText(value) === branch
}

export function routeMatchesBranch(route: string | undefined | null, branch: BranchId) {
  if (branch === 'all') return true
  return originBranchFromRoute(route) === branch
}
