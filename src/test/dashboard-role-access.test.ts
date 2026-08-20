import { describe, expect, it } from 'vitest'
import { hasApiPermission, type Permission } from '../context/AuthContext'

const visibleBusinessData = [
  'overview:read', 'sales:read', 'shipment:read', 'manifest:read', 'client:read',
  'finance:read', 'accounting:read', 'purchase:read', 'supplier:read', 'staff:read',
  'director:read', 'schedule:read', 'settings:read', 'report:read',
]

const mainDashboardAreas: Permission[] = [
  'overview:view', 'sales:view', 'bookings:view', 'operations:view', 'customers:view',
  'finance:view', 'accounting:view', 'purchases:view', 'contacts:view',
  'governance:view', 'schedule:view', 'workforce:view', 'reports:view', 'settings:view',
]

describe('dashboard hierarchy access', () => {
  it.each(['Supervisor', 'Secretary', 'Logistics team'])('%s sees every business-data area but not protected controls', () => {
    for (const permission of mainDashboardAreas) {
      expect(hasApiPermission(visibleBusinessData, permission), permission).toBe(true)
    }
    expect(hasApiPermission(visibleBusinessData, 'workforce:manage')).toBe(false)
    expect(hasApiPermission(visibleBusinessData, 'audit:view')).toBe(false)
    expect(hasApiPermission(visibleBusinessData, 'integrations:view')).toBe(false)
    expect(hasApiPermission(visibleBusinessData, 'data:manage')).toBe(false)
    expect(hasApiPermission(visibleBusinessData, 'settings:manage')).toBe(false)
  })

  it('Manager sees company controls but cannot open staff-account Admin tools', () => {
    const managerClaims = [
      ...visibleBusinessData, 'admin:manage', 'audit:read', 'integration:manage',
      'import:manage', 'finance:post',
    ]
    for (const permission of mainDashboardAreas) {
      expect(hasApiPermission(managerClaims, permission), permission).toBe(true)
    }
    expect(hasApiPermission(managerClaims, 'audit:view')).toBe(true)
    expect(hasApiPermission(managerClaims, 'integrations:view')).toBe(true)
    expect(hasApiPermission(managerClaims, 'data:manage')).toBe(true)
    expect(hasApiPermission(managerClaims, 'settings:manage')).toBe(true)
    expect(hasApiPermission(managerClaims, 'finance:approve')).toBe(true)
    expect(hasApiPermission(managerClaims, 'workforce:manage')).toBe(false)
  })

  it('MD receives the staff-account administration claim', () => {
    expect(hasApiPermission(['staff:manage'], 'workforce:manage')).toBe(true)
  })
})
