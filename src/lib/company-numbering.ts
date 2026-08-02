import { branchIdFromText } from './branch-scope'
import { branchDocumentInfo } from './company'

export type CompanyNumberSuffix = 'INV' | 'QTE' | 'RCT' | 'TXN'

export function nextCompanyNumber(existing: string[], suffix: CompanyNumberSuffix, minimumWidth = 6) {
  const expression = new RegExp(`^BGL(\\d+)${suffix}$`, 'i')
  const highest = existing.reduce((maximum, value) => {
    const match = expression.exec(value.trim())
    if (!match) return maximum
    const sequence = Number(match[1])
    return Number.isSafeInteger(sequence) ? Math.max(maximum, sequence) : maximum
  }, 0)
  return `BGL${String(highest + 1).padStart(minimumWidth, '0')}${suffix}`
}

export function settlementAccountFor(method: 'Cash' | 'Card' | 'Bank transfer', branch: string) {
  if (method === 'Cash') return `Cash till · ${branch}`
  if (method === 'Card') return 'BiGSAM card settlement account'
  const branchId = branchIdFromText(branch) ?? 'manchester'
  const account = branchDocumentInfo[branchId].paymentAccount
  return `${account.accountName} · ${account.bankName} · ${account.maskedAccountNumber}`
}
