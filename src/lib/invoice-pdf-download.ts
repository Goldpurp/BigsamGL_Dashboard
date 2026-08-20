import type { Customer, CustomerShipment, Invoice, Receipt } from '../types'

export interface InvoicePdfDownloadInput {
  invoice: Invoice
  customer?: Customer
  shipment?: CustomerShipment
  receipts: Receipt[]
}

/**
 * Loads the full invoice document template only when a PDF is requested. This
 * keeps shipment-list rendering light while ensuring every invoice entry point
 * uses the same branded Chromium PDF instead of the legacy text renderer.
 */
export async function downloadInvoiceDocumentPdf(input: InvoicePdfDownloadInput) {
  const { downloadInvoiceSheetPdf } = await import('../pages/SalesInvoicesPage')
  await downloadInvoiceSheetPdf({
    ...input,
    canManagePayments:false,
  })
}
