import { motion } from 'motion/react'
import { ArrowDownRight, ArrowUpRight, ChevronDown, ChevronLeft, ChevronRight, Download, Filter, FileJson, FileSpreadsheet, FileText, LoaderCircle, Minus, MoreHorizontal, Printer, Search, X, type LucideIcon } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type HTMLAttributes, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import { apiClient } from '../lib/api-client'
import { branchName } from '../lib/branch-scope'
import { exportRecords, type ExportFormat } from '../lib/export'
import { cn, getStatusTone, toneClass } from '../lib/format'
import type { Metric, Tone } from '../types'

export function Card({ className, children, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('surface', className)} {...props}>{children}</div>
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
  size?: 'sm' | 'md' | 'icon'
  loading?: boolean
}

export function Button({ className, variant = 'secondary', size = 'md', loading, children, disabled, ...props }: ButtonProps) {
  return (
    <button className={cn('button', `button-${variant}`, `button-${size}`, className)} disabled={disabled || loading} {...props}>
      {loading ? <LoaderCircle size={16} className="animate-spin" aria-hidden="true" /> : children}
    </button>
  )
}

export function StatusPill({ children, tone }: { children: ReactNode; tone?: Tone }) {
  const label = typeof children === 'string' ? children : ''
  const selectedTone = tone ?? getStatusTone(label)
  return <span className={cn('status-pill', toneClass[selectedTone])}>{children}</span>
}

export function Avatar({ initials, size = 'md', tone = 'blue' }: { initials: string; size?: 'sm' | 'md' | 'lg'; tone?: Tone }) {
  return <span className={cn('avatar', `avatar-${size}`, toneClass[tone])} aria-hidden="true">{initials}</span>
}

export function PageHeader({ eyebrow, title, description, actions }: { eyebrow?: string; title: string; description: string; actions?: ReactNode }) {
  return (
    <header className="page-header">
      <div>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </header>
  )
}

export function SectionHeader({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="section-header">
      <div><h2>{title}</h2>{description && <p>{description}</p>}</div>
      {action}
    </div>
  )
}

type FilterOption = string | { label: string; value: string }

export function FilterBar({
  searchValue,
  onSearchChange,
  searchPlaceholder,
  selects = [],
  onClear,
  clearLabel = 'Clear',
}: {
  searchValue: string
  onSearchChange: (value: string) => void
  searchPlaceholder: string
  selects?: Array<{
    label: string
    value: string
    onChange: (value: string) => void
    options: FilterOption[]
    ariaLabel?: string
    disabled?: boolean
  }>
  onClear: () => void
  clearLabel?: string
}) {
  return (
    <div className="refined-filter-panel app-filter-bar">
      <div className="refined-filter-search">
        <Search size={16} />
        <input
          value={searchValue}
          onChange={(event) => onSearchChange(event.target.value)}
          placeholder={searchPlaceholder}
        />
      </div>
      <div className="refined-filter-selects">
        {selects.map((select) => (
          <label key={select.label}>
            <span>{select.label}</span>
            <select
              aria-label={select.ariaLabel ?? select.label}
              value={select.value}
              disabled={select.disabled}
              onChange={(event) => select.onChange(event.target.value)}
            >
              {select.options.map((option) => {
                const value = typeof option === 'string' ? option : option.value
                const label = typeof option === 'string' ? option : option.label
                return <option key={value} value={value}>{label}</option>
              })}
            </select>
          </label>
        ))}
        <button className="refined-filter-clear" type="button" onClick={onClear}>
          <Filter size={14} />
          {clearLabel}
        </button>
      </div>
    </div>
  )
}

export function MetricCard({ metric, index = 0 }: { metric: Metric; index?: number }) {
  const Icon = metric.icon
  const TrendIcon = metric.trend === 'up' ? ArrowUpRight : metric.trend === 'down' ? ArrowDownRight : Minus
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.035, duration: 0.35 }}>
      <Link className="metric-card" to={metric.path}>
        <div className={cn('metric-icon', toneClass[metric.tone])}><Icon size={19} /></div>
        <div className="metric-main"><span>{metric.label}</span><strong>{metric.value}</strong></div>
        <div className="metric-foot">
          <span className={cn('metric-change', metric.trend === 'up' && 'positive', metric.trend === 'down' && 'negative')}><TrendIcon size={13} />{metric.change}</span>
          <span>{metric.detail}</span>
        </div>
      </Link>
    </motion.div>
  )
}

