import { apiClient } from './api-client'
import type { ExchangeRateSnapshot } from '../types'

export const MSC_CONTAINER_NUMBER_PATTERN = /^[A-Z]{4}\d{7}$/
export const usesLiveIntegrations = true

export function isValidMscContainerNumber(reference: string) {
  return MSC_CONTAINER_NUMBER_PATTERN.test(reference.trim().toUpperCase().replace(/\s+/g, ''))
}

export function fetchExchangeRates(): Promise<ExchangeRateSnapshot> {
  return apiClient.request<ExchangeRateSnapshot>(
    '/api/integrations/exchange-rates/latest?baseCurrency=GBP',
  )
}
