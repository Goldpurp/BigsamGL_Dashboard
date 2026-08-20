import { describe, expect, it } from 'vitest'
import { ApiProblem } from '../lib/api-client'
import {
  loadSnapshotSource,
  mapSnapshotRecords,
} from '../context/LiveOperationsContext'

describe('operations snapshot source isolation', () => {
  it('keeps a successful sales ledger response', async () => {
    const invoices = [{ id:'invoice-1' }, { id:'invoice-2' }]

    await expect(loadSnapshotSource(
      'Sales invoices',
      async () => ({ items:invoices }),
      { items:[] as typeof invoices },
    )).resolves.toEqual({ value:{ items:invoices } })
  })

  it('falls back only the failed source and reports which feed failed', async () => {
    const result = await loadSnapshotSource(
      'Staff directory',
      async () => {
        throw new ApiProblem({
          title:'Forbidden',
          detail:'This account cannot load the staff directory.',
          status:403,
        })
      },
      [] as string[],
    )

    expect(result.value).toEqual([])
    expect(result.warning).toEqual({
      source:'Staff directory',
      message:'This account cannot load the staff directory.',
    })
  })

  it('does not let a rejected secondary feed erase successful sales data', async () => {
    const [sales, staff] = await Promise.all([
      loadSnapshotSource('Sales invoices', async () => ['BGL41125INV'], [] as string[]),
      loadSnapshotSource('Staff directory', async () => {
        throw new Error('Staff service is temporarily unavailable.')
      }, [] as string[]),
    ])

    expect(sales.value).toEqual(['BGL41125INV'])
    expect(sales.warning).toBeUndefined()
    expect(staff.value).toEqual([])
    expect(staff.warning?.source).toBe('Staff directory')
  })

  it('keeps valid historical rows when one legacy row cannot be mapped', () => {
    const warnings: Array<{ source:string; message:string }> = []
    const records = mapSnapshotRecords(
      'Sales invoices',
      [
        { id:'BGL30003INV', amount:300 },
        { id:'BGL20002INV', amount:null },
        { id:'BGL10001INV', amount:100 },
      ],
      (record) => {
        if (typeof record.amount !== 'number') throw new Error('the amount is invalid.')
        return { id:record.id, amount:record.amount }
      },
      warnings,
    )

    expect(records.map((record) => record.id)).toEqual([
      'BGL30003INV',
      'BGL10001INV',
    ])
    expect(warnings).toEqual([{
      source:'Sales invoices',
      message:'1 historical record was skipped because the amount is invalid.',
    }])
  })
})
