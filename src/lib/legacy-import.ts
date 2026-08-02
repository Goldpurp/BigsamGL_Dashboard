import type { Currency, Customer, Invoice, InvoicePaymentStatus, InvoiceType, LegacyImportRecord } from '../types'
import { normaliseEmail, normaliseNameIdentity, normalisePhone } from './client-matching'

type Cell = string | number | boolean | Date | null

const aliases: Record<string,string[]> = {
  clientId:['client id','client number','customer id','customer number','account number'],
  clientName:['client name','customer name','name','contact name','company'],
  phone:['phone','phone number','telephone','mobile','contact number'],
  email:['email','email address','customer email'],
  invoiceNumber:['invoice','invoice number','invoice no','invoice #','reference'],
  invoiceType:['invoice type','document type','sales or credit','sale/credit'],
  issuerBranch:['issuer','issuing branch','branch','office','origin','sending from'],
  currency:['currency','currency code'],
  paymentStatus:['payment status','paid status','invoice status','status'],
  amount:['amount','invoice amount','total','total amount','gross amount'],
  balance:['balance','balance due','amount due','outstanding'],
  issued:['issued','issue date','invoice date','date'],
  due:['due','due date','payment due'],
}

const compact = (value: unknown) => String(value ?? '').trim().toLowerCase().replace(/[_-]+/g,' ').replace(/\s+/g,' ')

function columnIndex(headers: Cell[], field: keyof typeof aliases) {
  return headers.findIndex((header) => aliases[field].includes(compact(header)))
}

function cell(row: Cell[], headers: Cell[], field: keyof typeof aliases) {
  const index = columnIndex(headers,field)
  return index >= 0 ? row[index]:null
}

function text(value: Cell) { return String(value ?? '').trim() }
function number(value: Cell) {
  if (value === null || value === '' || value === undefined) return undefined
  if (typeof value === 'number') return Number.isFinite(value) ? value:undefined
  const parsed = Number(String(value ?? '').replace(/[^0-9.-]/g,''))
  return Number.isFinite(parsed) ? parsed:undefined
}
function date(value: Cell) {
  if (value instanceof Date) return new Intl.DateTimeFormat('en-GB',{day:'2-digit',month:'short',year:'numeric'}).format(value)
  return text(value)
}
function branch(value: Cell) {
  const lowered = compact(value)
  if (lowered.includes('manchester') || lowered.includes('uk') || lowered.includes('united kingdom')) return 'Manchester'
  if (lowered.includes('guangzhou') || lowered.includes('guangzhou') || lowered.includes('china')) return 'Guangzhou'
  if (lowered.includes('lagos') || lowered.includes('nigeria')) return 'Lagos'
  return text(value)
}
function branchCurrency(value: string): Currency | undefined {
  if (value.startsWith('Manchester')) return 'GBP'
  if (value.startsWith('Guangzhou')) return 'USD'
  if (value.startsWith('Lagos')) return 'NGN'
  return undefined
}
function currency(value: Cell, issuerBranch: string): Currency | undefined {
  const code = text(value).toUpperCase().replace('₦','NGN').replace('£','GBP').replace('¥','CNY')
  return (['GBP','NGN','CNY','USD','EUR'] as Currency[]).includes(code as Currency) ? code as Currency:branchCurrency(issuerBranch)
}
function invoiceType(value: Cell): InvoiceType {
  return compact(value).includes('credit') ? 'Credit note':'Sales invoice'
}
function paymentStatus(value: Cell, type: InvoiceType): InvoicePaymentStatus {
  const lowered = compact(value)
  if (lowered.includes('part')) return 'Part paid'
  if (lowered.includes('overdue') || lowered.includes('late')) return 'Overdue'
  if (type === 'Credit note' && (lowered.includes('used') || lowered.includes('refund') && lowered.includes('paid'))) return 'Credit used'
  if (type === 'Credit note' && lowered.includes('part')) return 'Credit part used'
  if (type === 'Credit note') return 'Credit available'
  if (lowered === 'paid' || lowered.includes('fully paid')) return 'Paid'
  return 'Unpaid'
}

