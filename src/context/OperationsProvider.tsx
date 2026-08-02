import type { ReactNode } from 'react'
import { LiveOperationsProvider } from './LiveOperationsContext'

export function OperationsProvider({ children }: { children: ReactNode }) {
  return <LiveOperationsProvider>{children}</LiveOperationsProvider>
}

export { useOperations } from './OperationsContext'
