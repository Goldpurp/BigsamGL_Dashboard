import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'

const routeMetadata: Array<{ pattern: RegExp; title: string; description: string }> = [
  { pattern: /^\/login/, title: 'Staff sign in', description: 'Secure sign in for authorised BiGSAM Global Logistics staff.' },
  { pattern: /^\/overview/, title: 'Company overview', description: 'Current BiGSAM sales, shipments, money, schedules and team activity.' },
  { pattern: /^\/sales\/invoices/, title: 'Sales invoices', description: 'Create, review and manage shipment invoices and outstanding balances.' },
  { pattern: /^\/sales\/quotations/, title: 'Sales quotations', description: 'Prepare client quotations and convert accepted offers into shipments.' },
  { pattern: /^\/sales\/receipts/, title: 'Payment receipts', description: 'Review every receipt and the invoice payment history it belongs to.' },
  { pattern: /^\/sales\/pricing/, title: 'Shipping prices', description: 'Manage published route, package and logistics service prices.' },
  { pattern: /^\/shipments/, title: 'Customer shipments', description: 'Create and manage shipments, invoice details, delivery and manifest placement.' },
  { pattern: /^\/operations\/tracking/, title: 'Manifest tracking', description: 'Check carrier references and publish verified movement updates to customers.' },
  { pattern: /^\/operations\/shipments/, title: 'Cargo movement updates', description: 'Publish the verified journey for every invoice linked to a manifest.' },
  { pattern: /^\/operations\/manifests/, title: 'Shipment manifests', description: 'Manage dated Air and Sea manifests for each BiGSAM country corridor.' },
  { pattern: /^\/operations\/item-issues/, title: 'Cargo item issues', description: 'Resolve item mismatches, damage and physical-location checks.' },
  { pattern: /^\/customers/, title: 'Customer history', description: 'Review customer patronage, shipments, referrals and loyalty activity.' },
  { pattern: /^\/contacts\/clients/, title: 'Client contacts', description: 'Manage client names, phone numbers, email addresses and hub records.' },
  { pattern: /^\/contacts\/suppliers/, title: 'Supplier contacts', description: 'Manage supplier and service-provider contact records.' },
  { pattern: /^\/contacts\/directors/, title: 'Company directors', description: 'Manage protected company leadership contact profiles.' },
  { pattern: /^\/contacts/, title: 'Company contacts', description: 'Manage separated client, supplier and director contact records.' },
  { pattern: /^\/purchases/, title: 'Company purchases', description: 'Record and review company purchases, services and payments.' },
  { pattern: /^\/schedule\/pickups/, title: 'Pickup schedule', description: 'Book, collect or cancel customer pickup appointments.' },
  { pattern: /^\/schedule\/meetings/, title: 'Boss meetings', description: 'Plan and manage company leadership meetings.' },
  { pattern: /^\/schedule\/maintenance/, title: 'Maintenance schedule', description: 'Plan equipment, vehicle and facility maintenance.' },
  { pattern: /^\/schedule/, title: 'Company schedule', description: 'Review pickups, boss meetings and maintenance appointments together.' },
  { pattern: /^\/finance/, title: 'Finance', description: 'Review invoices, money received, money spent and amounts still due.' },
  { pattern: /^\/accounting/, title: 'Accounting', description: 'Review account totals, money movement records, VAT and supplier balances.' },
  { pattern: /^\/workforce/, title: 'Workforce', description: 'Manage staff identity, roles, branches and dashboard access.' },
  { pattern: /^\/reports/, title: 'Company reports', description: 'Review and export operational, financial and people reports.' },
  { pattern: /^\/communications/, title: 'Email broadcasts', description: 'Send official client and manifest communications.' },
  { pattern: /^\/integrations/, title: 'Connections', description: 'Review configured external services and provider status.' },
  { pattern: /^\/website-promotions/, title: 'Website promotions', description: 'Manage promotions published on the BiGSAM customer website.' },
  { pattern: /^\/audit/, title: 'Activity log', description: 'Review the staff, time and location recorded for protected actions.' },
  { pattern: /^\/settings/, title: 'Company settings', description: 'Manage company, branch and published operating details.' },
  { pattern: /^\/admin\/data/, title: 'Data management', description: 'Import, export and verify company records.' },
  { pattern: /^\/admin/, title: 'Staff access', description: 'Create, suspend, reactivate and archive staff access.' },
  { pattern: /^\/profile/, title: 'Profile and security', description: 'Review your profile, password and active session.' },
  { pattern: /^\/notifications/, title: 'Notifications', description: 'Review shipment, sales, approval and security updates.' },
  { pattern: /^\/access-denied/, title: 'Access denied', description: 'Your account does not have permission for this workspace.' },
]

function upsertMeta(name: string, content: string) {
  let element = document.head.querySelector<HTMLMetaElement>(`meta[name="${name}"]`)
  if (!element) {
    element = document.createElement('meta')
    element.name = name
    document.head.appendChild(element)
  }
  element.content = content
}

export function PageMetadata() {
  const { pathname } = useLocation()

  useEffect(() => {
    const metadata = routeMetadata.find((entry) => entry.pattern.test(pathname)) ?? {
      title: 'Page not found',
      description: 'The requested BiGSAM Control Centre page does not exist.',
    }
    document.title = `${metadata.title} | BiGSAM Control Centre`
    upsertMeta('description', metadata.description)
    upsertMeta('robots', 'noindex,nofollow,noarchive,nosnippet,noimageindex')
    upsertMeta('googlebot', 'noindex,nofollow,noarchive,nosnippet,noimageindex')
  }, [pathname])

  return null
}
