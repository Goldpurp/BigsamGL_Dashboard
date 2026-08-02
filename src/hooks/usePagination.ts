import { useEffect, useMemo, useState } from 'react'

export function usePagination<T>(items: T[], initialPageSize = 10, resetKey = '') {
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(initialPageSize)
  const pageCount = Math.max(1, Math.ceil(items.length / pageSize))

  useEffect(() => {
    setPage(1)
  }, [pageSize, resetKey])

  useEffect(() => {
    setPage((current) => Math.min(current, pageCount))
  }, [pageCount])

  const pageItems = useMemo(
    () => items.slice((page - 1) * pageSize, page * pageSize),
    [items, page, pageSize],
  )

  return {
    page,
    pageSize,
    pageCount,
    pageItems,
    total: items.length,
    setPage,
    setPageSize,
    onPageChange: setPage,
    onPageSizeChange: setPageSize,
  }
}
