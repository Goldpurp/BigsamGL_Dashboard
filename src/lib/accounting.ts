import type { BranchId, Currency, FinancialTransaction, Invoice } from '../types'

export type AccountingAccountType = 'Asset' | 'Liability' | 'Equity' | 'Revenue' | 'Expense'

export interface AccountingLine {
  accountCode: string
  accountName: string
  accountType: AccountingAccountType
  debit: number
  credit: number
}

export interface AccountingJournal {
  id: string
  date: string
  reference: string
  description: string
  branch: string
  source: 'Invoice' | 'Payment' | 'Purchase' | 'Expense' | 'Reversal' | 'Adjustment'
  status: 'Posted'
  lines: AccountingLine[]
}

export interface AccountingAccount {
  code: string
  name: string
  type: AccountingAccountType
  debit: number
  credit: number
  debitBalance: number
  creditBalance: number
  balance: number
  entries: number
}

export function accountingDateKey(value: string) {
  const iso = value.match(/^(\d{4}-\d{2}-\d{2})/)
  if (iso) return iso[1]
  const display = value.match(/^(\d{1,2})\s+([A-Za-z]{3})\s+(\d{4})/)
  if (!display) return ''
  const month = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'].indexOf(display[2]) + 1
  return month > 0 ? `${display[3]}-${String(month).padStart(2,'0')}-${display[1].padStart(2,'0')}` : ''
}

interface AccountingModelInput {
  invoices: Invoice[]
  transactions: FinancialTransaction[]
  branch: BranchId
  currency: Currency
  convert: (amount: number, from: Currency, to: Currency) => number
}

const accountNames: Record<string, { name:string; type:AccountingAccountType }> = {
  '1000':{ name:'Cash', type:'Asset' },
  '1010':{ name:'Bank', type:'Asset' },
  '1020':{ name:'Card payments waiting to clear', type:'Asset' },
  '1100':{ name:'Customers still owe', type:'Asset' },
  '2000':{ name:'Loans owed by the company', type:'Liability' },
  '2100':{ name:'Customer credit left', type:'Liability' },
  '3000':{ name:'Owner funds introduced', type:'Equity' },
  '4000':{ name:'Shipping sales income', type:'Revenue' },
  '4100':{ name:'Other company income', type:'Revenue' },
  '5000':{ name:'Shipping and purchase costs', type:'Expense' },
  '5200':{ name:'Day-to-day company costs', type:'Expense' },
}

function branchMatches(value: string, branch: BranchId) {
  if (branch === 'all') return true
  const normalised = value.toLowerCase()
  return normalised.startsWith(branch === 'guangzhou' ? 'guangzhou' : branch)
}

function cashAccount(transaction: FinancialTransaction) {
  if (transaction.paymentMethod === 'Cash') return '1000'
  if (transaction.paymentMethod === 'Card') return '1020'
  return '1010'
}

function line(code: string, debit = 0, credit = 0): AccountingLine {
  const account = accountNames[code]
  return { accountCode:code, accountName:account.name, accountType:account.type, debit, credit }
}

function converted(amount: number, from: Currency, currency: Currency, convert: AccountingModelInput['convert']) {
  return Math.round(convert(amount, from, currency) * 100) / 100
}

