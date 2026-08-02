import { Link, useLocation } from 'react-router-dom'

const salesSections = [
  ['Invoices','/sales/invoices'],
  ['Quotations','/sales/quotations'],
  ['Receipts','/sales/receipts'],
  ['Shipping prices','/sales/pricing'],
] as const

export function SalesTabs() {
  const location = useLocation()
  return <div className="tabs mb-3.5" aria-label="Sales sections">
    {salesSections.map(([label,path]) => <Link key={path} className={`tab ${location.pathname.startsWith(path)?'active':''}`} to={path}>{label}</Link>)}
  </div>
}
