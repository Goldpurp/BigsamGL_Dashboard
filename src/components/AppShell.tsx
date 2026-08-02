import { AnimatePresence, motion } from 'motion/react'
import { BrandMark } from './BrandLogo'
import {
  Bell,
  BookOpenCheck,
  Boxes,
  BriefcaseBusiness,
  CalendarRange,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  CircleHelp,
  CircleUserRound,
  ContactRound,
  Database,
  FileClock,
  FileText,
  Gauge,
  Landmark,
  LogOut,
  Menu,
  PackageSearch,
  ReceiptText,
  Search,
  Send,
  Settings2,
  ShieldCheck,
  Ship,
  ShoppingCart,
  Target,
  UserCog,
  Users,
  WalletCards,
  Warehouse,
  Wifi,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import { useAuth, type Permission } from '../context/AuthContext'
import { useOperations } from '../context/OperationsContext'
import { useBusinessOperations } from '../context/BusinessOperationsContext'
import { branchCurrency } from '../context/ExchangeRateContext'
import { cn, safeRecordRef } from '../lib/format'
import type { BranchId, Currency, NavItem, UserRole } from '../types'
import { Button, ConfirmDialog, Drawer, EmptyState } from './ui'

type ShellNavItem = NavItem & { permission?: Permission }

const navItems: ShellNavItem[] = [
  { label: 'Overview', path: '/overview', icon: Gauge, permission: 'overview:view' },
  { label: 'Sales', path: '/sales/invoices', icon: Target, permission: 'sales:view', children: [
    { label: 'Invoices', path: '/sales/invoices' },
    { label: 'Quotations', path: '/sales/quotations' },
    { label: 'Receipts', path: '/sales/receipts' },
    { label: 'Shipping prices', path: '/sales/pricing' },
  ] },
  { label: 'Shipments', path: '/shipments', icon: BookOpenCheck, permission: 'bookings:view' },
  { label: 'Schedule', path: '/schedule/calendar', icon: CalendarRange, permission: 'schedule:view', children: [
    { label: 'All schedule', path: '/schedule/calendar' },
    { label: 'Pickups', path: '/schedule/pickups' },
    { label: 'Boss meetings', path: '/schedule/meetings' },
    { label: 'Maintenance', path: '/schedule/maintenance' },
  ] },
  { label: 'Operations', path: '/operations/tracking', icon: Boxes, permission: 'operations:view', children: [
    { label: 'Tracking', path: '/operations/tracking' },
    { label: 'Manifests', path: '/operations/manifests' },
  ] },
  { label: 'Inventory', path: '/inventory/stock', icon: Warehouse, permission: 'inventory:view', children: [
    { label: 'Stock balances', path: '/inventory/stock' },
    { label: 'Stock in & out', path: '/inventory/history' },
  ] },
  { label: 'Customers', path: '/customers', icon: Users, permission: 'customers:view' },
  { label: 'Contacts', path: '/contacts/clients', icon: ContactRound, permission: 'contacts:view', children: [
    { label: 'Clients', path: '/contacts/clients' },
    { label: 'Suppliers', path: '/contacts/suppliers' },
    { label: 'Directors', path: '/contacts/directors' },
  ] },
  { label: 'Purchases', path: '/purchases/goods', icon: ShoppingCart, permission: 'purchases:view', children: [
    { label: 'Goods bought', path: '/purchases/goods' },
    { label: 'Services bought', path: '/purchases/services' },
    { label: 'Payments', path: '/purchases/payments' },
    { label: 'Suppliers', path: '/purchases/suppliers' },
  ] },
  { label: 'Finance', path: '/finance/overview', icon: WalletCards, permission: 'finance:view', children: [
    { label: 'Overview', path: '/finance/overview' },
    { label: 'Transactions', path: '/finance/transactions' },
    { label: 'All money received', path: '/finance/payments' },
    { label: 'Company costs', path: '/finance/expenses' },
  ] },
  { label: 'Accounting', path: '/accounting/accounts', icon: Landmark, permission: 'accounting:view', children: [
    { label: 'Accounts', path: '/accounting/accounts' },
    { label: 'Journals', path: '/accounting/journals' },
    { label: 'Trial balance', path: '/accounting/trial-balance' },
    { label: 'Suppliers & bills', path: '/accounting/suppliers' },
  ] },
  { label: 'Workforce', path: '/workforce/directory', icon: BriefcaseBusiness, permission: 'workforce:view' },
  { label: 'Reports', path: '/reports/sales', icon: FileText, permission: 'reports:view', children: [
    { label: 'Sales reports', path: '/reports/sales' },
    { label: 'Purchase reports', path: '/reports/purchases' },
    { label: 'Inventory reports', path: '/reports/stock' },
    { label: 'Contact reports', path: '/reports/contacts' },
    { label: 'Schedule reports', path: '/reports/schedule' },
    { label: 'People reports', path: '/reports/people' },
    { label: 'Operations reports', path: '/reports/operations' },
    { label: 'Finance reports', path: '/reports/finance' },
  ] },
]

const controlItems: ShellNavItem[] = [
  { label: 'Admin tools', path: '/admin', icon: UserCog, roles: ['SuperAdmin', 'Administrator'] },
  { label: 'Data management', path: '/admin/data', icon: Database, permission: 'data:manage' },
  { label: 'Connections', path: '/integrations', icon: Wifi, permission: 'integrations:view' },
  { label: 'Email broadcasts', path: '/communications', icon: Send, permission: 'settings:manage' },
  { label: 'Change history', path: '/audit', icon: FileClock, permission: 'audit:view' },
  { label: 'Settings', path: '/settings', icon: Settings2, permission: 'settings:view' },
]

const branchLabels: Record<BranchId, string> = {
  all: 'All branches',
  manchester: 'Manchester, UK',
  lagos: 'Lagos, Nigeria',
  guangzhou: 'Guangzhou, China',
}

const roleLabels: Record<UserRole, string> = {
  SuperAdmin: 'Super admin',
  Administrator: 'Admin',
  OperationsManager: 'Operations manager',
  SalesManager: 'Sales manager',
  FinanceManager: 'Finance manager',
  Staff: 'Staff',
}

type SearchItem = {
  title: string
  detail: string
  type: string
  path: string
  permission?: Permission
  context?: string
  keywords?: string
  invoiceSequence?: string
  status?: string
  statusTone?: 'red' | 'green' | 'amber' | 'blue' | 'slate'
}

function invoiceSequence(value: string) {
  return value.match(/^BGL(\d{4})INV$/i)?.[1]
}

function invoiceSequenceFromQuery(value: string) {
  const match = value.trim().match(/^(?:bgl)?(\d{1,4})(?:inv)?$/i)
  return match ? match[1].padStart(4, '0') : undefined
}

function trackingTone(status?: string): SearchItem['statusTone'] {
  const normalized = status?.toLowerCase() ?? ''
  if (normalized.includes('delay') || normalized.includes('issue')) return 'red'
  if (normalized.includes('deliver')) return 'green'
  if (normalized.includes('pending') || normalized.includes('not connected')) return 'amber'
  if (normalized.includes('move') || normalized.includes('ready') || normalized.includes('incoming')) return 'blue'
  return 'slate'
}

function initials(name: string) {
  return name.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase()
}

function AppLogo() {
  return <><BrandMark /><div className="brand-copy"><strong>BiGSAM</strong><span>Global Logistics</span></div></>
}

function SearchItemIcon({ type }: { type: string }) {
  if (type === 'Customer shipment') return <PackageSearch size={17} />
  if (type === 'Customer' || type === 'Contact') return <CircleUserRound size={17} />
  if (type === 'Invoice' || type === 'Receipt' || type === 'Quotation') return <ReceiptText size={17} />
  if (type === 'Shipment' || type === 'Cargo allocation' || type === 'Manifest' || type === 'Shipment location') return <Ship size={17} />
  if (type === 'Item issue') return <CircleAlert size={17}/>
  if (type === 'Staff' || type === 'Supplier') return <Users size={17} />
  if (type === 'Inventory') return <Warehouse size={17}/>
  if (type === 'Purchase order') return <ShoppingCart size={17}/>
  if (type === 'Appointment') return <CalendarRange size={17}/>
  return <Target size={17} />
}

function searchItemGroup(type: string) {
  if (['Shipment','Customer shipment','Manifest','Cargo allocation','Item issue','Shipment location'].includes(type)) return 'operations'
  if (['Invoice','Receipt','Quotation','Transaction','Shipping price','Purchase order'].includes(type)) return 'finance'
  if (['Customer','Contact','Staff','Supplier'].includes(type)) return 'people'
  if (type === 'Appointment') return 'schedule'
  return 'records'
}

function Sidebar({ open, onClose }: { open: boolean; onClose: () => void }) {
  const location = useLocation()
  const { user, hasPermission } = useAuth()
  const [expanded, setExpanded] = useState<Record<string, boolean>>({
    Sales: location.pathname.startsWith('/sales'),
    Schedule: location.pathname.startsWith('/schedule'),
    Operations: location.pathname.startsWith('/operations'),
    Inventory: location.pathname.startsWith('/inventory'),
    Contacts: location.pathname.startsWith('/contacts'),
    Purchases: location.pathname.startsWith('/purchases'),
    Finance: location.pathname.startsWith('/finance'),
    Reports: location.pathname.startsWith('/reports'),
  })

  const canSee = (item: ShellNavItem) => (!item.permission || hasPermission(item.permission)) && (!item.roles || (user && item.roles.includes(user.role)))
  const renderItem = (item: ShellNavItem) => {
    if (!canSee(item)) return null
    const section = item.path.split('/')[1]
    const active = location.pathname === item.path || location.pathname.startsWith(`/${section}/`)
    const Icon = item.icon
    const toggleSection = () => setExpanded((value) => ({ ...value, [item.label]: !value[item.label] }))
    return (
      <div key={item.label}>
        <NavLink
          to={item.path}
          onClick={(event) => {
            if (item.children) {
              event.preventDefault()
              toggleSection()
              return
            }
            onClose()
          }}
          className={cn('nav-item', active && 'active', item.children && 'has-children')}
          aria-expanded={item.children ? Boolean(expanded[item.label]) : undefined}
        >
          <Icon size={17} strokeWidth={1.8} />
          <span>{item.label}</span>
          {item.children && <button type="button" className="nav-caret-button" tabIndex={-1} aria-hidden="true"><ChevronRight size={13} className={cn('nav-caret', expanded[item.label] && 'open')} /></button>}
        </NavLink>
        {item.children && expanded[item.label] && <div className="nav-children">{item.children.filter((child) => child.path !== '/contacts/directors' || hasPermission('governance:view')).map((child) => <NavLink key={child.label} to={child.path} onClick={onClose} className={({ isActive }) => cn('nav-child', isActive && 'active')}>{child.label}</NavLink>)}</div>}
      </div>
    )
  }

  return (
    <>
      <aside className={cn('sidebar', open && 'mobile-open')} aria-label="Main navigation">
        <div className="sidebar-brand"><AppLogo /><Button className="ml-auto lg:hidden" size="icon" variant="ghost" onClick={onClose} aria-label="Close navigation"><X size={18} /></Button></div>
        <div className="nav-scroll">
          <p className="nav-section-label">Work</p>
          {navItems.map(renderItem)}
          {controlItems.some(canSee) && <p className="nav-section-label">Admin</p>}
          {controlItems.map(renderItem)}
        </div>
        <div className="sidebar-footer"><div className="help-card"><div className="help-card-head"><CircleHelp size={16} />Need help?</div><p>Open the team guide or ask an admin.</p></div></div>
      </aside>
      {open && <motion.button aria-label="Close navigation" className="mobile-sidebar-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} onClick={onClose} />}
    </>
  )
}

function SearchPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const navigate = useNavigate()
  const { hasPermission } = useAuth()
  const { shipments, customerShipments, manifests, customers, invoices, quotations, cargoIssues, cargoAllocations, transactions, receipts, servicePriceItems, staffMembers } = useOperations()
  const { suppliers, purchaseOrders, inventoryItems, appointments, partnerContacts } = useBusinessOperations()
  const manifestInvoiceItems = useMemo<SearchItem[]>(() => manifests
    .slice()
    .sort((a, b) => b.manifestDate.localeCompare(a.manifestDate) || b.createdAt.localeCompare(a.createdAt))
    .flatMap((manifest) => {
      const linkedShipment = shipments.find((shipment) => shipment.id === manifest.batchId || shipment.batch === manifest.manifestNumber || shipment.batch === manifest.shipmentName)
      const shippingCompany = linkedShipment?.carrier?.provider || manifest.containerName || 'Shipping company not added'
      const containerReference = linkedShipment?.carrier?.containerNumber
        || linkedShipment?.carrier?.externalTrackingNumber
        || manifest.containerNumber
        || 'Container or tracking reference not added'
      const movementStatus = linkedShipment?.status ?? (manifest.batchId ? 'Tracking not connected' : 'Pending carrier link')
      const latestPlace = linkedShipment?.location ?? 'No carrier movement received yet'
      const lastUpdate = linkedShipment?.carrier?.lastSync
        || linkedShipment?.milestones[0]?.timestamp
        || manifest.updatedAt
        || manifest.createdAt
      const trackingPath = linkedShipment
        ? `/operations/shipments/${linkedShipment.id}`
        : `/operations/manifests/${manifest.id}`

      return manifest.lineItems.map((line) => {
        const shipmentReference = line.shipmentNumber || line.trackingNumber
        const invoiceReference = line.invoiceNumber || line.shipmentNumber || line.trackingNumber
        return ({
        title: `${shipmentReference} · ${line.clientName}`,
        detail: `${manifest.manifestNumber} · ${manifest.mode} · ${shippingCompany} · ${containerReference}`,
        context: `${invoiceReference} · Latest move: ${latestPlace} · ${movementStatus} · ${lastUpdate}`,
        keywords: `${shipmentReference} ${line.invoiceNumber || ''} ${line.invoiceNumber ? invoiceSequence(line.invoiceNumber) ?? '' : ''} ${line.clientName} ${line.senderName} ${manifest.manifestNumber} ${manifest.shipmentName} ${manifest.shipmentBookingId} ${manifest.batchCode} ${manifest.portOfLoading} ${manifest.portOfDischarge} ${shippingCompany} ${containerReference} ${movementStatus} ${latestPlace}`,
        invoiceSequence: line.invoiceNumber ? invoiceSequence(line.invoiceNumber) : undefined,
        status: movementStatus,
        statusTone: trackingTone(movementStatus),
        type: 'Shipment location',
        path: `${trackingPath}?shipment=${encodeURIComponent(shipmentReference)}&manifest=${encodeURIComponent(manifest.id)}`,
        permission: 'operations:view' as Permission,
      })})
    }), [manifests, shipments])
  const items = useMemo<SearchItem[]>(() => [
    ...manifestInvoiceItems,
    ...shipments.map((item) => ({ title: item.trackingNumber, detail: `${item.batch} · ${item.route} · ${item.status}`, type: 'Shipment', path: `/operations/shipments/${item.id}`, permission: 'operations:view' as Permission })),
    ...manifests.map((item) => ({ title:item.manifestNumber, detail:`${item.batchCode} · ${item.portOfLoading} → ${item.portOfDischarge}`, type:'Manifest', path:`/operations/manifests/${item.id}`, permission:'operations:view' as Permission })),
    ...cargoIssues.map((item) => ({ title:item.id, detail:`${item.type} · ${item.trackingNumber} · ${item.status}`, type:'Item issue', path:`/operations/item-issues/${item.id}`, permission:'operations:view' as Permission })),
    ...cargoAllocations.map((item) => ({ title:item.invoiceId, detail:`${item.clientName} · ${item.mode} · ${item.containerNumber || item.airline || item.status}`, type:'Cargo allocation', path:`/operations/allocations?invoice=${item.invoiceId}`, permission:'operations:view' as Permission })),
    ...customerShipments.map((item) => ({ title:item.id, detail:`${item.customer} · ${item.route} · ${item.paymentStatus}`, keywords:invoiceSequence(item.id), invoiceSequence:invoiceSequence(item.id), type:'Customer shipment', path:`/shipments/${item.id}`, permission:'bookings:view' as Permission })),
    ...customers.map((item) => ({ title: item.name, detail: `${item.clientNumber || 'Client profile'} · ${item.phone}${item.email ? ` · ${item.email}` : ''}`, type: 'Customer', path: `/customers/${item.id}/history`, permission: 'customers:view' as Permission })),
    ...invoices.map((item) => ({ title: item.id, detail: `${item.customer} · ${item.invoiceType} · ${item.paymentStatus}`, keywords:invoiceSequence(item.id), invoiceSequence:invoiceSequence(item.id), type: 'Invoice', path: `/sales/invoices?invoice=${item.id}`, permission: 'sales:view' as Permission })),
    ...quotations.map((item) => ({ title:item.id,detail:`${item.customerName} · ${item.route} · ${item.status}`,type:'Quotation',path:`/sales/quotations?quote=${item.id}`,permission:'sales:view' as Permission })),
    ...transactions.map((item) => ({ title:item.id,detail:`${item.direction} · ${item.counterparty} · ${item.reference}`,type:'Transaction',path:'/finance/transactions',permission:'finance:view' as Permission })),
    ...receipts.map((item) => ({ title:item.receiptNumber,detail:`${item.customerName} · ${item.paymentMethod} · ${item.status}`,type:'Receipt',path:`/sales/receipts?receipt=${item.receiptNumber}`,permission:'sales:view' as Permission })),
    ...servicePriceItems.map((item) => ({ title:item.name,detail:`${item.code} · ${item.branch} · ${item.category}`,type:'Shipping price',path:'/sales/pricing',permission:'sales:view' as Permission })),
    ...staffMembers.map((item) => ({ title: item.name, detail: `${safeRecordRef(item.id,'Staff')} · ${item.role} · ${item.accountStatus}`, type: 'Staff', path: `/workforce/directory?staff=${item.id}`, permission: 'workforce:view' as Permission })),
    ...purchaseOrders.map((item) => ({ title:item.id,detail:`${item.supplierName} · ${item.branch} · ${item.status}`,type:'Purchase order',path:`/purchases/orders/${item.id}`,permission:'purchases:view' as Permission })),
    ...suppliers.map((item) => ({ title:item.name,detail:`${item.contactName} · ${item.category} · ${item.status}`,type:'Supplier',path:'/purchases/suppliers',permission:'purchases:view' as Permission })),
    ...inventoryItems.map((item) => ({ title:item.name,detail:`${item.sku} · ${item.branch} · ${item.location}`,type:'Inventory',path:`/inventory/stock/${item.id}`,permission:'inventory:view' as Permission })),
    ...appointments.map((item) => ({ title:item.title,detail:`${item.date} ${item.startTime} · ${item.owner} · ${item.status}`,type:'Appointment',path:`/schedule/calendar/${item.id}`,permission:'schedule:view' as Permission })),
    ...partnerContacts.map((item) => ({ title:item.name,detail:`${item.organisation} · Director · ${item.branch}`,type:'Contact',path:`/contacts/directors/${item.id}`,permission:'governance:view' as Permission })),
  ].filter((item) => !item.permission || hasPermission(item.permission)), [appointments, cargoAllocations, cargoIssues, customerShipments, customers, hasPermission, inventoryItems, invoices, manifestInvoiceItems, manifests, partnerContacts, purchaseOrders, quotations, receipts, servicePriceItems, shipments, staffMembers, suppliers, transactions])
  const normalizedQuery = query.trim().toLowerCase()
  const searchedInvoiceSequence = invoiceSequenceFromQuery(query)
  const recentTypes = ['Customer shipment','Invoice','Customer','Shipment','Manifest','Appointment','Purchase order','Shipping price','Staff','Contact']
  const recentItems = recentTypes.flatMap((type) => items.filter((item) => item.type === type).slice(0, 1))
  const results = normalizedQuery
    ? items
      .map((item, index) => {
        const searchText = `${item.title} ${item.detail} ${item.context ?? ''} ${item.keywords ?? ''} ${item.type}`.toLowerCase()
        const exactInvoiceMatch = Boolean(searchedInvoiceSequence && item.invoiceSequence === searchedInvoiceSequence)
        return { item, index, matches:exactInvoiceMatch || searchText.includes(normalizedQuery), rank:exactInvoiceMatch ? (item.type === 'Shipment location' ? 0 : 1) : item.title.toLowerCase().startsWith(normalizedQuery) ? 2 : 3 }
      })
      .filter((entry) => entry.matches)
      .sort((a, b) => a.rank - b.rank || a.index - b.index)
      .slice(0, 12)
      .map((entry) => entry.item)
    : recentItems
  const openItem = (item: SearchItem) => {
    navigate(item.path)
    onClose()
  }

  useEffect(() => { if (!open) setQuery('') }, [open])
  useEffect(() => { setActiveIndex(0) }, [query, open])
  if (!open) return null
  return (
    <div className="overlay modal-center" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <motion.div className="search-modal" initial={{ opacity: 0, scale: .97, y: -12 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ duration:.2 }} role="dialog" aria-modal="true" aria-label="Search all records">
        <div className="search-modal-heading">
          <div><span>Global search</span><h2>Find anything in BiGSAM</h2><p>Enter the four invoice digits to find its manifest, carrier and latest movement.</p></div>
          <Button size="icon" variant="ghost" onClick={onClose} aria-label="Close search"><X size={18} /></Button>
        </div>
        <div className="search-modal-input">
          <Search size={19} aria-hidden="true"/>
          <input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'ArrowDown') {
                event.preventDefault()
                setActiveIndex((value) => Math.min(value + 1, Math.max(results.length - 1, 0)))
              }
              if (event.key === 'ArrowUp') {
                event.preventDefault()
                setActiveIndex((value) => Math.max(value - 1, 0))
              }
              if (event.key === 'Enter' && results[activeIndex]) {
                event.preventDefault()
                openItem(results[activeIndex])
              }
            }}
            placeholder="Invoice digits (for example 0181), name, container or tracking…"
            aria-label="Search all records"
          />
          {query && <button type="button" className="search-clear" onClick={() => setQuery('')} aria-label="Clear search"><X size={14}/></button>}
          <kbd>ESC</kbd>
        </div>
        <div className="search-modal-body">
          <div className="search-invoice-help"><ReceiptText size={15}/><span><strong>Fast shipment lookup</strong> Type the four digits inside an invoice number, such as <b>0181</b> from BGL0181INV.</span></div>
          <div className="search-group-label"><span>{query ? 'Search results' : 'Recent records'}</span><small>{results.length} {results.length === 1 ? 'record' : 'records'}</small></div>
          <div className="search-results">
            {results.map((item, index) => (
              <button
                className={cn('search-result', activeIndex === index && 'active')}
                key={`${item.type}-${item.title}-${index}`}
                onClick={() => openItem(item)}
                onMouseEnter={() => setActiveIndex(index)}
              >
                <span className={cn('search-result-icon', searchItemGroup(item.type))}><SearchItemIcon type={item.type}/></span>
                <span className="search-result-copy"><strong>{item.title}</strong><span>{item.detail}</span>{item.context && <small>{item.context}</small>}</span>
                <span className="search-result-meta"><span className="search-type">{item.type}</span>{item.status && <span className={cn('search-result-status', item.statusTone)}>{item.status}</span>}</span>
                <ChevronRight className="search-result-arrow" size={16}/>
              </button>
            ))}
          </div>
          {results.length === 0 && <EmptyState compact icon={<Search size={20}/>} eyebrow={query ? 'No search results':'Search workspace'} title={query ? 'No records match':'Find any company record'} description={query ? 'Try fewer words, the invoice digits, a customer name, container number or tracking reference.':'Start typing an invoice number, customer, container or tracking reference.'}/>}
        </div>
        <div className="search-modal-foot"><span><kbd>↑</kbd><kbd>↓</kbd> Move</span><span><kbd>↵</kbd> Open</span><span><kbd>ESC</kbd> Close</span></div>
      </motion.div>
    </div>
  )
}

function NotificationsDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate()
  const { notifications, markRead, markAllRead, unreadCount } = useOperations()
  return <Drawer open={open} onClose={onClose} title="Notifications" description={`${unreadCount} unread message${unreadCount === 1 ? '' : 's'}`}>
    <div className="drawer-toolbar"><Button size="sm" variant="secondary" onClick={markAllRead}>Mark all as read</Button><Link className="text-link" to="/notifications" onClick={onClose}>View all</Link></div>
    <div className="side-list">{notifications.slice(0, 8).map((item) => <button className={cn('side-item notification-row', !item.read && 'unread')} key={item.id} onClick={() => { markRead(item.id); navigate(item.path); onClose() }}><div className={cn('exception-icon', item.urgent ? 'tone-red' : item.type === 'security' ? 'tone-amber' : 'tone-green')}>{item.type === 'shipment' ? <Ship size={15} /> : item.type === 'security' ? <ShieldCheck size={15} /> : <Bell size={15} />}</div><div className="side-item-copy"><strong>{item.title}</strong><span>{item.message}</span><small>{item.createdAt}</small></div>{!item.read && <span className="unread-dot" />}</button>)}</div>
  </Drawer>
}

function Toasts() {
  const { toasts, dismissToast } = useApp()
  return <div className="toast-region" aria-live="polite"><AnimatePresence>{toasts.map((toast) => <motion.div key={toast.id} className={cn('toast', toast.tone === 'danger' && 'toast-danger')} role={toast.tone === 'danger' ? 'alert':'status'} aria-live={toast.tone === 'danger' ? 'assertive':'polite'} initial={{ opacity: 0, x: 25, scale: .97 }} animate={{ opacity: 1, x: 0, scale: 1 }} exit={{ opacity: 0, x: 20 }}><div className={cn('toast-icon', toast.tone === 'danger' ? 'tone-red' : toast.tone === 'warning' ? 'tone-amber' : 'tone-green')}>{toast.tone === 'danger' ? <X size={15} /> : <ShieldCheck size={15} />}</div><div><strong>{toast.title}</strong>{toast.detail && <p>{toast.detail}</p>}</div><button aria-label="Dismiss notification" onClick={() => dismissToast(toast.id)}><X size={14} /></button></motion.div>)}</AnimatePresence></div>
}

