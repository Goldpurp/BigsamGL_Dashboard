import { createPortal } from 'react-dom'
import { useEffect, useId, useRef, useState } from 'react'
import { calculateTooltipPosition, resolveTooltipText, type TooltipPosition } from '../lib/tooltip'

const TOOLTIP_TARGET_SELECTOR = [
  '[data-tooltip]',
  'button[aria-label]',
  'a[aria-label]',
  '[role="button"][aria-label]',
].join(',')

type VisibleTooltip = TooltipPosition & { text: string }

function tooltipTarget(node: EventTarget | null) {
  if (!(node instanceof Element)) return null
  const target = node.closest<HTMLElement>(TOOLTIP_TARGET_SELECTOR)
  if (!target || target.dataset.tooltip === 'off' || target.closest('[aria-hidden="true"]')) return null
  return target
}

function tooltipText(target: HTMLElement) {
  return resolveTooltipText(target.dataset.tooltip, target.getAttribute('aria-label'))
}

/**
 * One delegated tooltip layer for the whole dashboard. Existing accessible labels
 * on compact controls become hover/focus help, while `data-tooltip` can provide a
 * fuller explanation for navigation and other controls with visible labels.
 */
export function AppTooltip() {
  const tooltipId = useId()
  const [tooltip, setTooltip] = useState<VisibleTooltip | null>(null)
  const activeTargetRef = useRef<HTMLElement | null>(null)
  const timerRef = useRef<number | null>(null)

  useEffect(() => {
    const clearTimer = () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
      timerRef.current = null
    }

    const removeDescription = (target: HTMLElement | null) => {
      if (!target) return
      const next = (target.getAttribute('aria-describedby') ?? '')
        .split(/\s+/)
        .filter((value) => value && value !== tooltipId)
        .join(' ')
      if (next) target.setAttribute('aria-describedby', next)
      else target.removeAttribute('aria-describedby')
    }

    const hide = (force = false) => {
      const activeTarget = activeTargetRef.current
      if (!force && activeTarget?.contains(document.activeElement)) return
      clearTimer()
      removeDescription(activeTarget)
      activeTargetRef.current = null
      setTooltip(null)
    }

    const show = (target: HTMLElement) => {
      const text = tooltipText(target)
      if (!text || !target.isConnected) return
      const position = calculateTooltipPosition(target.getBoundingClientRect(), window.innerWidth, window.innerHeight)
      const describedBy = new Set((target.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean))
      describedBy.add(tooltipId)
      target.setAttribute('aria-describedby', [...describedBy].join(' '))
      setTooltip({ text, ...position })
    }

    const queue = (target: HTMLElement, delay: number) => {
      if (activeTargetRef.current !== target) {
        removeDescription(activeTargetRef.current)
        setTooltip(null)
      }
      activeTargetRef.current = target
      clearTimer()
      timerRef.current = window.setTimeout(() => show(target), delay)
    }

    const handlePointerOver = (event: PointerEvent) => {
      const target = tooltipTarget(event.target)
      if (!target || activeTargetRef.current === target) return
      queue(target, 500)
    }

    const handlePointerOut = (event: PointerEvent) => {
      const target = tooltipTarget(event.target)
      if (!target || target !== activeTargetRef.current) return
      if (event.relatedTarget instanceof Node && target.contains(event.relatedTarget)) return
      hide()
    }

    const handleFocusIn = (event: FocusEvent) => {
      const target = tooltipTarget(event.target)
      if (target) queue(target, 120)
    }

    const handleFocusOut = (event: FocusEvent) => {
      const target = tooltipTarget(event.target)
      if (!target || target !== activeTargetRef.current) return
      if (event.relatedTarget instanceof Node && target.contains(event.relatedTarget)) return
      hide(true)
    }

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') hide(true)
    }

    const handleViewportChange = () => hide(true)

    document.addEventListener('pointerover', handlePointerOver)
    document.addEventListener('pointerout', handlePointerOut)
    document.addEventListener('focusin', handleFocusIn)
    document.addEventListener('focusout', handleFocusOut)
    document.addEventListener('keydown', handleEscape)
    document.addEventListener('scroll', handleViewportChange, { capture: true, passive: true })
    window.addEventListener('resize', handleViewportChange, { passive: true })

    return () => {
      clearTimer()
      removeDescription(activeTargetRef.current)
      document.removeEventListener('pointerover', handlePointerOver)
      document.removeEventListener('pointerout', handlePointerOut)
      document.removeEventListener('focusin', handleFocusIn)
      document.removeEventListener('focusout', handleFocusOut)
      document.removeEventListener('keydown', handleEscape)
      document.removeEventListener('scroll', handleViewportChange, true)
      window.removeEventListener('resize', handleViewportChange)
    }
  }, [tooltipId])

  if (!tooltip) return null

  return createPortal(
    <div
      id={tooltipId}
      className="app-tooltip"
      data-placement={tooltip.placement}
      role="tooltip"
      style={{ left: tooltip.left, top: tooltip.top }}
    >
      {tooltip.text}
    </div>,
    document.body,
  )
}
