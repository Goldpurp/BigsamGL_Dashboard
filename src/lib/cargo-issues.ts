import type { CargoIssueStatus, CargoIssueType } from '../types'

export type CargoIssueApiType =
  | 'ClientItemMismatch'
  | 'PhysicalMisplacement'
  | 'MissingPieces'
  | 'ExtraPieces'
  | 'Damage'

export function cargoIssueTypeForApi(
  type: CargoIssueType,
  expectedPieces: number,
  foundPieces: number,
): CargoIssueApiType {
  if (type === 'Piece mismatch') {
    return foundPieces > expectedPieces ? 'ExtraPieces' : 'MissingPieces'
  }
  if (type === 'Client item mismatch') return 'ClientItemMismatch'
  if (type === 'Physical misplacement') return 'PhysicalMisplacement'
  return 'Damage'
}

export function cargoIssueStateForApi(status: CargoIssueStatus): 'Open' | 'OnHold' {
  return status === 'Open' ? 'Open' : 'OnHold'
}
