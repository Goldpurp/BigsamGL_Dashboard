import type { UserRole } from '../types'

export function normalizeCompanyRole(role: string): UserRole {
  const value = role.trim()
  if (['Admin', 'SuperAdmin', 'Administrator', 'MD'].includes(value)) return 'MD'
  if (value === 'Manager') return 'Manager'
  if (value === 'Supervisor') return 'Supervisor'
  if (['Receptionist', 'Secretary'].includes(value)) return 'Secretary'
  if (['LogisticsTeam', 'Logistics team', 'Staff', 'Operator'].includes(value)) return 'LogisticsTeam'
  return 'LogisticsTeam'
}

export function jobTitleForAccessRole(role: string) {
  const normalized = normalizeCompanyRole(role)
  if (normalized === 'MD') return 'Managing Director'
  if (normalized === 'LogisticsTeam') return 'Logistics Team'
  return normalized
}
