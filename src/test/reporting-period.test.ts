import { describe, expect, it } from 'vitest'
import { reportingPeriodRange } from '../lib/reporting-period'

const midday = new Date(2026, 7, 15, 12, 0, 0)

describe('workspace reporting periods', () => {
  it.each([
    ['Today', '2026-08-15', '2026-08-15'],
    ['Last 7 days', '2026-08-09', '2026-08-15'],
    ['This month', '2026-08-01', '2026-08-31'],
    ['Last 90 days', '2026-05-18', '2026-08-15'],
    ['This year', '2026-01-01', '2026-12-31'],
  ] as const)('maps %s to an inclusive calendar range', (period, from, to) => {
    const range = reportingPeriodRange(period, midday)

    expect(range.fromDate).toBe(from)
    expect(range.toDate).toBe(to)
    expect(range.from.getHours()).toBe(0)
    expect(range.to.getHours()).toBe(23)
  })
})

