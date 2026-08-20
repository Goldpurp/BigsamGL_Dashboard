import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { EmptyState, Pagination, type PaginationProps } from './ui'

export type ScheduleWorkspaceTone = 'pickup' | 'meetings' | 'maintenance'

export function ScheduleWorkspace({
  tone,
  icon: Icon,
  title,
  description,
  count,
  countLabel,
  controls,
  pagination,
  aside,
  children,
}: {
  tone: ScheduleWorkspaceTone
  icon: LucideIcon
  title: string
  description: string
  count: number
  countLabel: string
  controls: ReactNode
  pagination?: PaginationProps
  aside?: ReactNode
  children: ReactNode
}) {
  return (
    <section className={`schedule-workspace schedule-workspace-${tone}${aside ? ' schedule-workspace-has-aside' : ''}`}>
      <header className="schedule-workspace-head">
        <span className="schedule-workspace-icon" aria-hidden="true"><Icon size={18} /></span>
        <div>
          <h2>{title}</h2>
          <p>{description}</p>
        </div>
        <span className="schedule-workspace-count">
          <strong>{count}</strong>
          <small>{countLabel}</small>
        </span>
      </header>
      <div className="schedule-workspace-controls">{controls}</div>
      <div className="schedule-workspace-layout">
        <div className="schedule-workspace-body">
          <div className="schedule-workspace-content">{children}</div>
          {pagination && <Pagination {...pagination} />}
        </div>
        {aside && <aside className="schedule-workspace-aside" aria-label={`${title} summary`}>{aside}</aside>}
      </div>
    </section>
  )
}

export function ScheduleWorkspaceEmpty({
  tone,
  icon: Icon,
  eyebrow,
  title,
  description,
  action,
}: {
  tone: ScheduleWorkspaceTone
  icon: LucideIcon
  eyebrow: string
  title: string
  description: string
  action?: ReactNode
}) {
  return <EmptyState
    className="schedule-workspace-empty"
    tone={tone}
    icon={<Icon size={22}/>} eyebrow={eyebrow} title={title} description={description} action={action}
  />
}
