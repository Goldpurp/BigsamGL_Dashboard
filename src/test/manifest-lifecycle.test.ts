import { describe, expect, it } from 'vitest'
import {
  manifestIsInRegisterView,
  manifestOperationalLabel,
} from '../lib/manifest-lifecycle'

describe('manifest lifecycle register', () => {
  it('keeps origin-hub work separate from departed manifest history', () => {
    expect(manifestIsInRegisterView('Pending', 'Preparing manifests')).toBe(true)
    expect(manifestIsInRegisterView('Closed', 'Preparing manifests')).toBe(false)
    expect(manifestIsInRegisterView('Closed', 'Shipped manifests')).toBe(true)
    expect(manifestIsInRegisterView('Pending', 'Shipped manifests')).toBe(false)
  })

  it('uses business wording instead of treating shipped records as new manifests', () => {
    expect(manifestOperationalLabel('Pending')).toBe('Preparing manifest')
    expect(manifestOperationalLabel('Closed')).toBe('Shipped manifest')
  })
})
