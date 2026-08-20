import { describe, expect, it } from 'vitest'
import { cargoIssueStateForApi, cargoIssueTypeForApi } from '../lib/cargo-issues'

describe('cargo issue API values', () => {
  it('uses valid backend issue types for every dashboard issue type', () => {
    expect(cargoIssueTypeForApi('Piece mismatch', 4, 3)).toBe('MissingPieces')
    expect(cargoIssueTypeForApi('Piece mismatch', 4, 5)).toBe('ExtraPieces')
    expect(cargoIssueTypeForApi('Client item mismatch', 1, 1)).toBe('ClientItemMismatch')
    expect(cargoIssueTypeForApi('Physical misplacement', 1, 0)).toBe('PhysicalMisplacement')
    expect(cargoIssueTypeForApi('Damage', 1, 1)).toBe('Damage')
  })

  it('maps in-progress dashboard states to the supported backend hold state', () => {
    expect(cargoIssueStateForApi('Open')).toBe('Open')
    expect(cargoIssueStateForApi('Searching')).toBe('OnHold')
    expect(cargoIssueStateForApi('Found · checking')).toBe('OnHold')
  })
})