export function Drawer({ open, onClose, title, description, children, footer, width = 'md' }: { open: boolean; onClose: () => void; title: string; description?: string; children: ReactNode; footer?: ReactNode; width?: 'md' | 'lg' | 'xl' }) {
  const panelRef = useRef<HTMLElement>(null)
  const titleId = useId()
  const descriptionId = useId()

  useEffect(() => {
    if (!open) return
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.requestAnimationFrame(() => panelRef.current?.focus())
    return () => {
      document.body.style.overflow = previousOverflow
      previousFocus?.focus()
    }
  }, [open])

  if (!open) return null
  return (
    <div className="overlay" role="presentation" onKeyDown={(event) => { if (event.key === 'Escape') { event.stopPropagation();onClose() } }} onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <motion.aside ref={panelRef} tabIndex={-1} className={cn('drawer', width === 'lg' && 'drawer-lg', width === 'xl' && 'drawer-xl')} initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={{ type: 'spring', damping: 30, stiffness: 300 }} role="dialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={description ? descriptionId : undefined}>
        <div className="drawer-head"><div className="drawer-head-copy"><span>BiGSAM workspace</span><h2 id={titleId}>{title}</h2>{description && <p id={descriptionId}>{description}</p>}</div><Button size="icon" variant="ghost" onClick={onClose} aria-label="Close panel"><X size={19} /></Button></div>
        <div className="drawer-body">{children}</div>
        {footer && <div className="drawer-footer">{footer}</div>}
      </motion.aside>
    </div>
  )
}

export function DrawerHero({
  icon,
  title,
  description,
  badges = [],
  stats = [],
  tone = 'green',
  children,
}: {
  icon?: ReactNode
  title: string
  description?: string
  badges?: ReactNode[]
  stats?: Array<{ label: string; value: ReactNode }>
  tone?: Tone
  children?: ReactNode
}) {
  return (
    <section className={cn('drawer-hero-card', `drawer-hero-${tone}`)}>
      <div className="drawer-hero-main">
        {icon && <div className="drawer-hero-icon">{icon}</div>}
        <div className="drawer-hero-copy">
          {badges.length > 0 && <div className="drawer-hero-badges">{badges.map((badge, index) => <span key={index}>{badge}</span>)}</div>}
          <h3>{title}</h3>
          {description && <p>{description}</p>}
        </div>
      </div>
      {stats.length > 0 && <div className="drawer-hero-stats">{stats.map((stat) => <div key={stat.label}><span>{stat.label}</span><strong>{stat.value}</strong></div>)}</div>}
      {children}
    </section>
  )
}

export function ConfirmDialog({ open, onClose, onConfirm, title, description, impact, confirmLabel = 'Yes, continue', phrase }: { open: boolean; onClose: () => void; onConfirm: () => void; title: string; description: string; impact?: string; confirmLabel?: string; phrase?: string }) {
  const [value, setValue] = useState('')
  const titleId = useId()
  const descriptionId = useId()
  useEffect(() => { if (!open) setValue('') }, [open])
  if (!open) return null
  const allowed = !phrase || value.trim().toUpperCase() === phrase.toUpperCase()
  return <div className="overlay modal-center" role="presentation" onKeyDown={(event) => { if (event.key === 'Escape') { event.stopPropagation();onClose() } }} onMouseDown={(event) => event.target === event.currentTarget && onClose()}><motion.div className="confirm-card" initial={{ opacity:0, scale:.97, y:8 }} animate={{ opacity:1, scale:1, y:0 }} role="alertdialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={descriptionId}><div className="confirm-icon"><X size={20} /></div><h2 id={titleId}>{title}</h2><p id={descriptionId}>{description}</p>{impact && <div className="confirm-impact"><strong>Check the effect</strong><span>{impact}</span></div>}{phrase && <div className="mt-4 text-left"><label className="field-label" htmlFor="confirm-phrase">Type {phrase} to confirm</label><input id="confirm-phrase" className="field-input" value={value} onChange={(event) => setValue(event.target.value)} autoComplete="off" autoFocus /></div>}<div className="mt-5 flex justify-end gap-2"><Button onClick={onClose}>Go back</Button><Button variant="danger" disabled={!allowed} onClick={() => { onConfirm(); setValue('') }}>{confirmLabel}</Button></div></motion.div></div>
}

