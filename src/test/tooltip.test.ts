import { describe, expect, it } from 'vitest'
import { calculateTooltipPosition, resolveTooltipText } from '../lib/tooltip'

describe('shared dashboard tooltips', () => {
  it('prefers a functional explanation and falls back to the accessible label', () => {
    expect(resolveTooltipText(' Opens the invoice editor. ', 'Edit')).toBe('Opens the invoice editor.')
    expect(resolveTooltipText(undefined, 'Close panel')).toBe('Close panel')
  })

  it('keeps the tooltip inside the viewport and moves it above low controls', () => {
    expect(calculateTooltipPosition({ left:0, right:30, top:20, bottom:50 }, 320, 700)).toEqual({
      left:142,
      top:59,
      placement:'bottom',
    })
    expect(calculateTooltipPosition({ left:270, right:310, top:660, bottom:690 }, 320, 700)).toEqual({
      left:178,
      top:651,
      placement:'top',
    })
  })
})
