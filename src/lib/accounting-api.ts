import { apiClient } from './api-client'
import type { Currency } from '../types'

export type LedgerAccountType = 'Asset' | 'Liability' | 'Equity' | 'Revenue' | 'Expense'

export interface TrialBalanceAccount {
  code: string
  name: string
  type: LedgerAccountType
  currency: Currency
  debit: number
  credit: number
  balance: number
}

export interface TrialBalanceReport {
  asAt: string
  currency: Currency
  accounts: TrialBalanceAccount[]
  totalDebits: number
  totalCredits: number
}

export interface AccountingJournalLine {
  id: string
  description: string
  debit: number
  credit: number
  currency: Currency
  exchangeRate: number
  accountCode: string
  accountName: string
}

export interface AccountingJournalItem {
  entry: {
    id: string
    journalNumber: string
    entryDate: string
    description: string
    sourceType: string
    sourceId?: string | null
    status: 'Draft' | 'Posted' | 'Reversed'
    currency: Currency
  }
  lines: AccountingJournalLine[]
}

export interface VatReturnBox {
  code: string
  label: string
  amount: number
  isLocked: boolean
}

export interface VatReturnReport {
  from: string
  to: string
  currency: 'GBP'
  isEligible: boolean
  scope: string
  box1: VatReturnBox
  box4: VatReturnBox
  box5: VatReturnBox
  box6: VatReturnBox
  box7: VatReturnBox
  pendingHmrcTaxRefund: number
  totalCorporateExpenses: number
  totalRevenueEarned: number
  salesInvoiceCount: number
  purchaseCount: number
}

export function getVatReturn(from: string, to: string) {
  const parameters = new URLSearchParams({ from, to })
  return apiClient.request<VatReturnReport>(`/api/accounting/vat-return?${parameters.toString()}`)
}

export function getTrialBalance(to: string, currency: Currency, signal?: AbortSignal) {
  const parameters = new URLSearchParams({ to, currency })
  return apiClient.request<TrialBalanceReport>(
    `/api/accounting/trial-balance?${parameters.toString()}`,
    { signal },
  )
}

export function getAccountingJournals(
  options: { from?: string; to?: string; currency: Currency; signal?: AbortSignal },
) {
  const parameters = new URLSearchParams({ currency:options.currency })
  if (options.from) parameters.set('from', options.from)
  if (options.to) parameters.set('to', options.to)
  return apiClient.request<AccountingJournalItem[]>(
    `/api/accounting/journals?${parameters.toString()}`,
    { signal:options.signal },
  )
}