export function ExportMenu({ filename, rows }: { filename: string; rows: Array<Record<string, string | number | boolean | null | undefined>> }) {
  const [open, setOpen] = useState(false)
  const { branch } = useApp()
  const scope = branch === 'all' ? 'all-hubs':branchName(branch).toLowerCase().replace(/\s+/g,'-')
  const scopedFilename = `${filename}-${scope}`
  const formats: Array<{ format: ExportFormat; label: string; icon: typeof Download }> = [
    { format:'excel', label:'Excel (.xlsx)', icon:FileSpreadsheet }, { format:'csv', label:'CSV (.csv)', icon:FileSpreadsheet },
    { format:'word', label:'Word (.docx)', icon:FileText }, { format:'json', label:'JSON (.json)', icon:FileJson }, { format:'pdf', label:'Print / PDF', icon:Printer },
  ]
  return <div className="export-wrap"><Button size="sm" onClick={() => setOpen((value) => !value)} aria-expanded={open}><Download size={13} />Download <ChevronDown size={12} /></Button>{open && <div className="export-menu">{formats.map((item) => { const Icon = item.icon; return <button key={item.format} onClick={() => { exportRecords(item.format, scopedFilename, rows); setOpen(false) }}><Icon size={14} /><span>{item.label}</span>{item.format === 'excel' && <small>Best for Office 365 · {branch === 'all' ? 'all hubs':branchName(branch)}</small>}</button> })}</div>}</div>
}

