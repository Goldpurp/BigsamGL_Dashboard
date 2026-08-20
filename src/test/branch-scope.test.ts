import { describe, expect, it } from 'vitest'
import {
  branchHubCode,
  branchHubCodes,
  branchIdFromText,
  defaultOperatingBranch,
  operatingBranchFromValue,
  operatingBranchOrder,
  resolveScopedBranchName,
} from '../lib/branch-scope'

describe('hub scope presentation', () => {
  it('uses Manchester as the safe default for old or invalid preferences', () => {
    expect(defaultOperatingBranch).toBe('manchester')
    expect(operatingBranchFromValue('all')).toBe('manchester')
    expect(operatingBranchFromValue('legacy-unknown')).toBe('manchester')
  })

  it('presents only the three real hubs in their business order', () => {
    expect(operatingBranchOrder.map((branch) => branchHubCodes[branch])).toEqual([
      'MAN UK',
      'LOS NG',
      'GUA CN',
    ])
  })

  it('accepts the short hub codes without exposing an all-branches label', () => {
    expect(branchIdFromText('MAN UK')).toBe('manchester')
    expect(branchIdFromText('LOS NG')).toBe('lagos')
    expect(branchIdFromText('GUA CN')).toBe('guangzhou')
    expect(branchHubCode('all')).toBe('MAN UK')
  })

  it('keeps direct records in the selected hub when no linked record supplies a branch', () => {
    expect(resolveScopedBranchName(undefined, 'lagos')).toBe('Lagos')
    expect(resolveScopedBranchName('Active branch', 'guangzhou')).toBe('Guangzhou')
    expect(resolveScopedBranchName('UK-MAN', 'lagos')).toBe('Manchester')
  })
})
