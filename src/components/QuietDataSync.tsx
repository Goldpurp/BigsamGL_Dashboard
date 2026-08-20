import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { useApp } from '../context/AppContext'
import { branchIdFromText } from '../lib/branch-scope'
import { subscribeToBusinessDataChanges } from '../lib/quiet-data-sync'

/** Keeps active screens current without page reloads, overlays or visible loading states. */
export function QuietDataSync() {
  const queryClient = useQueryClient()
  const { branch } = useApp()
  const refreshTimer = useRef<number | null>(null)

  useEffect(() => subscribeToBusinessDataChanges((change) => {
    if (refreshTimer.current) window.clearTimeout(refreshTimer.current)
    const changedBranch = branchIdFromText(change.branch)
    const affectsCurrentHub = change.branch === 'global' || changedBranch === branch

    if (!affectsCurrentHub) {
      // Mark cached screens stale so selecting that hub never reveals an old snapshot.
      void queryClient.invalidateQueries({ refetchType:'none' })
      return
    }

    // A short debounce collapses multi-request transactions into one quiet refresh.
    refreshTimer.current = window.setTimeout(() => {
      if (document.visibilityState === 'visible') {
        void queryClient.invalidateQueries({ refetchType:'active' })
      } else {
        void queryClient.invalidateQueries({ refetchType:'none' })
      }
    }, 650)
  }), [branch, queryClient])

  useEffect(() => () => {
    if (refreshTimer.current) window.clearTimeout(refreshTimer.current)
  }, [])

  return null
}
