import { AppSelect } from './AppSelect'
import { motion } from 'motion/react'
import { ArrowDownRight, ArrowUpRight, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, Download, Filter, FileSpreadsheet, FileText, LoaderCircle, Minus, MoreHorizontal, Search, X, type LucideIcon } from 'lucide-react'
import { useCallback, useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type CSSProperties, type HTMLAttributes, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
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
  tooltip?: string
}

export function Button({ className, variant = 'secondary', size = 'md', loading, tooltip, children, disabled, type = 'button', ...props }: ButtonProps) {
  return (
    <button type={type} className={cn('button', `button-${variant}`, `button-${size}`, className)} data-tooltip={tooltip} disabled={disabled || loading} {...props}>
      {loading ? <LoaderCircle size={16} className="animate-spin" aria-hidden="true" /> : children}
    </button>
  )
}

export function PdfDownloadButton({
  children = 'Download PDF',
  variant = 'primary',
  loading,
  ...props
}: ButtonProps) {
  const loadingLabel = typeof children === 'string'
    ? `Preparing ${children}`
    : 'Preparing PDF download'

  return (
    <Button
      variant={variant}
      loading={loading}
      aria-label={loading ? loadingLabel : undefined}
      aria-busy={loading || undefined}
      {...props}
    >
      <Download size={15} aria-hidden="true" />
      {children}
    </Button>
  )
}

export function StatusPill({ children, tone }: { children: ReactNode; tone?: Tone }) {
  const label = typeof children === 'string' ? children : ''
  const selectedTone = tone ?? getStatusTone(label)
  return <span className={cn('status-pill', toneClass[selectedTone])}>{children}</span>
}

interface AvatarProps {
  initials?: string
  name?: string
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl'
  tone?: Tone
  className?: string
  label?: string
}

function safeAvatarInitials(initials?: string, name?: string) {
  const source=(initials?.trim()||name?.trim()||'')
  const words=source.split(/\s+/).filter(Boolean)
  const value=words.length>1 ? `${words[0][0]}${words[1][0]}` : source.slice(0,2)
  return value.replace(/[^\p{L}\p{N}]/gu,'').toLocaleUpperCase().slice(0,2)||'•'
}

