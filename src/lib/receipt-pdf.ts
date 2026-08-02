import { branchIdFromText } from './branch-scope'
import {
  branchDocumentInfo,
  companyDocumentInfo,
  companyPaymentAccount,
} from './company'
import type { Receipt } from '../types'

const logoPath = '/brand/bigsam-logo-pdf.jpg'
const logoWidth = 504
const logoHeight = 496
const encoder = new TextEncoder()

function ascii(value: unknown) {
  return String(value ?? '')
    .replace(/[₦]/g, 'NGN ')
    .replace(/[¥]/g, 'CNY ')
    .replace(/[–—]/g, '-')
    .replace(/[^\x20-\x7E£]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function pdfText(value: unknown) {
  return ascii(value).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)')
}

function moneyPlain(amount: number, currency: Receipt['currency']) {
  const symbol: Record<Receipt['currency'], string> = { GBP:'£', NGN:'₦', USD:'$', CNY:'¥', EUR:'€' }
  return `${symbol[currency]}${amount.toLocaleString('en-GB', { minimumFractionDigits:2, maximumFractionDigits:2 })}`
}

function wrapPlain(value: string, maxLength: number) {
  const words = ascii(value).split(' ')
  const lines: string[] = []
  for (const word of words) {
    const current = lines.at(-1)
    if (!current || `${current} ${word}`.length > maxLength) lines.push(word)
    else lines[lines.length - 1] = `${current} ${word}`
  }
  return lines
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename.replace(/[^a-z0-9._-]/gi, '-')
  link.rel = 'noopener'
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function text(x: number, y: number, value: unknown, size = 10, bold = false, color = '0.16 0.22 0.30') {
  return `BT ${color} rg /${bold ? 'F2' : 'F1'} ${size} Tf ${x} ${y} Td (${pdfText(value)}) Tj ET\n`
}

function line(x1: number, y1: number, x2: number, y2: number, color = '0.86 0.90 0.88', width = 0.8) {
  return `q ${width} w ${color} RG ${x1} ${y1} m ${x2} ${y2} l S Q\n`
}

function rect(x: number, y: number, w: number, h: number, color: string, stroke?: string) {
  return stroke ? `q ${color} rg ${stroke} RG ${x} ${y} ${w} ${h} re B Q\n` : `q ${color} rg ${x} ${y} ${w} ${h} re f Q\n`
}

function detailRow(label: string, value: string, x: number, y: number, width = 238) {
  return [
    line(x, y - 8, x + width, y - 8),
    text(x, y + 5, label.toUpperCase(), 7.4, true, '0.48 0.54 0.61'),
    text(x + width - Math.min(160, width * 0.62), y + 5, value, 8.6, true, '0.15 0.20 0.28'),
  ].join('')
}

function makePdf(objects: Array<string | Uint8Array>) {
  const chunks: Uint8Array[] = []
  const offsets: number[] = []
  let length = 0
  const push = (part: string | Uint8Array) => {
    const bytes = typeof part === 'string' ? encoder.encode(part) : part
    chunks.push(bytes)
    length += bytes.length
  }
  push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n')
  objects.forEach((object, index) => {
    offsets[index + 1] = length
    push(`${index + 1} 0 obj\n`)
    push(object)
    push('\nendobj\n')
  })
  const xrefOffset = length
  push(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`)
  for (let index = 1; index <= objects.length; index += 1) push(`${String(offsets[index]).padStart(10, '0')} 00000 n \n`)
  push(`trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 9 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`)
  const output = new Uint8Array(length)
  let offset = 0
  chunks.forEach((chunk) => {
    output.set(chunk, offset)
    offset += chunk.length
  })
  return new Blob([output], { type:'application/pdf' })
}

export async function createReceiptPdf(receipt: Receipt, label = 'Payment receipt') {
  const branchId = branchIdFromText(receipt.branch) ?? 'manchester'
  const branch = branchDocumentInfo[branchId]
  const receivingAccount = companyPaymentAccount(receipt.currency)
  const companyPaymentRoute = receipt.paymentMethod === 'Bank transfer'
    ? `${receivingAccount.bankName} - ${receivingAccount.accountName}`
    : receipt.paymentMethod === 'Card'
      ? 'Approved BiGSAM card settlement'
      : `${branch.name} branch cash till`
  const recordedPaymentAccount = receipt.paymentMethod === 'Bank transfer'
    ? receivingAccount.accountNumber
    : receipt.settlementAccount || (receipt.paymentMethod === 'Cash' ? 'Branch cash till' : 'Company card settlement')
  const logoBuffer = await fetch(logoPath).then((response) => response.arrayBuffer())
  const logo = new Uint8Array(logoBuffer as ArrayBuffer)
  const title = `${receipt.receiptNumber} - BiGSAM receipt`
  const statusColor = receipt.status === 'Issued' ? '0.06 0.48 0.36' : '0.70 0.20 0.20'

  const content = [
    rect(0, 0, 595, 842, '1 1 1'),
    'q /GS1 gs 340 0 0 334 132 240 cm /Im1 Do Q\n',
    `q 78 0 0 77 42 752 cm /Im1 Do Q\n`,
    text(176, 816, companyDocumentInfo.legalName.toUpperCase(), 16.5, true, '0 0 0'),
    text(150, 797, `Manchester Address: ${companyDocumentInfo.manchesterAddress}`, 7.2, false, '0 0 0'),
    text(150, 783, `Lagos Address: ${companyDocumentInfo.lagosAddress}`, 7.2, false, '0 0 0'),
    text(150, 769, `Manchester Tel: ${companyDocumentInfo.manchesterPhone}  Lagos Tel: ${companyDocumentInfo.lagosPhone}`, 7.2, false, '0 0 0'),
    text(150, 755, `Email: ${companyDocumentInfo.email}  Website: ${companyDocumentInfo.website}`, 7.2, false, '0 0 0'),
    text(219, 741, `${companyDocumentInfo.companyNumber}  ${companyDocumentInfo.vatNumber}`, 7.4, true, '0 0 0'),
    line(38, 726, 557, 726, '0.10 0.13 0.16', 1.4),
    text(42, 706, label.toUpperCase(), 9.2, true, '0.06 0.49 0.36'),
    text(414, 706, receipt.receiptNumber, 14.5, true, '0.07 0.13 0.22'),
    text(503, 690, receipt.status, 8, true, statusColor),

    rect(38, 646, 519, 38, '0.97 0.99 0.98', '0.84 0.90 0.87'),
    text(50, 670, 'RECEIPT NO.', 6.8, true, '0.48 0.54 0.61'), text(50, 656, receipt.receiptNumber, 9.2, true),
    text(230, 670, 'INVOICE NO.', 6.8, true, '0.48 0.54 0.61'), text(230, 656, receipt.invoiceId, 9.2, true),
    text(399, 670, 'DATE ISSUED', 6.8, true, '0.48 0.54 0.61'), text(399, 656, receipt.issuedAt, 8.5, true),

    rect(38, 582, 519, 48, '0.94 0.98 0.96', '0.75 0.87 0.82'),
    text(52, 614, 'RECEIVED FROM', 6.8, true, '0.06 0.49 0.36'), text(52, 595, receipt.customerName, 13.2, true, '0.07 0.18 0.14'),
    text(278, 614, 'CUSTOMER', 6.8, true, '0.48 0.54 0.61'), text(278, 596, `${receipt.customerNumber || 'Customer profile'}${receipt.customerPhone ? ` - ${receipt.customerPhone}` : ''}`, 8.1, true),
    text(444, 614, 'INVOICE', 6.8, true, '0.48 0.54 0.61'), text(444, 596, receipt.invoiceId, 8.8, true),

    rect(38, 521, 519, 46, '0.07 0.15 0.24'),
    text(54, 550, 'AMOUNT RECEIVED', 7.5, true, '0.80 0.90 0.86'), text(54, 531, moneyPlain(receipt.amount, receipt.currency), 19.5, true, '1 1 1'),
    text(383, 537, `Payment confirmed for ${receipt.invoiceId}`, 7.8, false, '0.80 0.90 0.86'),
    receipt.description ? `${text(42, 500, 'DESCRIPTION', 6.6, true, '0.48 0.54 0.61')}${text(42, 487, ascii(receipt.description).slice(0, 112), 7.5)}` : '',

    text(42, 465, 'PAYMENT DETAILS', 9.2, true, '0.07 0.13 0.22'),
    detailRow('Transaction', receipt.transactionId, 42, 442), detailRow('Payment method', receipt.paymentMethod, 316, 442, 220),
    detailRow('Payment reference', receipt.paymentReference || 'System generated', 42, 413), detailRow('Issued date & time', receipt.issuedAt, 316, 413, 220),
    detailRow('Issuing branch', branch.name, 42, 384), detailRow('Invoice total', receipt.invoiceTotal == null ? '-' : moneyPlain(receipt.invoiceTotal, receipt.currency), 316, 384, 220),
    detailRow('Total paid to date', receipt.paidToDate == null ? moneyPlain(receipt.amount, receipt.currency) : moneyPlain(receipt.paidToDate, receipt.currency), 42, 355),
    detailRow('Remaining balance', receipt.currentBalance == null && receipt.balanceAfterPayment == null ? '-' : moneyPlain(receipt.balanceAfterPayment ?? receipt.currentBalance ?? 0, receipt.currency), 316, 355, 220),
    text(42, 329, 'PAYMENT RECEIVED THROUGH', 6.5, true, '0.48 0.54 0.61'),
    text(201, 329, `${companyPaymentRoute} - ${recordedPaymentAccount}`, 7.2, true),

    text(42, 306, 'Bank Detail For Pounds Payment', 9.3, true, '0 0 0'),
    text(42, 291, 'Bank Name', 7.3, false, '0 0 0'), text(142, 291, 'Clydesdale / Virgin Money', 7.5, true, '0 0 0'),
    text(42, 278, 'Account Name', 7.3, false, '0 0 0'), text(142, 278, 'Bigsam Global Logistics', 7.5, true, '0 0 0'),
    text(42, 265, 'Account No.', 7.3, false, '0 0 0'), text(142, 265, '00368682', 7.5, true, '0 0 0'),
    text(298, 265, 'Sort / Branch Code', 7.3, false, '0 0 0'), text(404, 265, '82-61-37', 7.5, true, '0 0 0'),

    text(42, 242, 'Bank Detail For Naira Payment', 9.3, true, '0 0 0'),
    text(42, 229, 'NOTE: Confirm the current BiGSAM daily exchange rate before making a Naira payment.', 6.7, true, '0.90 0.05 0.05'),
    text(42, 214, 'Bank Name', 7.3), text(142, 214, 'Wema / ALAT Bank', 7.5, true),
    text(42, 201, 'Account Name', 7.3), text(142, 201, 'BIGSAM GLOBAL LOGISTICS LIMITED', 7.5, true),
    text(42, 188, 'Account No.', 7.3), text(142, 188, '0125425306', 7.5, true),

    text(42, 165, 'Bank Detail For Dollar Payment', 9.3, true, '0 0 0'),
    text(42, 152, 'NOTE: Confirm the current BiGSAM daily exchange rate before making a Dollar payment.', 6.7, true, '0.90 0.05 0.05'),
    text(42, 137, 'Bank Name', 7.3), text(142, 137, 'Wema Bank', 7.5, true),
    text(42, 124, 'Account Name', 7.3), text(142, 124, 'BIGSAM GLOBAL LOGISTICS LIMITED', 7.5, true),
    text(42, 111, 'Account No.', 7.3), text(142, 111, '0621526107', 7.5, true),
    text(298, 111, 'Sort / Branch Code', 7.3), text(404, 111, '035152143', 7.5, true),
    text(298, 98, 'Swift Code', 7.3), text(404, 98, 'WEMANGLA', 7.5, true),

    text(42, 77, 'Disclaimer Notice', 7.5, true, '0 0 0'),
    ...wrapPlain(companyDocumentInfo.customerDocumentNotice, 118).slice(0, 3).map((noticeLine, index) => text(42, 66 - index * 10, noticeLine, 6.3, false, '0.20 0.22 0.21')),
    receipt.status === 'Voided' ? text(430, 77, `VOIDED: ${receipt.voidReason || 'Receipt reversed'}`, 7.2, true, '0.67 0.17 0.17') : '',
    line(38, 35, 557, 35),
    text(42, 22, `Document reference: ${receipt.receiptNumber} / ${receipt.transactionId}`, 6.4, false, '0.45 0.49 0.47'),
    text(340, 22, `${companyDocumentInfo.legalName} - ${branch.name}`, 6.4, false, '0.45 0.49 0.47'),
  ].join('')
  const contentBytes = encoder.encode(content)
  const objects: Array<string | Uint8Array> = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> /XObject << /Im1 6 0 R >> /ExtGState << /GS1 7 0 R >> >> /Contents 8 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>',
    encoder.encode(`<< /Type /XObject /Subtype /Image /Width ${logoWidth} /Height ${logoHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${logo.length} >>\nstream\n`),
    '<< /Type /ExtGState /CA 0.055 /ca 0.055 >>',
    encoder.encode(`<< /Length ${contentBytes.length} >>\nstream\n${content}\nendstream`),
    `<< /Title (${pdfText(title)}) /Author (${pdfText(companyDocumentInfo.name)}) /Creator (BiGSAM Control Centre) /Producer (BiGSAM Control Centre) >>`,
  ]
  objects[5] = new Uint8Array([...objects[5] as Uint8Array, ...logo, ...encoder.encode('\nendstream')])
  return makePdf(objects)
}

export async function downloadReceiptPdf(receipt: Receipt, label = 'Payment receipt') {
  const blob = await createReceiptPdf(receipt, label)
  downloadBlob(blob, `${receipt.receiptNumber}-${receipt.customerName}-BiGSAM-receipt.pdf`)
}
