import { describe, expect, it } from 'vitest'
import {
  requiresScheduleActionReason,
  scheduleActionDate,
  scheduleTimeZoneForHub,
} from '../lib/schedule-action'

describe('schedule action date policy', () => {
  it('uses the schedule hub timezone when resolving the action date', () => {
    expect(scheduleActionDate(new Date('2026-08-09T20:00:00Z'), 'Africa/Lagos')).toBe('2026-08-09')
  })

  it('does not require a reason when the action happens on the scheduled local date', () => {
    expect(
      requiresScheduleActionReason('2026-08-09', 'Africa/Lagos', new Date('2026-08-09T20:00:00Z')),
    ).toBe(false)
  })

  it('requires a reason when the action happens on another local date', () => {
    expect(
      requiresScheduleActionReason('2026-08-09', 'Africa/Lagos', new Date('2026-08-10T00:05:00Z')),
    ).toBe(true)
  })

  it('maps each working hub to its business timezone', () => {
    expect(scheduleTimeZoneForHub('Manchester')).toBe('Europe/London')
    expect(scheduleTimeZoneForHub('Lagos')).toBe('Africa/Lagos')
    expect(scheduleTimeZoneForHub('Guangzhou')).toBe('Asia/Shanghai')
  })
})
