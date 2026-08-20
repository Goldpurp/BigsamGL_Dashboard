import { ExternalLink, LoaderCircle, MapPin } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useApp } from '../context/AppContext'
import { apiClient } from '../lib/api-client'
import { createUuid } from '../lib/uuid'

interface AddressSuggestion {
  placeId: string
  mainText: string
  secondaryText: string
  formattedAddress: string
  provider: 'LocationIQ' | 'Local'
}

interface AddressDetails {
  placeId: string
  formattedAddress: string
  city?: string | null
  region?: string | null
  postalCode?: string | null
  countryCode?: string | null
  latitude?: number | null
  longitude?: number | null
  mapUrl?: string | null
  provider: 'LocationIQ' | 'Local'
}

interface AddressAutocompleteProps {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  onCityChange?: (value: string) => void
  countryCodes?: string[]
  placeholder?: string
  helpText?: string
  required?: boolean
  className?: string
}

const noCountryCodes: string[] = []

function osmMapUrl(latitude: number, longitude: number) {
  const margin = 0.012
  const bbox = [
    longitude - margin,
    latitude - margin,
    longitude + margin,
    latitude + margin,
  ].join(',')
  return `https://www.openstreetmap.org/export/embed.html?bbox=${encodeURIComponent(bbox)}&layer=mapnik&marker=${encodeURIComponent(`${latitude},${longitude}`)}`
}

