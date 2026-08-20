import { Fragment, lazy, Suspense, type ReactNode } from 'react'
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { AppShell } from './components/AppShell'
import { AppTooltip } from './components/AppTooltip'
import { PageMetadata } from './components/PageMetadata'
import { useAuth, type Permission } from './context/AuthContext'

const OverviewPage = lazy(() => import('./pages/OverviewPage'))
const SalesPage = lazy(() => import('./pages/SalesPage'))
const SalesInvoicesPage = lazy(() => import('./pages/SalesInvoicesPage'))
const SalesReceiptsPage = lazy(() => import('./pages/SalesReceiptsPage'))
const SalesPricingPage = lazy(() => import('./pages/SalesPricingPage'))
const CustomerShipmentsPage = lazy(() => import('./pages/ShipmentsPage'))
const OperationsTrackingPage = lazy(() => import('./pages/OperationsTrackingPage'))
const ShipmentTrackingPage = lazy(() => import('./pages/ShipmentTrackingPage'))
const ManifestPage = lazy(() => import('./pages/ManifestPage'))
const CargoIssuesPage = lazy(() => import('./pages/CargoIssuesPage'))
const CustomersPage = lazy(() => import('./pages/CustomersPage'))
const FinancePage = lazy(() => import('./pages/FinancePage'))
const FinancialLedgerPage = lazy(() => import('./pages/FinancialLedgerPage'))
const ServicePricingPage = lazy(() => import('./pages/ServicePricingPage'))
const AccountingPage = lazy(() => import('./pages/AccountingPage'))
const WorkforcePage = lazy(() => import('./pages/WorkforcePage'))
const IntegrationsPage = lazy(() => import('./pages/IntegrationsPage'))
const CommunicationsPage = lazy(() => import('./pages/CommunicationsPage'))
const WebsitePromotionsPage = lazy(() => import('./pages/WebsitePromotionsPage'))
const AuditPage = lazy(() => import('./pages/AuditPage'))
const SettingsPage = lazy(() => import('./pages/SettingsPage'))
const AccessDeniedPage = lazy(() => import('./pages/AccessDeniedPage'))
const LoginPage = lazy(() => import('./pages/LoginPage'))
const ProfilePage = lazy(() => import('./pages/ProfilePage'))
const NotificationsPage = lazy(() => import('./pages/NotificationsPage'))
const AdminPage = lazy(() => import('./pages/AdminPage'))
const DataManagementPage = lazy(() => import('./pages/DataManagementPage'))
const ReportsPage = lazy(() => import('./pages/ReportsPage'))
const PurchasesPage = lazy(() => import('./pages/PurchasesPage'))
const ContactsPage = lazy(() => import('./pages/ContactsPage'))
const SchedulePage = lazy(() => import('./pages/SchedulePage'))
const PickupBookingsPage = lazy(() => import('./pages/PickupBookingsPage'))
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'))

function PageSkeleton() {
  return <div aria-label="Loading page"><div className="skeleton" style={{ width:260, height:32, marginBottom:12 }}/><div className="skeleton" style={{ width:'min(520px,90%)', height:12, marginBottom:28 }}/><div className="metric-grid-primary">{[0,1,2,3].map((item) => <div key={item} className="skeleton" style={{ height:132, borderRadius:16 }}/>)}</div><div className="skeleton" style={{ width:'100%', height:350, marginTop:14, borderRadius:18 }}/></div>
}

function Load({ children }: { children: ReactNode }) { return <Suspense fallback={<PageSkeleton/>}>{children}</Suspense> }

function RequireAuth() {
  const { user, ready } = useAuth()
  const location = useLocation()
  if (!ready) return <PageSkeleton/>
  if (!user) return <Navigate to="/login" replace state={{ from:`${location.pathname}${location.search}` }}/>
  return <Outlet/>
}

