import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { CalendarDays } from 'lucide-react'
import { ScheduleWorkspace } from '../components/ScheduleWorkspace'
import { Pagination } from '../components/ui'

describe('shared pagination', () => {
  it('renders the complete footer when the list is empty', () => {
    const markup = renderToStaticMarkup(
      <Pagination
        page={1}
        pageSize={10}
        total={0}
        noun="meetings"
        onPageChange={vi.fn()}
        onPageSizeChange={vi.fn()}
      />,
    )

    expect(markup).toContain('Showing 0 of 0 meetings')
    expect(markup).toContain('aria-label="meetings per page"')
    expect(markup).toContain('aria-label="Previous page"')
    expect(markup).toContain('aria-label="Next page"')
    expect(markup).toContain('aria-current="page"')
  })

  it('shows the correct range for a populated page', () => {
    const markup = renderToStaticMarkup(
      <Pagination
        page={2}
        pageSize={10}
        total={24}
        noun="meetings"
        onPageChange={vi.fn()}
        onPageSizeChange={vi.fn()}
      />,
    )

    expect(markup).toContain('Showing 11–20 of 24 meetings')
  })

  it('keeps a focused schedule list, summary and footer in one shared workspace', () => {
    const markup = renderToStaticMarkup(
      <ScheduleWorkspace
        tone="meetings"
        icon={CalendarDays}
        title="Meeting list"
        description="Leadership meetings"
        count={0}
        countLabel="meetings"
        controls={<label>Search<input /></label>}
        aside={<section>Schedule overview</section>}
        pagination={{
          page:1,
          pageSize:10,
          total:0,
          noun:'meetings',
          onPageChange:vi.fn(),
          onPageSizeChange:vi.fn(),
        }}
      >
        <p>No meetings yet</p>
      </ScheduleWorkspace>,
    )

    expect(markup).toContain('schedule-workspace-has-aside')
    expect(markup).toContain('Meeting list summary')
    expect(markup).toContain('Schedule overview')
    expect(markup).toContain('Showing 0 of 0 meetings')
  })
})