function rowsFromDelimited(textValue: string) {
  const firstLine = textValue.split(/\r?\n/,1)[0]
  const delimiter = (firstLine.match(/\t/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? '\t':','
  const rows: string[][] = []
  let row: string[] = []
  let value = ''
  let quoted = false
  for (let index=0;index<textValue.length;index += 1) {
    const character = textValue[index]
    if (character === '"' && quoted && textValue[index+1] === '"') { value += '"'; index += 1; continue }
    if (character === '"') { quoted = !quoted; continue }
    if (character === delimiter && !quoted) { row.push(value); value=''; continue }
    if ((character === '\n' || character === '\r') && !quoted) {
      if (character === '\r' && textValue[index+1] === '\n') index += 1
      row.push(value); if (row.some((item) => item.trim())) rows.push(row); row=[]; value=''; continue
    }
    value += character
  }
  row.push(value); if (row.some((item) => item.trim())) rows.push(row)
  return rows
}

function mapSheet(data: Cell[][], sourceFile: string, sheet: string): LegacyImportRecord[] {
  const headerIndex = data.findIndex((row) => row.some((value) => aliases.invoiceNumber.includes(compact(value)) || aliases.clientName.includes(compact(value))))
  if (headerIndex < 0) return []
  const headers = data[headerIndex]
  return data.slice(headerIndex+1).flatMap((row,index) => {
    const clientName = text(cell(row,headers,'clientName'))
    const invoiceNumber = text(cell(row,headers,'invoiceNumber')).toUpperCase()
    if (!clientName && !invoiceNumber) return []
    const kind = invoiceNumber || compact(sheet).includes('invoice') ? 'Invoice':'Client'
    const selectedBranch = branch(cell(row,headers,'issuerBranch'))
    const selectedType = invoiceType(cell(row,headers,'invoiceType'))
    const selectedCurrency = currency(cell(row,headers,'currency'),selectedBranch)
    const record: LegacyImportRecord = { id:`LEG-${sheet}-${headerIndex+index+2}`,sourceFile,sheet,rowNumber:headerIndex+index+2,kind,state:'Ready',issues:[],clientId:text(cell(row,headers,'clientId')) || undefined,clientName,phone:text(cell(row,headers,'phone')) || undefined,email:text(cell(row,headers,'email')) || undefined,invoiceNumber:invoiceNumber || undefined,invoiceType:selectedType,issuerBranch:selectedBranch || undefined,currency:selectedCurrency,paymentStatus:paymentStatus(cell(row,headers,'paymentStatus'),selectedType),amount:number(cell(row,headers,'amount')),balance:number(cell(row,headers,'balance')),issued:date(cell(row,headers,'issued')) || undefined,due:date(cell(row,headers,'due')) || undefined }
    if (!clientName) record.issues.push('Client name is missing')
    if (kind === 'Client' && !record.phone) record.issues.push('Phone number is missing')
    if (kind === 'Client' && !record.email) record.issues.push('Email is missing')
    if (kind === 'Invoice' && !record.invoiceNumber) record.issues.push('Invoice number is missing')
    if (kind === 'Invoice' && (!record.amount || record.amount <= 0)) record.issues.push('Amount must be greater than zero')
    if (kind === 'Invoice' && !record.currency) record.issues.push('Issuer branch or currency is missing')
    if (record.balance !== undefined && record.amount !== undefined && record.balance > record.amount) record.issues.push('Balance is greater than the invoice amount')
    if (kind === 'Invoice' && ['Paid','Credit used'].includes(record.paymentStatus ?? '') && (record.balance ?? 0) !== 0) record.issues.push('Paid invoices and fully used credit notes must have zero balance')
    if (kind === 'Invoice' && record.paymentStatus === 'Part paid' && ((record.balance ?? 0) <= 0 || (record.balance ?? 0) >= (record.amount ?? 0))) record.issues.push('Part-paid balance must be between zero and the invoice amount')
    if (record.issues.length) record.state='Invalid'
    return [record]
  })
}

export async function parseLegacyFile(file: File): Promise<LegacyImportRecord[]> {
  const extension = file.name.split('.').pop()?.toLowerCase()
  if (extension === 'csv' || extension === 'tsv' || extension === 'txt') return mapSheet(rowsFromDelimited(await file.text()),file.name,'Imported data')
  if (extension !== 'xlsx') throw new Error('Use an Excel .xlsx file or save the old .xls file as .xlsx in Microsoft 365 first.')
  const { default:readXlsxFile } = await import('read-excel-file/browser')
  const sheets = await readXlsxFile(file)
  return sheets.flatMap((item) => mapSheet(item.data as Cell[][],file.name,item.sheet))
}

export function reviewLegacyRecords(records: LegacyImportRecord[], customers: Customer[], invoices: Invoice[]) {
  const namesInFile = new Set(records.filter((record) => record.kind === 'Client' && record.state === 'Ready').map((record) => normaliseNameIdentity(record.clientName)))
  const seenInvoices = new Set<string>()
  const seenClientNames = new Set<string>()
  const seenClientPhones = new Set<string>()
  const seenClientEmails = new Set<string>()
  return records.map((record) => {
    if (record.state === 'Invalid') return record
    const issues = [...record.issues]
    let state = record.state
    if (record.kind === 'Client') {
      const nameKey = normaliseNameIdentity(record.clientName)
      const phoneKey = normalisePhone(record.phone ?? '')
      const emailKey = normaliseEmail(record.email ?? '')
      const duplicate = customers.find((item) => normaliseNameIdentity(item.name) === normaliseNameIdentity(record.clientName) || normalisePhone(item.phone) === normalisePhone(record.phone ?? '') || normaliseEmail(item.email) === normaliseEmail(record.email ?? ''))
      const repeated = seenClientNames.has(nameKey) || seenClientPhones.has(phoneKey) || seenClientEmails.has(emailKey)
      if (duplicate || repeated) { state='Duplicate'; issues.push(duplicate ? `Matches ${duplicate.id}`:'Repeated name, phone or email inside this file') }
      seenClientNames.add(nameKey);seenClientPhones.add(phoneKey);seenClientEmails.add(emailKey)
    } else {
      const invoiceKey = record.invoiceNumber?.toLowerCase() ?? ''
      if (invoices.some((item) => item.id.toLowerCase() === invoiceKey) || seenInvoices.has(invoiceKey)) { state='Duplicate'; issues.push('Invoice number already exists') }
      seenInvoices.add(invoiceKey)
      const clientExists = customers.some((item) => (record.clientId && item.id === record.clientId) || normaliseNameIdentity(item.name) === normaliseNameIdentity(record.clientName) || (record.email && normaliseEmail(item.email) === normaliseEmail(record.email))) || namesInFile.has(normaliseNameIdentity(record.clientName))
      if (state === 'Ready' && !clientExists) { state='Needs review'; issues.push('No matching client row or existing client') }
      const expected = record.issuerBranch ? branchCurrency(record.issuerBranch):undefined
      if (state === 'Ready' && expected && record.currency !== expected) { state='Needs review'; issues.push(`Currency should be ${expected} for ${record.issuerBranch}`) }
    }
    return { ...record,state,issues }
  })
}

export function sampleLegacyRecords(): LegacyImportRecord[] {
  return [
    { id:'LEG-SAMPLE-C1',sourceFile:'BiGSAM-old-register.xlsx',sheet:'Clients',rowNumber:2,kind:'Client',state:'Ready',issues:[],clientId:'000007',clientName:'Kora Home Supplies',phone:'+234 803 772 2211',email:'accounts@korahome.ng',issuerBranch:'Lagos' },
    { id:'LEG-SAMPLE-I1',sourceFile:'BiGSAM-old-register.xlsx',sheet:'Invoices',rowNumber:2,kind:'Invoice',state:'Ready',issues:[],clientId:'000007',clientName:'Kora Home Supplies',invoiceNumber:'BGL0148INV',invoiceType:'Sales invoice',issuerBranch:'Lagos',currency:'NGN',paymentStatus:'Paid',amount:2840000,balance:0,issued:'19 May 2026',due:'02 Jun 2026' },
    { id:'LEG-SAMPLE-C2',sourceFile:'BiGSAM-old-register.xlsx',sheet:'Clients',rowNumber:3,kind:'Client',state:'Ready',issues:[],clientId:'000008',clientName:'North Lane Textiles',phone:'+44 161 555 0174',email:'finance@northlane.co.uk',issuerBranch:'Manchester' },
    { id:'LEG-SAMPLE-I2',sourceFile:'BiGSAM-old-register.xlsx',sheet:'Invoices',rowNumber:3,kind:'Invoice',state:'Ready',issues:[],clientId:'000008',clientName:'North Lane Textiles',invoiceNumber:'BGL0149INV',invoiceType:'Credit note',issuerBranch:'Manchester',currency:'GBP',paymentStatus:'Credit available',amount:480,balance:480,issued:'22 May 2026',due:'05 Jun 2026' },
  ]
}
