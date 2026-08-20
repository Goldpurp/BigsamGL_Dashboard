import { describe, expect, it } from 'vitest'
import { isOpaqueIdentifier, maskedEmail, maskedPhone, safeRecordRef, visibleRecordReference } from '../lib/format'
import { randomDocumentNumber, randomPublicReference } from '../lib/public-reference'

describe('customer-facing record references', () => {
  it('recognises internal UUID values', () => {
    expect(isOpaqueIdentifier('e4bced4a-4b26-4b19-9517-ae0cc954f18d')).toBe(true)
    expect(isOpaqueIdentifier('BGL0184INV')).toBe(false)
  })

  it('replaces internal UUID values with a readable label', () => {
    expect(visibleRecordReference('e4bced4a-4b26-4b19-9517-ae0cc954f18d', 'Staff')).toBe('Staff record')
    expect(visibleRecordReference('BGL0184INV', 'Invoice')).toBe('BGL0184INV')
    expect(safeRecordRef('BGL-STF-Z2D8NH72', 'Staff')).toBe('BGL-STF-Z2D8NH72')
  })

  it('shows complete contact details instead of masking them', () => {
    expect(maskedEmail('taiwo.operations@bigsamgl.com')).toBe('taiwo.operations@bigsamgl.com')
    expect(maskedPhone('+44 161 223 2750')).toBe('+44 161 223 2750')
  })

  it('creates non-enumerable public references without revealing record counts', () => {
    const customers = Array.from({ length: 50 }, () => randomPublicReference('BGL-CUS-'))
    const invoices = Array.from({ length: 50 }, () => randomDocumentNumber('INV'))

    expect(new Set(customers).size).toBe(customers.length)
    expect(new Set(invoices).size).toBe(invoices.length)
    customers.forEach((value) => expect(value).toMatch(/^BGL-CUS-[2-9A-HJ-NP-Z]{10}$/))
    invoices.forEach((value) => expect(value).toMatch(/^BGL[1-9][0-9]{4}INV$/))
  })
})