export function AppShell() {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [userMenuOpen, setUserMenuOpen] = useState(false)
  const [logoutOpen, setLogoutOpen] = useState(false)
  const userMenuRef = useRef<HTMLDivElement>(null)
  const { branch, setBranch, canSwitchBranch, availableBranches, currency, setCurrency, period, setPeriod } = useApp()
  const { user, logout, hasPermission } = useAuth()
  const { unreadCount } = useOperations()
  const location = useLocation()
  const navigate = useNavigate()
  const branchOptions = canSwitchBranch
    ? availableBranches.map((value) => [value, branchLabels[value]])
    : [[branch, branchLabels[branch]]]
  const currencyOptions = branch === 'all' ? ['GBP','NGN','USD','EUR','CNY'] : [branchCurrency[branch]]

  const onKey = useCallback((event: KeyboardEvent) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); setSearchOpen(true) }
    if (event.key === 'Escape') { setSearchOpen(false); setSidebarOpen(false); setNotificationsOpen(false); setUserMenuOpen(false) }
  }, [])
  useEffect(() => { window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey) }, [onKey])
  useEffect(() => { setSidebarOpen(false); setUserMenuOpen(false); window.scrollTo(0, 0) }, [location.pathname])
  useEffect(() => { if (branch !== 'all' && currency !== branchCurrency[branch]) setCurrency(branchCurrency[branch]) }, [branch, currency, setCurrency])
  useEffect(() => {
    const close = (event: MouseEvent) => { if (userMenuRef.current && !userMenuRef.current.contains(event.target as Node)) setUserMenuOpen(false) }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [])

  const mobileItems = [
    { label: 'Overview', path: '/overview', icon: Gauge, permission: 'overview:view' as Permission },
    { label: 'Sales', path: '/sales/invoices', icon: Target, permission: 'sales:view' as Permission },
    { label: 'Shipments', path: '/shipments', icon: BookOpenCheck, permission: 'bookings:view' as Permission },
    { label: 'Operations', path: '/operations/tracking', icon: Ship, permission: 'operations:view' as Permission },
    { label: 'More', path: hasPermission('settings:view') ? '/settings' : '/overview', icon: Menu },
  ].filter((item) => !item.permission || hasPermission(item.permission))

  return (
    <div className="app-frame">
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="app-main">
        <header className="topbar">
          <button className="icon-button menu-trigger" onClick={() => setSidebarOpen(true)} aria-label="Open navigation"><Menu size={18} /></button>
          <button className="search-trigger" aria-label="Search all records" onClick={() => setSearchOpen(true)}><Search size={16} /><span>Search all records…</span><kbd>⌘ K</kbd></button>
          <div className="topbar-spacer" />
          <div className="top-divider" />
          <div className="select-wrap"><select className="top-select" aria-label="Branch" value={branch} disabled={!canSwitchBranch} onChange={(event) => setBranch(event.target.value as BranchId)}>{branchOptions.map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select>{canSwitchBranch && <ChevronDown size={13} />}</div>
          <div className="select-wrap currency"><select className="top-select" aria-label="Currency" value={currency} disabled={branch !== 'all'} onChange={(event) => setCurrency(event.target.value as Currency)}>{currencyOptions.map((item) => <option key={item}>{item}</option>)}</select>{branch === 'all' && <ChevronDown size={13}/>}</div>
          <div className="select-wrap period"><select className="top-select" aria-label="Date range" value={period} onChange={(event) => setPeriod(event.target.value)}>{['Today','Last 7 days','This month','Last 90 days','This year'].map((item) => <option key={item}>{item}</option>)}</select><ChevronDown size={13} /></div>
          <button className="icon-button" onClick={() => setNotificationsOpen(true)} aria-label={`Open notifications, ${unreadCount} unread`}><Bell size={17} />{unreadCount > 0 && <span className="notification-dot">{unreadCount > 9 ? '9+' : unreadCount}</span>}</button>
          <div className="user-menu-wrap" ref={userMenuRef}>
            <button className="user-trigger" onClick={() => setUserMenuOpen((value) => !value)} aria-expanded={userMenuOpen}><span className="user-avatar">{initials(user?.fullName ?? '')}</span><span className="user-copy"><strong>{user?.fullName}</strong><span>{user ? roleLabels[user.role] : ''}</span></span><ChevronDown size={13} color="#8b95a3" /></button>
            <AnimatePresence>{userMenuOpen && <motion.div className="user-menu" initial={{ opacity:0, y:-5, scale:.98 }} animate={{ opacity:1, y:0, scale:1 }} exit={{ opacity:0, y:-5 }}>
              <div className="user-menu-head"><span className="user-avatar large">{initials(user?.fullName ?? '')}</span><div><strong>{user?.fullName}</strong><span>{user?.email}</span></div></div>
              <NavLink to="/profile"><CircleUserRound size={16} />Profile</NavLink>
              <NavLink to="/profile/security"><ShieldCheck size={16} />Password & security</NavLink>
              {hasPermission('data:manage') && <NavLink to="/admin"><UserCog size={16} />Admin tools</NavLink>}
              <button onClick={() => { setUserMenuOpen(false); setLogoutOpen(true) }}><LogOut size={16} />Sign out</button>
            </motion.div>}</AnimatePresence>
          </div>
        </header>
        <main className="page-content"><Outlet /></main>
      </div>
      <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
        {mobileItems.slice(0, 5).map((item) => { const Icon = item.icon; return <NavLink key={item.label} className={({ isActive }) => cn('mobile-nav-item', isActive && 'active')} to={item.path}><Icon size={18} /><span>{item.label}</span></NavLink> })}
      </nav>
      <SearchPalette open={searchOpen} onClose={() => setSearchOpen(false)} />
      <NotificationsDrawer open={notificationsOpen} onClose={() => setNotificationsOpen(false)} />
      <ConfirmDialog open={logoutOpen} onClose={() => setLogoutOpen(false)} onConfirm={() => { void logout().then(() => navigate('/login', { replace:true })) }} title="Sign out now?" description="You will need to sign in again to see company records." confirmLabel="Sign out" impact="Any unsaved changes on this page will be lost." />
      <Toasts />
    </div>
  )
}
