import { describe, expect, it } from 'vitest'
import { activeDeviceCount } from '../lib/active-sessions'

describe('active device counting', () => {
  it('counts distinct devices rather than browser sessions', () => {
    expect(activeDeviceCount([
      { id:'session-1', deviceKey:'device-a' },
      { id:'session-2', deviceKey:'device-a' },
      { id:'session-3', deviceKey:'device-b' },
    ])).toBe(2)
  })

  it('uses the session id when an old session has no device key', () => {
    expect(activeDeviceCount([{ id:'session-1' }, { id:'session-2' }])).toBe(2)
  })
})