function PermissionRoute({ permission, children }: { permission: Permission; children: ReactNode }) {
  const { hasPermission } = useAuth()
  return hasPermission(permission) ? <Load>{children}</Load> : <Navigate to="/access-denied" replace/>
}

function HomeRedirect() {
  const { user, defaultPath } = useAuth()
  return <Navigate to={user ? defaultPath : '/login'} replace/>
}

export default function App() {
  return <Fragment>
    <AppTooltip/>
    <PageMetadata/>
    <Routes>
    <Route path="/login" element={<Load><LoginPage/></Load>}/>
    <Route path="/attendance/*" element={<Navigate to="/login" replace/>}/>
    <Route path="/" element={<HomeRedirect/>}/>
    <Route element={<RequireAuth/>}>
      <Route element={<AppShell/>}>
        <Route path="overview" element={<PermissionRoute permission="overview:view"><OverviewPage/></PermissionRoute>}/>
        <Route path="my-work" element={<Navigate to="/overview" replace/>}/>
        <Route path="sales/invoices" element={<PermissionRoute permission="sales:view"><SalesInvoicesPage/></PermissionRoute>}/>
        <Route path="sales/quotations" element={<PermissionRoute permission="sales:view"><SalesPage/></PermissionRoute>}/>
        <Route path="sales/receipts" element={<PermissionRoute permission="sales:view"><SalesReceiptsPage/></PermissionRoute>}/>
        <Route path="sales/pricing" element={<PermissionRoute permission="sales:view"><SalesPricingPage/></PermissionRoute>}/>
        <Route path="sales/*" element={<Navigate to="/sales/invoices" replace/>}/>
        <Route path="shipments/:shipmentId" element={<PermissionRoute permission="bookings:view"><CustomerShipmentsPage/></PermissionRoute>}/>
        <Route path="shipments" element={<PermissionRoute permission="bookings:view"><CustomerShipmentsPage/></PermissionRoute>}/>
        <Route path="bookings/*" element={<Navigate to="/shipments" replace/>}/>
        <Route path="operations/shipments/:shipmentId" element={<PermissionRoute permission="operations:view"><ShipmentTrackingPage/></PermissionRoute>}/>
        <Route path="operations/tracking" element={<PermissionRoute permission="operations:view"><OperationsTrackingPage/></PermissionRoute>}/>
        <Route path="operations/pickups" element={<Navigate to="/schedule/pickups" replace/>}/>
        <Route path="operations/manifests/new" element={<PermissionRoute permission="operations:manage"><ManifestPage/></PermissionRoute>}/>
        <Route path="operations/manifests/:manifestId" element={<PermissionRoute permission="operations:view"><ManifestPage/></PermissionRoute>}/>
        <Route path="operations/manifests" element={<PermissionRoute permission="operations:view"><ManifestPage/></PermissionRoute>}/>
        <Route path="operations/item-issues/:issueId" element={<PermissionRoute permission="operations:view"><CargoIssuesPage/></PermissionRoute>}/>
        <Route path="operations/item-issues" element={<PermissionRoute permission="operations:view"><CargoIssuesPage/></PermissionRoute>}/>
        <Route path="operations/allocations" element={<Navigate to="/operations/manifests" replace/>}/>
        <Route path="operations/warehouse" element={<Navigate to="/operations/tracking" replace/>}/>
        <Route path="operations/*" element={<Navigate to="/operations/tracking" replace/>}/>
        <Route path="customers/:customerId/history" element={<PermissionRoute permission="customers:view"><CustomersPage/></PermissionRoute>}/>
        <Route path="customers/*" element={<PermissionRoute permission="customers:view"><CustomersPage/></PermissionRoute>}/>
        <Route path="contacts/directors/*" element={<PermissionRoute permission="governance:view"><ContactsPage/></PermissionRoute>}/>
        <Route path="contacts/shareholders/*" element={<Navigate to="/contacts/clients" replace/>}/>
        <Route path="contacts/partners/*" element={<Navigate to="/contacts/clients" replace/>}/>
        <Route path="contacts/:section/:contactId" element={<PermissionRoute permission="contacts:view"><ContactsPage/></PermissionRoute>}/>
        <Route path="contacts/*" element={<PermissionRoute permission="contacts:view"><ContactsPage/></PermissionRoute>}/>
        <Route path="purchases/orders/:purchaseId" element={<PermissionRoute permission="purchases:view"><PurchasesPage/></PermissionRoute>}/>
        <Route path="purchases/*" element={<PermissionRoute permission="purchases:view"><PurchasesPage/></PermissionRoute>}/>
        <Route path="schedule/pickups" element={<PermissionRoute permission="schedule:view"><PickupBookingsPage/></PermissionRoute>}/>
        <Route path="schedule/:section/:appointmentId" element={<PermissionRoute permission="schedule:view"><SchedulePage/></PermissionRoute>}/>
        <Route path="schedule/*" element={<PermissionRoute permission="schedule:view"><SchedulePage/></PermissionRoute>}/>
        <Route path="finance/transactions" element={<PermissionRoute permission="finance:view"><FinancialLedgerPage/></PermissionRoute>}/>
        <Route path="finance/payments" element={<PermissionRoute permission="finance:view"><FinancialLedgerPage/></PermissionRoute>}/>
        <Route path="finance/expenses" element={<PermissionRoute permission="finance:view"><FinancialLedgerPage/></PermissionRoute>}/>
        <Route path="finance/receipts" element={<PermissionRoute permission="finance:view"><FinancialLedgerPage/></PermissionRoute>}/>
        <Route path="finance/approvals" element={<Navigate to="/finance/expenses" replace/>}/>
        <Route path="finance/service-pricing" element={<PermissionRoute permission="finance:view"><ServicePricingPage/></PermissionRoute>}/>
        <Route path="finance/*" element={<PermissionRoute permission="finance:view"><FinancePage/></PermissionRoute>}/>
        <Route path="accounting/*" element={<PermissionRoute permission="accounting:view"><AccountingPage/></PermissionRoute>}/>
        <Route path="workforce/attendance" element={<Navigate to="/workforce/directory" replace/>}/>
        <Route path="workforce/leave" element={<Navigate to="/workforce/directory" replace/>}/>
        <Route path="workforce/*" element={<PermissionRoute permission="workforce:view"><WorkforcePage/></PermissionRoute>}/>
        <Route path="integrations/*" element={<PermissionRoute permission="integrations:view"><IntegrationsPage/></PermissionRoute>}/>
        <Route path="communications/*" element={<PermissionRoute permission="settings:manage"><CommunicationsPage/></PermissionRoute>}/>
        <Route path="website-promotions" element={<PermissionRoute permission="settings:manage"><WebsitePromotionsPage/></PermissionRoute>}/>
        <Route path="audit/*" element={<PermissionRoute permission="audit:view"><AuditPage/></PermissionRoute>}/>
        <Route path="settings/*" element={<PermissionRoute permission="settings:view"><SettingsPage/></PermissionRoute>}/>
        <Route path="admin" element={<PermissionRoute permission="workforce:manage"><AdminPage/></PermissionRoute>}/>
        <Route path="admin/data" element={<PermissionRoute permission="data:manage"><DataManagementPage/></PermissionRoute>}/>
        <Route path="reports/*" element={<PermissionRoute permission="reports:view"><ReportsPage/></PermissionRoute>}/>
        <Route path="notifications" element={<Load><NotificationsPage/></Load>}/>
        <Route path="profile/*" element={<Load><ProfilePage/></Load>}/>
        <Route path="access-denied" element={<Load><AccessDeniedPage/></Load>}/>
        <Route path="*" element={<Load><NotFoundPage/></Load>}/>
      </Route>
    </Route>
    </Routes>
  </Fragment>
}
