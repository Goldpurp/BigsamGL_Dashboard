import type { BranchId } from '../types'
import { branchIdFromText, branchName, type OperatingBranchId } from './branch-scope'

export const companyDocumentInfo = {
  name: 'BiGSAM Global Logistics',
  legalName: 'BiGSAM Global Logistics Limited',
  tagline: 'Sea · Air · Road freight worldwide',
  email: 'info@bigsamgloballogistics.com',
  website: 'www.bigsamgloballogistics.com',
  companyNumber: 'CRN 12804632',
  vatNumber: 'VAT Reg. No. 371057803',
  manchesterAddress: '1 Kay Street, Openshaw, Manchester M11 2DX, United Kingdom',
  lagosAddress: 'Km 19 Agege Motor Road, Ajayi Farm Bus Stop, Ikeja Along, Lagos, Nigeria',
  manchesterPhone: '0161 223 2750',
  lagosPhone: '+234 906 000 4771',
  customerDocumentNotice:
    'Goods left unclaimed in our custody for more than 90 days may be sold or auctioned to recover storage and handling charges. We take reasonable care of goods in our custody; liability remains subject to the applicable service terms and law.',
}

export interface CompanyPaymentAccount {
  accountName: string
  bankName: string
  accountNumber: string
  maskedAccountNumber: string
  currency: 'GBP' | 'NGN' | 'USD'
  sortCode?: string
  swiftCode?: string
  paymentNote?: string
}

export const companyPaymentAccounts: readonly CompanyPaymentAccount[] = [
  {
    currency: 'GBP',
    bankName: 'Clydesdale / Virgin Money',
    accountName: 'Bigsam Global Logistics',
    accountNumber: '00368682',
    maskedAccountNumber: '**** 8682',
    sortCode: '82-61-37',
  },
  {
    currency: 'NGN',
    bankName: 'Wema / ALAT Bank',
    accountName: 'BIGSAM GLOBAL LOGISTICS LIMITED',
    accountNumber: '0125425306',
    maskedAccountNumber: '******5306',
    paymentNote: 'Confirm the current BiGSAM exchange rate before making a Naira payment.',
  },
  {
    currency: 'USD',
    bankName: 'Wema Bank',
    accountName: 'BIGSAM GLOBAL LOGISTICS LIMITED',
    accountNumber: '0621526107',
    maskedAccountNumber: '******6107',
    sortCode: '035152143',
    swiftCode: 'WEMANGLA',
    paymentNote: 'Confirm the current BiGSAM exchange rate before making a Dollar payment.',
  },
] as const

export function companyPaymentAccount(currency: string) {
  return companyPaymentAccounts.find((account) => account.currency === currency)
    ?? companyPaymentAccounts[0]
}

export const branchDocumentInfo: Record<OperatingBranchId, { name: string; address: string; phone: string; timezone: string; paymentAccount: CompanyPaymentAccount }> = {
  manchester: {
    name: 'Manchester',
    address: '1 Kay Street, Openshaw, Manchester M11 2DX, United Kingdom',
    phone: '0161 223 2750',
    timezone: 'BST',
    paymentAccount: companyPaymentAccounts[0],
  },
  lagos: {
    name: 'Lagos',
    address: 'Km 19 Agege Motor Road, Ajayi Farm Bus Stop, Ikeja Along, Lagos, Nigeria',
    phone: '+234 906 000 4771',
    timezone: 'WAT',
    paymentAccount: companyPaymentAccounts[1],
  },
  guangzhou: {
    name: 'Guangzhou',
    address: 'Guangzhou service office, Guangdong, China',
    phone: 'Available from the Guangzhou team',
    timezone: 'CST',
    paymentAccount: companyPaymentAccounts[2],
  },
}

export function documentBranchFromValue(value?: string | null): OperatingBranchId | 'all' {
  return branchIdFromText(value) ?? 'all'
}

export function documentBranchLabel(branch: BranchId | OperatingBranchId | 'all') {
  return branch === 'all' ? 'All branches' : branchName(branch)
}

export function documentIssuerFromRows(
  rows: Array<Record<string, unknown>>,
  requiredScope: OperatingBranchId,
) {
  const branches = new Set(
    rows
      .map((row) => row.Branch ?? row.branch ?? row.IssuerBranch ?? row['Issuer Branch'] ?? row.Hub ?? row.hub)
      .map((value) => documentBranchFromValue(typeof value === 'string' ? value : String(value ?? '')))
      .filter((value): value is OperatingBranchId => value !== 'all'),
  )
  if (branches.size > 1) {
    throw new Error('This download contains records from more than one hub. Select one hub and try again.')
  }
  const rowScope = Array.from(branches)[0]
  if (rowScope && rowScope !== requiredScope) {
    throw new Error('The records do not belong to the selected hub. Refresh the page before downloading.')
  }
  return { scope: requiredScope, branch: branchDocumentInfo[requiredScope] }
}
