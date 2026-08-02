import { CircleAlert } from 'lucide-react'
import { BrandArtwork } from './BrandLogo'
import { branchIdFromText } from '../lib/branch-scope'
import {
  branchDocumentInfo,
  companyDocumentInfo,
  companyPaymentAccount,
  companyPaymentAccounts,
} from '../lib/company'
import { money } from '../lib/format'
import type { Receipt } from '../types'
import { StatusPill } from './ui'

export function ReceiptPrint({ receipt, label = 'Client payment receipt' }: { receipt: Receipt; label?: string }) {
  const branchId = branchIdFromText(receipt.branch) ?? 'manchester'
  const branch = branchDocumentInfo[branchId]
  const receivingAccount = companyPaymentAccount(receipt.currency)
  const companyPaymentRoute = receipt.paymentMethod === 'Bank transfer'
    ? `${receivingAccount.bankName} · ${receivingAccount.accountName}`
    : receipt.paymentMethod === 'Card'
      ? 'Approved BiGSAM card settlement'
      : `${branch.name} branch cash till`
  const recordedPaymentAccount = receipt.paymentMethod === 'Bank transfer'
    ? receivingAccount.accountNumber
    : receipt.settlementAccount || (receipt.paymentMethod === 'Cash' ? 'Branch cash till' : 'Company card settlement')

  return (
    <div className="receipt-print-area">
      <div className="receipt-document-head">
        <BrandArtwork className="receipt-logo" />
        <div className="receipt-reference-company">
          <strong>{companyDocumentInfo.legalName.toUpperCase()}</strong>
          <p><b>Manchester Address:</b> {companyDocumentInfo.manchesterAddress}</p>
          <p><b>Lagos Address:</b> {companyDocumentInfo.lagosAddress}</p>
          <p><b>Manchester Tel:</b> {companyDocumentInfo.manchesterPhone} <b>Lagos Tel:</b> {companyDocumentInfo.lagosPhone}</p>
          <p><b>Email:</b> {companyDocumentInfo.email} <b>Website:</b> {companyDocumentInfo.website}</p>
          <p><b>{companyDocumentInfo.companyNumber}</b> · <b>{companyDocumentInfo.vatNumber}</b></p>
        </div>
      </div>

      <div className="receipt-reference-title">
        <div><span>{label}</span><strong>{receipt.receiptNumber}</strong></div>
        <StatusPill tone={receipt.status === 'Issued' ? 'green':'red'}>{receipt.status}</StatusPill>
      </div>

      <section className="receipt-summary-strip">
        <div>
          <span>Receipt no.</span>
          <strong>{receipt.receiptNumber}</strong>
        </div>
        <div>
          <span>Invoice no.</span>
          <strong>{receipt.invoiceId}</strong>
        </div>
        <div>
          <span>Date issued</span>
          <strong>{receipt.issuedAt}</strong>
        </div>
      </section>

      <section className="receipt-customer-card">
        <div>
          <span>Received from</span>
          <strong>{receipt.customerName}</strong>
          {receipt.customerPhone && <p>{receipt.customerPhone}</p>}
        </div>
        <div>
          <span>Customer number</span>
          <strong>{receipt.customerNumber || 'Customer profile'}</strong>
        </div>
        <div>
          <span>Applied to invoice</span>
          <strong>{receipt.invoiceId}</strong>
        </div>
      </section>

      <div className="receipt-amount">
        <span>Amount received</span>
        <strong>{money(receipt.amount,receipt.currency)}</strong>
        <small>Payment confirmed for {receipt.invoiceId}</small>
      </div>

      {receipt.description && <div className="record-note"><strong>Description</strong><p>{receipt.description}</p></div>}

      <h3 className="receipt-section-title">Payment details</h3>
      <div className="receipt-details">
        <div><span>Transaction</span><strong>{receipt.transactionId}</strong></div>
        <div><span>Payment method</span><strong>{receipt.paymentMethod}</strong></div>
        <div><span>Payment reference</span><strong>{receipt.paymentReference}</strong></div>
        <div><span>Issued date &amp; time</span><strong>{receipt.issuedAt}</strong></div>
        <div><span>Issuing branch</span><strong>{branch.name}</strong></div>
        <div><span>Paid into</span><strong>{companyPaymentRoute} · {recordedPaymentAccount}</strong></div>
        {(receipt.revisionNumber??1)>1&&<div><span>Receipt revision</span><strong>{receipt.revisionNumber}</strong></div>}
      </div>

      {(receipt.invoiceTotal!=null||receipt.paidToDate!=null||receipt.balanceAfterPayment!=null)&&<section className="receipt-account-summary" aria-label="Invoice payment summary">
        <div><span>Invoice total</span><strong>{receipt.invoiceTotal==null?'—':money(receipt.invoiceTotal,receipt.currency)}</strong></div>
        <div><span>Paid to date</span><strong>{money(receipt.paidToDate??receipt.amount,receipt.currency)}</strong></div>
        <div className={(receipt.balanceAfterPayment??receipt.currentBalance??0)>0?'outstanding':'settled'}><span>Balance</span><strong>{money(receipt.balanceAfterPayment??receipt.currentBalance??0,receipt.currency)}</strong></div>
      </section>}

      <section className="receipt-reference-footer">
        <div className="receipt-reference-bank-list">
          {companyPaymentAccounts.map((account) => (
            <article className={account.currency === receipt.currency ? 'active' : undefined} key={account.currency}>
              <strong>Bank Detail For {account.currency === 'GBP' ? 'Pounds' : account.currency === 'NGN' ? 'Naira' : 'Dollar'} Payment</strong>
              {account.paymentNote && <small>{account.paymentNote}</small>}
              <dl>
                <div><dt>Bank Name</dt><dd>{account.bankName}</dd></div>
                <div><dt>Account Name</dt><dd>{account.accountName}</dd></div>
                <div><dt>Account No.</dt><dd>{account.accountNumber}</dd></div>
                {account.sortCode && <div><dt>Sort / Branch Code</dt><dd>{account.sortCode}</dd></div>}
                {account.swiftCode && <div><dt>Swift Code</dt><dd>{account.swiftCode}</dd></div>}
              </dl>
            </article>
          ))}
        </div>
        <aside className="receipt-reference-disclaimer">
          <strong>Disclaimer Notice</strong>
          <p>{companyDocumentInfo.customerDocumentNotice}</p>
        </aside>
      </section>

      {receipt.revisionReason&&<div className="record-note"><strong>Correction history</strong><p>{receipt.revisionReason}{receipt.replacesReceiptId?` · replaces ${receipt.replacesReceiptId}`:''}</p></div>}

      {receipt.status === 'Voided' && (
        <div className="receipt-void">
          <CircleAlert size={16}/>
          <div><strong>This receipt was voided</strong><span>{receipt.voidReason}</span></div>
        </div>
      )}

      <footer>
        <span>System-generated receipt · verify with the receipt and invoice numbers</span>
        <span>{companyDocumentInfo.legalName} · {branch.name}</span>
      </footer>
    </div>
  )
}
