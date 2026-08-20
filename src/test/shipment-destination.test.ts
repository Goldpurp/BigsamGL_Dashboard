import { describe, expect, it } from 'vitest'
import {
  addressWithOptionalCity,
  destinationHubLabel,
  suggestedDestinationState,
} from '../lib/shipment-destination'

describe('shipment destination fields', () => {
  it('normalizes the old warehouse wording to the Lagos hub', () => {
    expect(destinationHubLabel('Lagos warehouse collection')).toBe('Lagos Hub')
    expect(destinationHubLabel('Lagos Hub')).toBe('Lagos Hub')
  })

  it('suggests a state without pretending it is the delivery city', () => {
    expect(suggestedDestinationState('Lagos Hub')).toBe('Lagos')
    expect(suggestedDestinationState('Lagos Mainland')).toBe('Lagos')
    expect(suggestedDestinationState('Receiver city')).toBe('')
  })

  it('adds an optional city to a manual address only once', () => {
    expect(addressWithOptionalCity('12 Marina Road', 'Lagos')).toBe('12 Marina Road, Lagos')
    expect(addressWithOptionalCity('12 Marina Road, Lagos', 'Lagos')).toBe('12 Marina Road, Lagos')
    expect(addressWithOptionalCity('', 'Lagos')).toBe('Lagos')
  })
})
