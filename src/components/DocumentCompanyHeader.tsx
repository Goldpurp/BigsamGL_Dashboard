import { BrandArtwork } from './BrandLogo'
import { companyDocumentInfo } from '../lib/company'

/** Canonical company header shared by every customer-facing document template. */
export function DocumentCompanyHeader() {
  return (
    <header className="invoice-document-head invoice-reference-company-head">
      <BrandArtwork className="invoice-document-logo" />
      <div className="receipt-reference-company">
        <strong>{companyDocumentInfo.legalName.toUpperCase()}</strong>
        <p><b>Manchester Address:</b> {companyDocumentInfo.manchesterAddress}</p>
        <p><b>Lagos Address:</b> {companyDocumentInfo.lagosAddress}</p>
        <p><b>Manchester Tel:</b> {companyDocumentInfo.manchesterPhone} <b>Lagos Tel:</b> {companyDocumentInfo.lagosPhone}</p>
        <p><b>Email:</b> {companyDocumentInfo.email} <b>Website:</b> {companyDocumentInfo.website}</p>
        <p><b>{companyDocumentInfo.companyNumber}</b> · <b>{companyDocumentInfo.vatNumber}</b></p>
      </div>
    </header>
  )
}
