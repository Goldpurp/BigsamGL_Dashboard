export type TooltipPlacement = 'top' | 'bottom'

export interface TooltipPosition {
  left: number
  top: number
  placement: TooltipPlacement
}

export function resolveTooltipText(explicitText?: string | null, ariaLabel?: string | null) {
  return explicitText?.trim() || ariaLabel?.trim() || ''
}

export function calculateTooltipPosition(
  bounds: Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom'>,
  viewportWidth: number,
  viewportHeight: number,
): TooltipPosition {
  const edgeGap = 12
  const tooltipWidth = Math.min(260, Math.max(0, viewportWidth - edgeGap * 2))
  const halfWidth = tooltipWidth / 2
  const centeredLeft = bounds.left + (bounds.right - bounds.left) / 2
  const left = Math.min(
    Math.max(centeredLeft, edgeGap + halfWidth),
    Math.max(edgeGap + halfWidth, viewportWidth - edgeGap - halfWidth),
  )
  const placement: TooltipPlacement = bounds.bottom + 72 <= viewportHeight ? 'bottom' : 'top'

  return {
    left,
    top: placement === 'bottom' ? bounds.bottom + 9 : bounds.top - 9,
    placement,
  }
}
