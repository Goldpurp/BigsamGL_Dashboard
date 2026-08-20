import { describe, expect, it } from 'vitest'
import { jobTitleForAccessRole, normalizeCompanyRole } from '../lib/staff-role'

describe('staff access role job titles', () => {
  it('uses the company role as the authoritative job title', () => {
    expect(jobTitleForAccessRole('MD')).toBe('Managing Director')
    expect(jobTitleForAccessRole('Manager')).toBe('Manager')
    expect(jobTitleForAccessRole('Supervisor')).toBe('Supervisor')
    expect(jobTitleForAccessRole('Secretary')).toBe('Secretary')
    expect(jobTitleForAccessRole('LogisticsTeam')).toBe('Logistics Team')
  })

  it('normalizes legacy roles during a rolling deployment', () => {
    expect(normalizeCompanyRole('Admin')).toBe('MD')
    expect(normalizeCompanyRole('Receptionist')).toBe('Secretary')
    expect(normalizeCompanyRole('Operator')).toBe('LogisticsTeam')
    expect(normalizeCompanyRole('Staff')).toBe('LogisticsTeam')
  })
})
