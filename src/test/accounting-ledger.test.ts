import { describe, expect, it } from 'vitest'
import { accountingDateKey, buildAccountingModel } from '../lib/accounting'
import type { FinancialTransaction, Invoice } from '../types'

const invoice: Invoice = {
  id:'BGL100INV', customerId:'customer-1', customer:'Test Customer', invoiceType:'Sales invoice',
  issued:'16 Aug 2026 · 10:00', due:'23 Aug 2026', amount:100, balance:60, currency:'GBP',
  status:'Partially paid', paymentStatus:'Part paid', paymentMethod:'Bank transfer', branch:'Manchester',
  issuerBranch:'Manchester', updatedAt:'16 Aug 2026 · 10:30',
}

const transaction = (overrides: Partial<FinancialTransaction> = {}): FinancialTransaction => ({
  id:'BGL100TXN', direction:'Credit', category:'Sales', amount:40, currency:'GBP',
  paymentMethod:'Bank transfer', settlementAccount:'1010', reference:'PAY-100', invoiceId:'BGL100INV',
  counterparty:'Test Customer', branch:'Manchester', occurredAt:'16 Aug 2026 · 10:30', status:'Cleared',
  createdBy:'Test User', description:'Sales payment', ...overrides,
})

describe('historical accounting ledger', () => {
  it('normalises ISO and display dates for the journal filters', () => {
    expect(accountingDateKey('2026-08-16T10:30:00Z')).toBe('2026-08-16')
    expect(accountingDateKey('16 Aug 2026 · 10:30')).toBe('2026-08-16')
    expect(accountingDateKey('not a date')).toBe('')
  })

  it('reduces receivables when a customer payment is linked to an invoice', () => {
    const result = buildAccountingModel({
      invoices:[invoice], transactions:[transaction()], branch:'manchester', currency:'GBP',
      convert:(amount) => amount,
    })
    expect(result.accounts.find((account) => account.code === '1100')?.balance).toBe(60)
    expect(result.accounts.find((account) => account.code === '1010')?.balance).toBe(40)
    expect(result.revenue).toBe(100)
    expect(result.totalDebits).toBe(result.totalCredits)
  })

  it('keeps direct other income separate from shipping sales', () => {
    const result = buildAccountingModel({
      invoices:[], transactions:[transaction({ invoiceId:undefined, category:'Other income', amount:250 })],
      branch:'manchester', currency:'GBP', convert:(amount) => amount,
    })
    expect(result.accounts.find((account) => account.code === '4100')?.balance).toBe(250)
    expect(result.accounts.some((account) => account.code === '4000')).toBe(false)
  })

  it('never combines another hub into the selected hub totals', () => {
    const result = buildAccountingModel({
      invoices:[invoice],
      transactions:[transaction(), transaction({ id:'BGL200TXN', branch:'Lagos', amount:999 })],
      branch:'manchester', currency:'GBP', convert:(amount) => amount,
    })
    expect(result.cashBalance).toBe(40)
  })
})
