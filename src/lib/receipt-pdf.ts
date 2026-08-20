import { createElement } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { ReceiptPrint } from '../components/ReceiptPrint'
import type { Receipt } from '../types'
import { downloadRenderedDocumentPdf } from './rendered-document-pdf'

async function waitForDocumentFonts() {
  if (!document.fonts) return
  await Promise.race([
    document.fonts.ready,
    new Promise<void>((resolve) => window.setTimeout(resolve, 2_500)),
  ])
}

/**
 * Renders the canonical receipt component off-screen and sends that exact DOM
 * to Chromium. This deliberately shares the invoice document header and print
 * CSS instead of maintaining a second fixed-coordinate PDF implementation.
 */
export async function downloadReceiptPdf(
  receipt: Receipt,
  label = 'Payment receipt',
) {
  const host = document.createElement('div')
  host.setAttribute('aria-hidden', 'true')
  Object.assign(host.style, {
    position:'fixed',
    left:'-10000px',
    top:'0',
    width:'760px',
    visibility:'hidden',
    pointerEvents:'none',
  })
  document.body.appendChild(host)
  const root = createRoot(host)

  try {
    // The download can be initiated from a backgrounded drawer or action menu.
    // A requestAnimationFrame wait can be indefinitely throttled in that state,
    // so commit the print-only React tree synchronously before cloning it.
    flushSync(() => root.render(createElement(ReceiptPrint, { receipt, label })))
    await waitForDocumentFonts()
    const source = host.querySelector<HTMLElement>('.receipt-print-area')
    if (!source) throw new Error('The receipt print template could not be prepared.')
    const customer = receipt.customerName.trim().replace(/[^a-z0-9_-]+/gi, '-')
    await downloadRenderedDocumentPdf(
      source,
      `${receipt.receiptNumber}-${customer || 'customer'}-BiGSAM-receipt.pdf`,
    )
  } finally {
    root.unmount()
    host.remove()
  }
}
