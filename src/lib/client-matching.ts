import type { ClientIdentityDraft, ClientMatch, Customer, Invoice } from '../types'

export const FIRST_INVOICE_NUMBER = 'BGL0000INV'

export function normaliseName(value: string) {
  return value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ')
}

export function normaliseNameIdentity(value: string) {
  return value.trim().toUpperCase().replace(/\s+/g, ' ').split(' ').filter(Boolean).sort().join(' ')
}

export function normalisePhone(value: string) {
  return value.replace(/\D/g, '')
}

export function normaliseEmail(value: string) {
  return value.trim().toLowerCase()
}

export function normaliseInvoiceNumber(value: string) {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, '')
}

export function formatPersonName(value: string) {
  return value
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/(^|[\s'-])\p{L}/gu, (letter) => letter.toUpperCase())
}

export function nextCustomerNumber(existing: string[]) {
  const highest = existing.reduce((max, value) => {
    const match = /^(\d+)$/.exec(value.trim())
    return match ? Math.max(max, Number(match[1])) : max
  }, 0)
  return String(highest + 1).padStart(6, '0')
}

function similarity(first: string, second: string) {
  if (first === second) return 1
  if (!first || !second) return 0
  let previous = Array.from({ length: second.length + 1 }, (_, index) => index)
  for (let firstIndex = 1; firstIndex <= first.length; firstIndex += 1) {
    const current = new Array<number>(second.length + 1)
    current[0] = firstIndex
    for (let secondIndex = 1; secondIndex <= second.length; secondIndex += 1) {
      current[secondIndex] = Math.min(
        current[secondIndex - 1] + 1,
        previous[secondIndex] + 1,
        previous[secondIndex - 1] + (first[firstIndex - 1] === second[secondIndex - 1] ? 0 : 1),
      )
    }
    previous = current
  }
  return 1 - previous[second.length] / Math.max(first.length, second.length)
}

export function findClientMatches(draft: ClientIdentityDraft, customers: Customer[], invoices: Invoice[]): ClientMatch[] {
  const nameIdentity = normaliseNameIdentity(draft.name)
  const phone = normalisePhone(draft.phone)
  const email = normaliseEmail(draft.email)
  const invoiceNumber = normaliseInvoiceNumber(draft.invoiceNumber ?? '')
  const clientNumber = draft.clientNumber?.trim().toUpperCase() ?? ''

  return customers.map((customer) => {
    const exactFields: ClientMatch['exactFields'] = []
    const possibleFields: ClientMatch['possibleFields'] = []
    const customerNameIdentity = normaliseNameIdentity(customer.name)
    const customerPhone = normalisePhone(customer.phone)
    const customerEmail = normaliseEmail(customer.email)
    if (nameIdentity && nameIdentity === customerNameIdentity) exactFields.push('name')
    else if (similarity(nameIdentity, customerNameIdentity) >= 0.82) possibleFields.push('name')
    if (phone && phone === customerPhone) exactFields.push('phone')
    else if (phone.length >= 7 && customerPhone.endsWith(phone.slice(-7))) possibleFields.push('phone')
    if (email && email === customerEmail) exactFields.push('email')
    else if (email && similarity(email, customerEmail) >= 0.9) possibleFields.push('email')
    if (clientNumber && clientNumber === customer.clientNumber?.toUpperCase()) exactFields.push('client number')
    if (invoiceNumber && invoices.some((invoice) => invoice.customerId === customer.id && normaliseInvoiceNumber(invoice.id) === invoiceNumber)) exactFields.push('invoice number')
    const score = exactFields.length * 100 + possibleFields.length * 20
    return { customer, exactFields, possibleFields, score }
  }).filter((match) => match.score > 0).sort((first, second) => second.score - first.score)
}

export function nextInvoiceNumber(existing: string[]) {
  const highest = existing.reduce((max, value) => {
    const normalised = normaliseInvoiceNumber(value)
    const match = /^BGL(\d+)INV$/.exec(normalised)
    if (!match) return max
    const sequence = Number(match[1])
    return Number.isFinite(sequence) ? Math.max(max, sequence) : max
  }, -1)
  return `BGL${String(highest + 1).padStart(4, '0')}INV`
}

export function isValidInvoiceNumber(value: string) {
  return /^BGL\d{4,}INV$/.test(normaliseInvoiceNumber(value))
}
