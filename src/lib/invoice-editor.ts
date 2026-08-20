/**
 * Opens a shipment-created invoice in the authoritative combined editor and
 * preserves the exact invoice drawer to return to after save or cancellation.
 */
export function linkedInvoiceEditorPath(
  invoiceNumber: string,
  shipmentReference = invoiceNumber,
) {
  const returnTo = `/sales/invoices?invoice=${encodeURIComponent(invoiceNumber)}`
  const params = new URLSearchParams({
    edit:shipmentReference,
    source:'invoice',
    return:returnTo,
  })
  return `/shipments?${params.toString()}`
}