export function OfficeDocumentMenu({
  kind,
  number,
  includePdf = true,
  label = 'Download document',
}: {
  kind: 'invoice' | 'receipt' | 'quotation'
  number: string
  includePdf?: boolean
  label?: string
}) {
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState<string | null>(null)
  const { notify } = useApp()
  const allFormats = [
    { format: 'pdf', label: 'PDF document', icon: Printer },
    { format: 'xlsx', label: 'Excel (.xlsx)', icon: FileSpreadsheet },
    { format: 'docx', label: 'Word (.docx)', icon: FileText },
    { format: 'csv', label: 'CSV (.csv)', icon: FileSpreadsheet },
  ] as const
  const formats = kind === 'receipt'
    ? allFormats.slice(0, 1)
    : includePdf
      ? allFormats
      : allFormats.slice(1)

  const downloadDocument = async (format: typeof formats[number]['format']) => {
    setLoading(format)
    try {
      await downloadOfficeDocument(kind, number, format)
      setOpen(false)
      notify({
        title: `${number} downloaded`,
        detail: `${format.toUpperCase()} document created from the protected company record.`,
      })
    } catch (error) {
      notify({
        title: 'Document could not be downloaded',
        detail: error instanceof Error ? error.message : 'Please try again.',
        tone: 'danger',
      })
    } finally {
      setLoading(null)
    }
  }

  return (
    <div className="export-wrap">
      <Button size="sm" onClick={() => setOpen((value) => !value)} aria-expanded={open}>
        <Download size={13} />{label} <ChevronDown size={12} />
      </Button>
      {open && (
        <div className="export-menu">
          {formats.map((item) => {
            const Icon = item.icon
            return (
              <button
                key={item.format}
                disabled={loading !== null}
                onClick={() => void downloadDocument(item.format)}
              >
                {loading === item.format ? <LoaderCircle size={14} className="animate-spin" /> : <Icon size={14} />}
                <span>{item.label}</span>
                {item.format === 'xlsx' && <small>Formatted for Microsoft Office 365</small>}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

export type OfficeDocumentKind = 'invoice' | 'receipt' | 'quotation'
export type OfficeDocumentFormat = 'pdf' | 'xlsx' | 'docx' | 'csv'

export async function downloadOfficeDocument(
  kind: OfficeDocumentKind,
  number: string,
  format: OfficeDocumentFormat = 'pdf',
) {
  const path = kind === 'quotation'
    ? `/api/sales/quotations/${encodeURIComponent(number)}/document?format=${format}`
    : `/api/finance/${kind}s/${encodeURIComponent(number)}/document?format=${format}`
  await apiClient.download(path, `${number}.${format}`)
}

export interface RecordAction {
  label: string
  icon?: LucideIcon
  onSelect: () => void | Promise<void>
  tone?: 'default' | 'danger'
  disabled?: boolean
}

export function RecordActionsMenu({
  actions,
  label = 'Actions',
}: {
  actions: RecordAction[]
  label?: string
}) {
  const [open, setOpen] = useState(false)
  const availableActions = actions.filter((action) => !action.disabled)

  return (
    <div className="record-actions" onClick={(event) => event.stopPropagation()}>
      <button
        type="button"
        className="record-actions-trigger"
        aria-label={`${label} menu`}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <span>{label}</span>
        <MoreHorizontal size={15} aria-hidden="true" />
      </button>
      {open && (
        <div className="record-actions-menu" role="menu">
          {availableActions.map((action) => {
            const Icon = action.icon
            return (
              <button
                type="button"
                role="menuitem"
                className={action.tone === 'danger' ? 'danger' : undefined}
                key={action.label}
                onClick={() => {
                  setOpen(false)
                  void action.onSelect()
                }}
              >
                {Icon && <Icon size={14} aria-hidden="true" />}
                <span>{action.label}</span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  eyebrow = 'Workspace ready',
  compact = false,
  className,
}: {
  icon: ReactNode
  title: string
  description: string
  action?: ReactNode
  eyebrow?: string
  compact?: boolean
  className?: string
}) {
  return <section className={cn('empty-state', compact && 'empty-state-compact', className)} role="status" aria-label={title}>
    <div className="empty-state-visual" aria-hidden="true"><span className="empty-state-orbit"/><span className="empty-state-icon">{icon}</span></div>
    <span className="empty-state-eyebrow">{eyebrow}</span>
    <h3>{title}</h3>
    <p>{description}</p>
    {action ? <div className="empty-state-actions">{action}</div> : null}
  </section>
}

export function SeeAll({ to, label = 'View all' }: { to: string; label?: string }) {
  return <Link className="text-link" to={to}>{label}<ChevronRight size={15} /></Link>
}

export function Pagination({ page, pageSize, total, onPageChange, onPageSizeChange, noun, itemLabel }: {
  page: number
  pageSize: number
  total: number
  onPageChange: (page: number) => void
  onPageSizeChange: (size: number) => void
  noun?: string
  itemLabel?: string
}) {
  if (total === 0) return null
  const resolvedNoun = noun ?? itemLabel ?? 'records'
  const pageCount = Math.max(1, Math.ceil(total / pageSize))
  const safePage = Math.min(page, pageCount)
  const first = total === 0 ? 0 : (safePage - 1) * pageSize + 1
  const last = Math.min(safePage * pageSize, total)
  const pageNumbers = Array.from({ length:pageCount }, (_, index) => index + 1)
    .filter((value) => value === 1 || value === pageCount || Math.abs(value - safePage) <= 1)

  return <nav className="pagination" aria-label={`${resolvedNoun} pages`}>
    <span className="pagination-summary">Showing {first}–{last} of {total} {resolvedNoun}</span>
    <div className="pagination-controls">
      <label>Rows
        <select value={pageSize} onChange={(event) => onPageSizeChange(Number(event.target.value))} aria-label={`${resolvedNoun} per page`}>
          {[5, 10, 20, 50].map((size) => <option key={size} value={size}>{size}</option>)}
        </select>
      </label>
      <button type="button" onClick={() => onPageChange(Math.max(1, safePage - 1))} disabled={safePage === 1} aria-label="Previous page"><ChevronLeft size={14}/></button>
      {pageNumbers.map((value, index) => {
        const previous = pageNumbers[index - 1]
        return <span className="pagination-number-wrap" key={value}>
          {previous && value - previous > 1 && <span className="pagination-gap">…</span>}
          <button type="button" className={value === safePage ? 'active':''} onClick={() => onPageChange(value)} aria-current={value === safePage ? 'page':undefined}>{value}</button>
        </span>
      })}
      <button type="button" onClick={() => onPageChange(Math.min(pageCount, safePage + 1))} disabled={safePage === pageCount} aria-label="Next page"><ChevronRight size={14}/></button>
    </div>
  </nav>
}
