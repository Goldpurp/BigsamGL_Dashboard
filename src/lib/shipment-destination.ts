const lagosHubPattern = /lagos(?:\s+warehouse)?\s+collection/i

/** Keeps legacy route records readable while presenting the current hub wording. */
export function destinationHubLabel(value?: string | null) {
  const label = value?.trim() ?? ''
  if (!label) return ''
  if (lagosHubPattern.test(label) || /^lagos hub$/i.test(label)) return 'Lagos Hub'
  return label
}

/** Uses the managed service area only to suggest the required state/province. */
export function suggestedDestinationState(value?: string | null) {
  const label = destinationHubLabel(value).toLowerCase()
  if (/^lagos(?: hub| mainland| island)?$/.test(label)) return 'Lagos'
  if (label === 'manchester') return 'Greater Manchester'
  return ''
}

export function addressWithOptionalCity(address: string, city?: string | null) {
  const cleanAddress = address.trim()
  const cleanCity = city?.trim() ?? ''
  if (!cleanAddress) return cleanCity
  if (!cleanCity || cleanAddress.toLowerCase().includes(cleanCity.toLowerCase())) return cleanAddress
  return `${cleanAddress}, ${cleanCity}`
}
