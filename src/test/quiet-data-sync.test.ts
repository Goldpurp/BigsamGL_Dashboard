import { describe, expect, it } from 'vitest'
import { isBusinessMutation, QUIET_DATA_REFRESH_INTERVAL_MS } from '../lib/quiet-data-sync'

describe('quiet business data synchronisation', () => {
  it('refreshes active data every thirty seconds', () => {
    expect(QUIET_DATA_REFRESH_INTERVAL_MS).toBe(30_000)
  })

  it('announces successful business writes but not reads or presence heartbeats', () => {
    expect(isBusinessMutation('POST', '/api/customer-shipments')).toBe(true)
    expect(isBusinessMutation('PATCH', '/api/finance/invoices/1')).toBe(true)
    expect(isBusinessMutation('DELETE', '/api/operations/manifests/1')).toBe(true)
    expect(isBusinessMutation('GET', '/api/customer-shipments')).toBe(false)
    expect(isBusinessMutation('POST', '/api/auth/presence')).toBe(false)
    expect(isBusinessMutation('POST', '/api/auth/refresh')).toBe(false)
  })
})