export function buildAccountingModel({ invoices, transactions, branch, currency, convert }: AccountingModelInput) {
  const journals: AccountingJournal[] = []

  invoices.filter((invoice) => invoice.status !== 'Draft' && invoice.status !== 'Void' && branchMatches(invoice.issuerBranch, branch)).forEach((invoice) => {
    const amount = converted(invoice.amount, invoice.currency, currency, convert)
    if (invoice.invoiceType === 'Credit note') {
      journals.push({
        id:`JNL-${invoice.id}`,
        date:invoice.issued,
        reference:invoice.id,
        description:`Credit note for ${invoice.customer}`,
        branch:invoice.issuerBranch,
        source:'Invoice',
        status:'Posted',
        lines:[line('4000', amount, 0), line('2100', 0, amount)],
      })
      return
    }
    const creditApplied = converted(invoice.creditApplied ?? 0, invoice.currency, currency, convert)
    journals.push({
      id:`JNL-${invoice.id}`,
      date:invoice.issued,
      reference:invoice.id,
      description:`Customer shipment invoice for ${invoice.customer}`,
      branch:invoice.issuerBranch,
      source:'Invoice',
      status:'Posted',
      lines:[
        line('1100', amount, 0),
        line('4000', 0, amount),
        ...(creditApplied > 0 ? [line('2100', creditApplied, 0), line('1100', 0, creditApplied)] : []),
      ],
    })
  })

  const scopedTransactions = transactions.filter((transaction) => transaction.status !== 'Pending' && branchMatches(transaction.branch, branch))
  scopedTransactions.forEach((transaction) => {
    const amount = converted(transaction.amount, transaction.currency, currency, convert)
    const bankCode = cashAccount(transaction)
    let source: AccountingJournal['source'] = 'Adjustment'
    let lines: AccountingLine[]
    if (transaction.category === 'Reversal' && transaction.reversalOf) {
      source = 'Reversal'
      const original = scopedTransactions.find((item) => item.id === transaction.reversalOf)
      const originalBankCode = original ? cashAccount(original) : bankCode
      const originalCounterAccount = original?.invoiceId
        ? '1100'
        : original?.category === 'Purchase' ? '5000'
          : original?.category === 'Expense' ? '5200'
            : original?.category === 'Capital introduced' ? '3000'
              : original?.category === 'Loan received' ? '2000'
                : original?.category === 'Other income' ? '4100' : '4000'
      lines = original?.direction === 'Debit'
        ? [line(originalBankCode, amount, 0), line(originalCounterAccount, 0, amount)]
        : [line(originalCounterAccount, amount, 0), line(originalBankCode, 0, amount)]
    } else if (transaction.direction === 'Credit') {
      source = 'Payment'
      const creditAccount = transaction.invoiceId
        ? '1100'
        : transaction.category === 'Capital introduced' ? '3000'
          : transaction.category === 'Loan received' ? '2000'
            : transaction.category === 'Other income' || transaction.category === 'Adjustment' ? '4100' : '4000'
      lines = [line(bankCode, amount, 0), line(creditAccount, 0, amount)]
    } else {
      source = transaction.category === 'Expense' ? 'Expense' : transaction.category === 'Purchase' ? 'Purchase' : 'Adjustment'
      lines = [line(transaction.category === 'Purchase' ? '5000' : '5200', amount, 0), line(bankCode, 0, amount)]
    }
    journals.push({
      id:`JNL-${transaction.id}`,
      date:transaction.occurredAt,
      reference:transaction.id,
      description:transaction.description,
      branch:transaction.branch,
      source,
      status:'Posted',
      lines,
    })
  })

  const accountMap = new Map<string, AccountingAccount>()
  journals.forEach((journal) => journal.lines.forEach((entry) => {
    const current = accountMap.get(entry.accountCode) ?? {
      code:entry.accountCode,
      name:entry.accountName,
      type:entry.accountType,
      debit:0,
      credit:0,
      debitBalance:0,
      creditBalance:0,
      balance:0,
      entries:0,
    }
    current.debit += entry.debit
    current.credit += entry.credit
    current.entries += 1
    accountMap.set(entry.accountCode, current)
  }))

  const accounts = [...accountMap.values()].sort((a, b) => a.code.localeCompare(b.code)).map((account) => {
    const net = Math.round((account.debit - account.credit) * 100) / 100
    const debitBalance = Math.max(0, net)
    const creditBalance = Math.max(0, -net)
    const normalBalance = account.type === 'Asset' || account.type === 'Expense' ? net : -net
    return {
      ...account,
      debit:Math.round(account.debit * 100) / 100,
      credit:Math.round(account.credit * 100) / 100,
      debitBalance,
      creditBalance,
      balance:Math.round(normalBalance * 100) / 100,
    }
  })

  const totalDebits = Math.round(journals.reduce((sum, journal) => sum + journal.lines.reduce((lineSum, entry) => lineSum + entry.debit, 0), 0) * 100) / 100
  const totalCredits = Math.round(journals.reduce((sum, journal) => sum + journal.lines.reduce((lineSum, entry) => lineSum + entry.credit, 0), 0) * 100) / 100
  const value = (codes: string[]) => accounts.filter((account) => codes.includes(account.code)).reduce((sum, account) => sum + account.balance, 0)

  return {
    accounts,
    journals,
    totalDebits,
    totalCredits,
    balanced:Math.abs(totalDebits - totalCredits) < 0.01,
    cashBalance:value(['1000', '1010', '1020']),
    receivables:value(['1100']),
    customerCreditAvailable:value(['2100']),
    revenue:value(['4000', '4100']),
    expenses:value(['5000', '5200']),
  }
}
