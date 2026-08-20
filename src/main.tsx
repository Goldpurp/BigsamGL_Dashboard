import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter } from 'react-router-dom'
import { AppProvider } from './context/AppContext'
import { AuthProvider } from './context/AuthContext'
import { ExchangeRateProvider } from './context/ExchangeRateContext'
import { OperationsProvider } from './context/OperationsProvider'
import { BusinessOperationsProvider } from './context/BusinessOperationsProvider'
import App from './App'
import { AppErrorBoundary } from './components/AppErrorBoundary'
import { QuietDataSync } from './components/QuietDataSync'
import { QUIET_DATA_REFRESH_INTERVAL_MS } from './lib/quiet-data-sync'
import './index.css'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 5 * 60_000,
      retry: (failureCount, error) => {
        const status = (error as { problem?: { status?: number } })?.problem?.status
        return !status || (status >= 500 && failureCount < 2)
      },
      refetchInterval: QUIET_DATA_REFRESH_INTERVAL_MS,
      refetchIntervalInBackground: false,
      refetchOnWindowFocus: true,
      refetchOnReconnect: true,
    },
    mutations: { retry: false },
  },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthProvider>
          <AppProvider>
            <QuietDataSync/>
            <ExchangeRateProvider>
              <OperationsProvider>
                <BusinessOperationsProvider>
                  <AppErrorBoundary><App /></AppErrorBoundary>
                </BusinessOperationsProvider>
              </OperationsProvider>
            </ExchangeRateProvider>
          </AppProvider>
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
)
