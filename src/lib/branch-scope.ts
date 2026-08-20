import type { BranchId, Currency } from '../types'

export type OperatingBranchId = Exclude<BranchId, 'all'>
export type OperatingBranchName = 'Manchester' | 'Lagos' | 'Guangzhou'

export const defaultOperatingBranch: OperatingBranchId = 'manchester'

export const operatingBranchOrder: OperatingBranchId[] = [
  'manchester',
  'lagos',
  'guangzhou',
]

export const branchNames: Record<OperatingBranchId, OperatingBranchName> = {
  manchester: 'Manchester',
  lagos: 'Lagos',
  guangzhou: 'Guangzhou',
}

export const branchHubCodes: Record<OperatingBranchId, string> = {
  manchester: 'MAN UK',
  lagos: 'LOS NG',
  guangzhou: 'GUA CN',
}

export const branchCurrencies: Record<OperatingBranchId, Currency> = {
  manchester: 'GBP',
  lagos: 'NGN',
  guangzhou: 'USD',
}

export function branchIdFromText(value?: string | null): OperatingBranchId | null {
  const normalized = value?.trim().toLowerCase() ?? ''
  if (!normalized) return null
  if (normalized.includes('manchester') || normalized.includes('liverpool') || normalized.includes('united kingdom') || normalized === 'uk' || normalized === 'man uk' || normalized === 'uk-man') return 'manchester'
  if (normalized.includes('lagos') || normalized.includes('nigeria') || normalized === 'los ng' || normalized === 'ng-los') return 'lagos'
  if (normalized.includes('guangzhou') || normalized.includes('china') || normalized === 'gua cn' || normalized === 'cn-gz') return 'guangzhou'
  return null
}

export function operatingBranchFromValue(value?: string | null): OperatingBranchId {
  return branchIdFromText(value) ?? defaultOperatingBranch
}

export function branchHubCode(branch: BranchId) {
  return branchHubCodes[branch === 'all' ? defaultOperatingBranch : branch]
}

export function originBranchFromRoute(value?: string | null): OperatingBranchId | null {
  const origin = value?.split(/\s*(?:→|->|\bto\b)\s*/i)[0] ?? value
  return branchIdFromText(origin)
}

export function branchName(branch: OperatingBranchId): OperatingBranchName
export function branchName(branch: BranchId): string
export function branchName(branch: BranchId): string {
  return branchNames[branch === 'all' ? defaultOperatingBranch : branch]
}

export function resolveScopedBranchName(
  value: string | undefined | null,
  selectedBranch: OperatingBranchId,
) {
  const resolved = branchIdFromText(value)
  return branchName(resolved ?? selectedBranch)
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
