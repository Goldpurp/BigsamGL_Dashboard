import { describe, expect, it } from 'vitest'
import {
  advanceSuccessAcknowledgement,
  enqueueSuccessAcknowledgement,
  shouldShowSuccessAcknowledgement,
  type SuccessAcknowledgement,
} from '../context/AppContext'

describe('universal success acknowledgement routing', () => {
  it.each([
    ['implicit success', undefined],
    ['explicit success', 'success' as const],
  ])('routes %s feedback to the acknowledgement modal', (_label, tone) => {
    expect(shouldShowSuccessAcknowledgement(tone)).toBe(true)
  })

  it.each([
    ['warning', 'warning' as const],
    ['danger', 'danger' as const],
  ])('keeps %s feedback non-blocking', (_label, tone) => {
    expect(shouldShowSuccessAcknowledgement(tone)).toBe(false)
  })

  it('keeps explicitly lightweight success feedback as a toast', () => {
    expect(shouldShowSuccessAcknowledgement('success', 'toast')).toBe(false)
  })

  it('queues consecutive completions and reveals them in order', () => {
    const first: SuccessAcknowledgement = { id:1, title:'First saved', description:'First transaction completed.' }
    const second: SuccessAcknowledgement = { id:2, title:'Second saved', description:'Second transaction completed.' }
    const queued = enqueueSuccessAcknowledgement(
      enqueueSuccessAcknowledgement([], first),
      second,
    )

    expect(queued.map((item) => item.id)).toEqual([1, 2])
    expect(advanceSuccessAcknowledgement(queued)).toEqual([second])
  })
})