export function Avatar({ initials, name, size = 'md', tone = 'blue', className, label }: AvatarProps) {
  const value=safeAvatarInitials(initials,name)
  return <span className={cn('avatar', `avatar-${size}`, toneClass[tone], className)} role={label?'img':undefined} aria-label={label} aria-hidden={label?undefined:true}>{value}</span>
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

export function WorkspaceSpotlight({
  icon,
  eyebrow,
  title,
  description,
  badges = [],
  guidance = [],
  tone = 'teal',
  className,
}: {
  icon: ReactNode
  eyebrow: string
  title: string
  description: string
  badges?: string[]
  guidance?: string[]
  tone?: 'teal' | 'blue' | 'amber' | 'violet'
  className?: string
}) {
  const titleId = useId()

  return (
    <div className={cn('workspace-spotlight-group', className)}>
      <section className={cn('workspace-spotlight', `workspace-spotlight-${tone}`)} aria-labelledby={titleId}>
        <div className="workspace-spotlight-icon" aria-hidden="true">{icon}</div>
        <div className="workspace-spotlight-copy">
          <span>{eyebrow}</span>
          <h2 id={titleId}>{title}</h2>
          <p>{description}</p>
        </div>
        {badges.length > 0 && (
          <div className="workspace-spotlight-badges" aria-label="Workspace highlights">
            {badges.map((badge) => <span key={badge}>{badge}</span>)}
          </div>
        )}
      </section>
      {guidance.length > 0 && (
        <div className="workspace-spotlight-guidance" aria-label="Workspace guidance">
          {guidance.map((item) => <span key={item}>{item}</span>)}
        </div>
      )}
    </div>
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

export function ReadOnlyValue({ value, empty = 'Not supplied', className, id }: { value?: ReactNode; empty?: ReactNode; className?: string; id?: string }) {
  const shown = value === undefined || value === null || value === '' ? empty : value
  return <div id={id} className={cn('readonly-value', className)} data-readonly="true"><span>{shown}</span><small>System value</small></div>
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
    options: ReadonlyArray<FilterOption>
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
          type="search"
          aria-label={searchPlaceholder}
          value={searchValue}
          onChange={(event) => onSearchChange(event.target.value)}
          placeholder={searchPlaceholder}
        />
      </div>
      <div className="refined-filter-selects">
        {selects.map((select) => (
          <div className={cn('refined-filter-control', select.disabled && 'is-readonly')} key={select.label}>
            <span>{select.label}</span>
            <AppSelect
              className="refined-filter-select"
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
            </AppSelect>
          </div>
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

export function Modal({ open, onClose, title, description, children, footer, width = 'md' }: {
  open: boolean
  onClose: () => void
  title: string
  description?: string
  children: ReactNode
  footer?: ReactNode
  width?: 'md' | 'lg'
}) {
  const panelRef = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const descriptionId = useId()

  useEffect(() => {
    if (!open) return
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.requestAnimationFrame(() => panelRef.current?.focus())
    const containFocus = (event: KeyboardEvent) => {
      if (event.key !== 'Tab' || !panelRef.current) return
      const focusable = [...panelRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      )]
      if (!focusable.length) { event.preventDefault(); panelRef.current.focus(); return }
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', containFocus)
    return () => {
      document.removeEventListener('keydown', containFocus)
      document.body.style.overflow = previousOverflow
      previousFocus?.focus()
    }
  }, [open])

  if (!open) return null
  return <div className="overlay modal-center" role="presentation" onKeyDown={(event) => {
    if (event.key === 'Escape') { event.stopPropagation(); onClose() }
  }} onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
    <motion.div ref={panelRef} tabIndex={-1} className={cn('app-modal', width === 'lg' && 'app-modal-lg')}
      initial={{ opacity:0, scale:.98, y:10 }} animate={{ opacity:1, scale:1, y:0 }}
      role="dialog" aria-modal="true" aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}>
      <div className="app-modal-head"><div><span>BiGSAM activity record</span><h2 id={titleId}>{title}</h2>{description && <p id={descriptionId}>{description}</p>}</div><Button size="icon" variant="ghost" onClick={onClose} aria-label="Close dialog"><X size={19}/></Button></div>
      <div className="app-modal-body">{children}</div>
      {footer && <div className="app-modal-footer">{footer}</div>}
    </motion.div>
  </div>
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

export function ConfirmDialog({ open, onClose, onConfirm, title, description, impact, confirmLabel = 'Yes, continue', phrase, reasonField, pending = false }: { open: boolean; onClose: () => void; onConfirm: () => void; title: string; description: string; impact?: string; confirmLabel?: string; phrase?: string; reasonField?: { value: string; onChange: (value: string) => void; label: string; placeholder?: string; required?: boolean; minLength?: number; helperText?: string }; pending?: boolean }) {
  const [value, setValue] = useState('')
  const titleId = useId()
  const descriptionId = useId()
  useEffect(() => { if (!open) setValue('') }, [open])
  if (!open) return null
  const minimumReasonLength = reasonField?.minLength ?? 1
  const reasonAllowed = !reasonField?.required || reasonField.value.trim().length >= minimumReasonLength
  const allowed = (!phrase || value.trim() === phrase) && reasonAllowed
  return <div className="overlay modal-center" role="presentation" onKeyDown={(event) => { if (event.key === 'Escape' && !pending) { event.stopPropagation();onClose() } }} onMouseDown={(event) => event.target === event.currentTarget && !pending && onClose()}><motion.div className="confirm-card" initial={{ opacity:0, scale:.97, y:8 }} animate={{ opacity:1, scale:1, y:0 }} role="alertdialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={descriptionId} aria-busy={pending}><div className="confirm-icon"><X size={20} /></div><h2 id={titleId}>{title}</h2><p id={descriptionId}>{description}</p>{impact && <div className="confirm-impact"><strong>Check the effect</strong><span>{impact}</span></div>}{reasonField && <div className="confirm-reason"><label className="field-label" htmlFor="confirm-reason">{reasonField.label}{reasonField.required && <span className="field-required"> *</span>}</label><textarea id="confirm-reason" className="field-textarea" value={reasonField.value} onChange={(event) => reasonField.onChange(event.target.value)} placeholder={reasonField.placeholder} autoFocus={!phrase}/>{reasonField.helperText && <small>{reasonField.helperText}</small>}</div>}{phrase && <div className="mt-4 text-left"><label className="field-label" htmlFor="confirm-phrase">Type {phrase} to confirm</label><input id="confirm-phrase" className="field-input" value={value} onChange={(event)=>setValue(event.target.value)} autoComplete="off" autoFocus disabled={pending}/></div>}<div className="mt-5 flex justify-end gap-2"><Button disabled={pending} onClick={onClose}>Go back</Button><Button variant="danger" disabled={!allowed||pending} onClick={() => { if (pending) return; onConfirm(); setValue('') }}>{confirmLabel}</Button></div></motion.div></div>
}

export function SuccessDialog({
  open,
  onClose,
  title,
  description,
  eyebrow = 'Completed successfully',
  reference,
  referenceLabel = 'Reference',
  summary,
  acknowledgeLabel = 'Acknowledge',
  secondaryAction,
}: {
  open: boolean
  onClose: () => void
  title: string
  description: string
  eyebrow?: string
  reference?: string
  referenceLabel?: string
  summary?: string
  acknowledgeLabel?: string
  secondaryAction?: { label: string; onClick: () => void }
}) {
  const titleId = useId()
  const descriptionId = useId()

  if (!open) return null

  return <div className="overlay modal-center" role="presentation" onKeyDown={(event) => { if (event.key === 'Escape') { event.stopPropagation();onClose() } }} onMouseDown={(event) => event.target === event.currentTarget && onClose()}><motion.div className="confirm-card success-card" initial={{ opacity:0, scale:.97, y:8 }} animate={{ opacity:1, scale:1, y:0 }} role="dialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={descriptionId}><div className="success-dialog-icon"><CheckCircle2 size={23} aria-hidden="true" /></div><p className="success-dialog-eyebrow">{eyebrow}</p><h2 id={titleId}>{title}</h2><p id={descriptionId}>{description}</p>{reference && <div className="success-dialog-reference"><span>{referenceLabel}</span><strong>{reference}</strong></div>}{summary && <div className="success-dialog-summary"><strong>Completed action</strong><span>{summary}</span></div>}<div className="mt-5 flex justify-end gap-2">{secondaryAction && <Button onClick={secondaryAction.onClick}>{secondaryAction.label}</Button>}<Button variant="primary" onClick={onClose} autoFocus><CheckCircle2 size={15} aria-hidden="true" />{acknowledgeLabel}</Button></div></motion.div></div>
}

interface DownloadChoice {
  key: string
  label: string
  extension: string
  description: string
  icon: LucideIcon
  loading?: boolean
  disabled?: boolean
  onSelect: () => void
}

const exclusiveMenuEvent = 'bigsam:exclusive-menu-open'
let activeExclusiveMenuId: string | null = null
let activeExclusiveMenuCloser: (() => void) | null = null

function useExclusiveMenu(panelWidth = 286) {
  const id = useId()
  const ref = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [panelStyle, setPanelStyle] = useState<CSSProperties>({ visibility:'hidden' })
  const menuId = `menu-${id.replace(/:/g, '')}`

  const close = useCallback(() => {
    setOpen(false)
    if (activeExclusiveMenuId === id) {
      activeExclusiveMenuId = null
      activeExclusiveMenuCloser = null
    }
  }, [id])

  useEffect(() => {
    const closeOtherMenu = (event: Event) => {
      if ((event as CustomEvent<string>).detail !== id) close()
    }
    const closeOutside = (event: PointerEvent) => {
      const target = event.target as Node
      if (!ref.current?.contains(target) && !panelRef.current?.contains(target)) close()
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close()
    }
    window.addEventListener(exclusiveMenuEvent, closeOtherMenu)
    document.addEventListener('pointerdown', closeOutside)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      window.removeEventListener(exclusiveMenuEvent, closeOtherMenu)
      document.removeEventListener('pointerdown', closeOutside)
      document.removeEventListener('keydown', closeOnEscape)
      if (activeExclusiveMenuId === id) {
        activeExclusiveMenuId = null
        activeExclusiveMenuCloser = null
      }
    }
  }, [close, id])

  useEffect(() => {
    if (!open) return
    let animationFrame = 0
    const placePanel = () => {
      cancelAnimationFrame(animationFrame)
      animationFrame = requestAnimationFrame(() => {
        const trigger = ref.current?.getBoundingClientRect()
        if (!trigger) return
        const viewportPadding = 12
        const gap = 8
        const width = Math.min(panelWidth, window.innerWidth - viewportPadding * 2)
        const measuredHeight = panelRef.current?.offsetHeight ?? 260
        const left = Math.min(
          Math.max(viewportPadding, trigger.right - width),
          window.innerWidth - width - viewportPadding,
        )
        const spaceBelow = window.innerHeight - trigger.bottom - viewportPadding
        const top = spaceBelow >= measuredHeight + gap
          ? trigger.bottom + gap
          : Math.max(viewportPadding, trigger.top - measuredHeight - gap)
        setPanelStyle({ position:'fixed', top, left, width, zIndex:10000, visibility:'visible' })
      })
    }
    placePanel()
    window.addEventListener('resize', placePanel)
    window.addEventListener('scroll', placePanel, { capture:true, passive:true })
    return () => {
      cancelAnimationFrame(animationFrame)
      window.removeEventListener('resize', placePanel)
      window.removeEventListener('scroll', placePanel, { capture:true })
    }
  }, [open, panelWidth])

  const toggle = () => {
    if (open) {
      close()
      return
    }
    if (activeExclusiveMenuId && activeExclusiveMenuId !== id) activeExclusiveMenuCloser?.()
    activeExclusiveMenuId = id
    activeExclusiveMenuCloser = close
    window.dispatchEvent(new CustomEvent(exclusiveMenuEvent, { detail:id }))
    setOpen(true)
  }

  return { open, toggle, close, ref, panelRef, panelStyle, menuId }
}

function ProfessionalDownloadMenu({ choices, id, panelRef, style }: { choices: DownloadChoice[]; id?: string; panelRef?: React.RefObject<HTMLDivElement | null>; style?: CSSProperties }) {
  const panel = <div className="export-menu floating-menu-layer" ref={panelRef} style={style} id={id} role="menu" aria-label="Download format" onPointerDown={(event) => event.stopPropagation()} onClick={(event) => event.stopPropagation()}>
    <div className="export-menu-heading">
      <span>Download file</span>
      <small>Professional Office-ready formats</small>
    </div>
    <div className="export-menu-options">
      {choices.map((choice) => {
        const Icon = choice.icon
        return <button
          type="button"
          role="menuitem"
          key={choice.key}
          disabled={choice.disabled}
          onClick={(event) => {
            event.preventDefault()
            event.stopPropagation()
            choice.onSelect()
          }}
        >
          <span className={`export-format-icon format-${choice.key}`} aria-hidden="true">
            {choice.loading ? <LoaderCircle size={15} className="animate-spin"/> : <Icon size={15}/>}
          </span>
          <span className="export-format-copy">
            <strong>{choice.label}</strong>
            <small>{choice.description}</small>
          </span>
          <span className="export-format-extension">{choice.extension}</span>
        </button>
      })}
    </div>
  </div>
  return typeof document === 'undefined' ? panel : createPortal(panel, document.body)
}

export function ExportMenu({ filename, rows }: { filename: string; rows: Array<Record<string, string | number | boolean | null | undefined>> }) {
  const menu = useExclusiveMenu()
  const { branch, notify } = useApp()
  const [exporting, setExporting] = useState<ExportFormat | null>(null)
  if (branch === 'all') return null
  const scope = branchName(branch).toLowerCase().replace(/\s+/g,'-')
  const scopedFilename = `${filename}-${scope}`
  const formats: Array<{ format: ExportFormat; label: string; extension: string; description: string; icon: LucideIcon }> = [
    { format:'pdf', label:'PDF document', extension:'.pdf', description:'Print-ready and easy to share', icon:FileText },
    { format:'excel', label:'Excel workbook', extension:'.xlsx', description:`Microsoft 365 · ${branchName(branch)}`, icon:FileSpreadsheet },
    { format:'word', label:'Word document', extension:'.docx', description:'Editable Microsoft 365 document', icon:FileText },
  ]
  const runExport = async (item: (typeof formats)[number]) => {
    if (exporting || rows.length === 0) return
    setExporting(item.format)
    try {
      await exportRecords(item.format, scopedFilename, rows, branch)
      menu.close()
      notify({
        title:`${item.label} download started`,
        detail:`${rows.length.toLocaleString()} record${rows.length === 1 ? '' : 's'} prepared for ${branchName(branch)}.`,
        presentation:'toast',
      })
    } catch (error) {
      notify({
        title:'Download could not start',
        detail:error instanceof Error ? error.message : 'The file could not be prepared. Please try again.',
        tone:'danger',
        presentation:'toast',
      })
    } finally {
      setExporting(null)
    }
  }
  const choices = formats.map((item) => ({
    key:item.format,
    label:item.label,
    extension:item.extension,
    description:item.description,
    icon:item.icon,
    loading:exporting === item.format,
    disabled:exporting !== null || rows.length === 0,
    onSelect:() => { void runExport(item) },
  }))
  return <div className="export-wrap" ref={menu.ref}><Button size="sm" onClick={menu.toggle} disabled={rows.length === 0} title={rows.length === 0 ? 'No records are available to download' : undefined} aria-expanded={menu.open} aria-haspopup="menu" aria-controls={menu.menuId} aria-busy={exporting !== null || undefined}><Download size={13} />Download <ChevronDown size={12} /></Button>{menu.open && <ProfessionalDownloadMenu id={menu.menuId} choices={choices} panelRef={menu.panelRef} style={menu.panelStyle}/>}</div>
}

export type OfficeDocumentKind = 'invoice' | 'receipt' | 'quotation'
export type OfficeDocumentFormat = 'pdf' | 'xlsx' | 'docx'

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
  const menu = useExclusiveMenu(230)
  const availableActions = actions.filter((action) => !action.disabled)
  const panel = menu.open ? (
    <div
      className="record-actions-menu floating-menu-layer"
      ref={menu.panelRef}
      style={menu.panelStyle}
      id={menu.menuId}
      role="menu"
      aria-label={label}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
    >
      {availableActions.map((action) => {
        const Icon = action.icon
        return (
          <button
            type="button"
            role="menuitem"
            className={action.tone === 'danger' ? 'danger' : undefined}
            key={action.label}
            onClick={(event) => {
              event.preventDefault()
              event.stopPropagation()
              void action.onSelect()
              // Let the browser finish dispatching the click before a drawer or
              // route transition unmounts this portalled menu.
              window.setTimeout(menu.close, 0)
            }}
          >
            {Icon && <Icon size={14} aria-hidden="true" />}
            <span>{action.label}</span>
          </button>
        )
      })}
    </div>
  ) : null

  return (
    <div className="record-actions" ref={menu.ref} onClick={(event) => event.stopPropagation()}>
      <button
        type="button"
        className="record-actions-trigger"
        aria-label={`${label} menu`}
        aria-expanded={menu.open}
        aria-controls={menu.menuId}
        onClick={menu.toggle}
      >
        <span>{label}</span>
        <MoreHorizontal size={15} aria-hidden="true" />
      </button>
      {panel && (typeof document === 'undefined' ? panel : createPortal(panel, document.body))}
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
  layout = 'stacked',
  tone = 'default',
  className,
}: {
  icon: ReactNode
  title: string
  description: string
  action?: ReactNode
  eyebrow?: string
  compact?: boolean
  layout?: 'stacked' | 'inline'
  tone?: 'default' | 'pickup' | 'meetings' | 'maintenance' | 'calendar'
  className?: string
}) {
  return <section className={cn('empty-state', `empty-state-${tone}`, compact && 'empty-state-compact', layout === 'inline' && 'empty-state-inline', className)} role="status" aria-label={title}>
    <img className="empty-state-watermark" src="/brand/bigsam-logo-transparent.png" alt="" aria-hidden="true" />
    <div className="empty-state-content">
      <div className="empty-state-visual" aria-hidden="true"><span className="empty-state-orbit"/><span className="empty-state-icon">{icon}</span></div>
      <span className="empty-state-eyebrow">{eyebrow}</span>
      <h3>{title}</h3>
      <p>{description}</p>
      {action ? <div className="empty-state-actions">{action}</div> : null}
    </div>
  </section>
}

export function SeeAll({ to, label = 'View all' }: { to: string; label?: string }) {
  return <Link className="text-link" to={to}>{label}<ChevronRight size={15} /></Link>
}

export interface PaginationProps {
  page: number
  pageSize: number
  total: number
  onPageChange: (page: number) => void
  onPageSizeChange: (size: number) => void
  noun?: string
  itemLabel?: string
}

export function Pagination({ page, pageSize, total, onPageChange, onPageSizeChange, noun, itemLabel }: PaginationProps) {
  const resolvedNoun = noun ?? itemLabel ?? 'records'
  const pageCount = Math.max(1, Math.ceil(total / pageSize))
  const safePage = Math.max(1, Math.min(page, pageCount))
  const first = total === 0 ? 0 : (safePage - 1) * pageSize + 1
  const last = Math.min(safePage * pageSize, total)
  const pageNumbers = Array.from({ length:pageCount }, (_, index) => index + 1)
    .filter((value) => value === 1 || value === pageCount || Math.abs(value - safePage) <= 1)

  const summary = total === 0
    ? `Showing 0 of 0 ${resolvedNoun}`
    : `Showing ${first}–${last} of ${total} ${resolvedNoun}`

  return <nav className="pagination" aria-label={`${resolvedNoun} pages`}>
    <span className="pagination-summary">{summary}</span>
    <div className="pagination-controls">
      <div className="pagination-page-size"><span>Rows</span>
        <AppSelect className="pagination-select" value={pageSize} onChange={(event) => onPageSizeChange(Number(event.target.value))} aria-label={`${resolvedNoun} per page`}>
          {[5, 10, 20, 50].map((size) => <option key={size} value={size}>{size}</option>)}
        </AppSelect>
      </div>
      <button className="pagination-button" type="button" onClick={() => onPageChange(Math.max(1, safePage - 1))} disabled={safePage === 1} aria-label="Previous page"><ChevronLeft size={14}/></button>
      {pageNumbers.map((value, index) => {
        const previous = pageNumbers[index - 1]
        return <span className="pagination-number-wrap" key={value}>
          {previous && value - previous > 1 && <span className="pagination-gap">…</span>}
          <button type="button" className={`pagination-button${value === safePage ? ' active':''}`} onClick={() => onPageChange(value)} aria-current={value === safePage ? 'page':undefined}>{value}</button>
        </span>
      })}
      <button className="pagination-button" type="button" onClick={() => onPageChange(Math.min(pageCount, safePage + 1))} disabled={safePage === pageCount} aria-label="Next page"><ChevronRight size={14}/></button>
    </div>
  </nav>
}

/** Shared page-level host that keeps standalone pagination at the content bottom. */
export function PaginationDock(props: PaginationProps) {
  return <div className="pagination-dock surface"><Pagination {...props}/></div>
}

/**
 * Shared full-height host for record lists. It keeps the list or empty state flexible
 * while the common pagination control remains attached to the bottom edge.
 */
export function ListWorkspace({
  children,
  pagination,
  className,
  ariaLabel,
}: {
  children: ReactNode
  pagination: PaginationProps
  className?: string
  ariaLabel?: string
}) {
  return (
    <section className={cn('surface', 'data-card', 'list-workspace', className)} aria-label={ariaLabel}>
      <div className="list-workspace-content">{children}</div>
      <Pagination {...pagination}/>
    </section>
  )
}
