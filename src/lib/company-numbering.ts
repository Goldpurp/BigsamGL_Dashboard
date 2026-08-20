import { branchIdFromText } from './branch-scope'
import { branchDocumentInfo } from './company'
import { randomDocumentNumber } from './public-reference'

export type CompanyNumberSuffix = 'INV' | 'QTE' | 'RCT' | 'TXN'

export function nextCompanyNumber(_existing: string[], suffix: CompanyNumberSuffix, _minimumWidth = 6) {
  return randomDocumentNumber(suffix)
}

export function settlementAccountFor(method: 'Cash' | 'Card' | 'Bank transfer', branch: string) {
  if (method === 'Cash') return `Cash till · ${branch}`
  if (method === 'Card') return 'BiGSAM card settlement account'
  const branchId = branchIdFromText(branch) ?? 'manchester'
  const account = branchDocumentInfo[branchId].paymentAccount
  return `${account.accountName} · ${account.bankName} · ${account.maskedAccountNumber}`
}