export function AddressAutocomplete({
  id,
  label,
  value,
  onChange,
  onCityChange,
  countryCodes = noCountryCodes,
  placeholder = 'Start typing the street, building or postcode',
  helpText = 'Suggestions appear after three characters; you can keep a manually entered address.',
  required = false,
  className = '',
}: AddressAutocompleteProps) {
  const { notify } = useApp()
  const [suggestions, setSuggestions] = useState<AddressSuggestion[]>([])
  const [details, setDetails] = useState<AddressDetails | null>(null)
  const [loading, setLoading] = useState(false)
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const [message, setMessage] = useState('')
  const [sessionToken, setSessionToken] = useState(createUuid)
  const selectedText = useRef('')
  const countryKey = countryCodes.map((code) =>
    code.trim().toUpperCase()).filter((code) => code.length === 2).sort().join(',')

  useEffect(() => {
    const input = value.trim()
    if (!input) {
      setSuggestions([])
      setDetails(null)
      setOpen(false)
      setMessage('')
      selectedText.current = ''
      return
    }
    if (input.length < 3 || selectedText.current === value) {
      setSuggestions([])
      setOpen(false)
      return
    }

    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      setLoading(true)
      setMessage('')
      apiClient.request<AddressSuggestion[]>('/api/locations/address-suggestions', {
        method:'POST',
        signal:controller.signal,
        body:JSON.stringify({
          input,
          countryCodes:countryKey ? countryKey.split(',') : [],
          sessionToken,
          limit:5,
        }),
      }).then((result) => {
        setSuggestions(result)
        setActiveIndex(0)
        setOpen(result.length > 0)
        setMessage(result.every((item) => item.provider === 'Local')
          ? 'Manual address mode is active. Choose “Use entered address”; live LocationIQ search requires the server access token.'
          : '')
      }).catch((error: unknown) => {
        if (error instanceof DOMException && error.name === 'AbortError') return
        setSuggestions([])
        setOpen(false)
        setMessage('Live suggestions are unavailable. You can still enter the full address manually.')
      }).finally(() => setLoading(false))
    }, 650)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [countryKey, sessionToken, value])

  const selectSuggestion = async (suggestion: AddressSuggestion) => {
    const activeSession = sessionToken
    selectedText.current = suggestion.formattedAddress
    onChange(suggestion.formattedAddress)
    setSuggestions([])
    setOpen(false)
    setMessage('')
    setLoading(true)
    try {
      const resolved = await apiClient.request<AddressDetails>('/api/locations/address-details', {
        method:'POST',
        body:JSON.stringify({ placeId:suggestion.placeId, sessionToken:activeSession }),
      })
      selectedText.current = resolved.formattedAddress
      onChange(resolved.formattedAddress)
      if (resolved.city && onCityChange) onCityChange(resolved.city)
      setDetails(resolved)
    } catch (error) {
      setDetails({
        placeId:suggestion.placeId,
        formattedAddress:suggestion.formattedAddress,
        provider:suggestion.provider,
        mapUrl:`https://www.openstreetmap.org/search?query=${encodeURIComponent(suggestion.formattedAddress)}`,
      })
      setMessage('The address was kept, but its map details could not be loaded.')
      notify({
        title:'Map details could not be loaded',
        detail:error instanceof Error ? error.message : 'The typed address was kept. Check it before saving.',
        tone:'danger',
      })
    } finally {
      setLoading(false)
      setSessionToken(createUuid())
    }
  }

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open || suggestions.length === 0) return
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActiveIndex((current) => (current + 1) % suggestions.length)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActiveIndex((current) => (current - 1 + suggestions.length) % suggestions.length)
    } else if (event.key === 'Enter') {
      event.preventDefault()
      void selectSuggestion(suggestions[activeIndex])
    } else if (event.key === 'Escape') {
      setOpen(false)
    }
  }

  const embedUrl = details?.latitude != null && details.longitude != null
      ? osmMapUrl(details.latitude, details.longitude)
      : ''
  const listboxId = `${id}-suggestions`
  const activeOptionId = open && suggestions[activeIndex]
    ? `${id}-suggestion-${activeIndex}` : undefined
  const hasLocationIqSuggestions = suggestions.some((item) => item.provider === 'LocationIQ')
  const typedMapUrl = value.trim().length >= 3
    ? `https://www.openstreetmap.org/search?query=${encodeURIComponent(value.trim())}`
    : ''

  return (
    <div className={`address-autocomplete ${className}`.trim()}>
      <label className="field-label" htmlFor={id}>
        {label}{required && <span className="field-required"> *</span>}
      </label>
      <div className="address-autocomplete-input">
        <MapPin size={15}/>
        <input
          id={id}
          className="field-input"
          value={value}
          onChange={(event) => {
            selectedText.current = ''
            setDetails(null)
            setOpen(true)
            onChange(event.target.value)
          }}
          onFocus={() => suggestions.length > 0 && setOpen(true)}
          onBlur={() => window.setTimeout(() => setOpen(false), 120)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          required={required}
          autoComplete="off"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-activedescendant={activeOptionId}
        />
        {loading ? <span className="address-autocomplete-spinner"><LoaderCircle size={15}/></span> : null}
      </div>
      {open && suggestions.length > 0 && (
        <div id={listboxId} className="address-suggestion-list" role="listbox">
          {suggestions.map((suggestion, index) => (
            <button
              id={`${id}-suggestion-${index}`}
              key={suggestion.placeId}
              type="button"
              role="option"
              aria-selected={index === activeIndex}
              className={index === activeIndex ? 'active' : ''}
              onMouseDown={(event) => event.preventDefault()}
              onMouseEnter={() => setActiveIndex(index)}
              onClick={() => void selectSuggestion(suggestion)}
            >
              <MapPin size={14}/>
              <span><strong>{suggestion.mainText}</strong><small>{suggestion.secondaryText}</small></span>
            </button>
          ))}
          {hasLocationIqSuggestions && (
            <div className="address-provider">
              <a href="https://locationiq.com" target="_blank" rel="noreferrer">
                Search by LocationIQ.com
              </a>
            </div>
          )}
        </div>
      )}
      <small className={message ? 'field-help field-error' : 'field-help'}>
        {message || helpText}
        {typedMapUrl && !details && (
          <> <a href={typedMapUrl} target="_blank" rel="noreferrer">
            Check this address on the map <ExternalLink size={11}/>
          </a></>
        )}
      </small>
      {details && (
        <div className="address-map-card">
          {embedUrl && (
            <iframe
              title={`Map for ${details.formattedAddress}`}
              src={embedUrl}
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
            />
          )}
          <div>
            <MapPin size={15}/>
            <span>
              <strong>Selected address</strong>
              <small>{details.formattedAddress}</small>
            </span>
            {details.mapUrl && (
              <a href={details.mapUrl} target="_blank" rel="noreferrer">
                Open map <ExternalLink size={12}/>
              </a>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
