import {
  Box,
  CircleAlert,
  Container,
  Edit3,
  ExternalLink,
  Filter,
  Globe2,
  Info,
  Plane,
  Plus,
  Search,
  ShieldCheck,
  Ship,
  Tags,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Button, Card, ConfirmDialog, Drawer, EmptyState, ExportMenu, PageHeader, Pagination, StatusPill } from '../components/ui'
import { useApp } from '../context/AppContext'
import { useAuth } from '../context/AuthContext'
import { useOperations } from '../context/OperationsContext'
import type { ServiceRouteOption } from '../data/service-routes'
import { usePagination } from '../hooks/usePagination'
import { money } from '../lib/format'
import { countryNameFromCode, serviceRouteCountryLabel } from '../lib/manifest-corridor'
import type {
  Currency,
  ServicePriceCategory,
  ServicePriceItem,
  ServicePriceKind,
  ServicePriceMethod,
} from '../types'

const publishedCategories: ServicePriceCategory[] = [
  'UK to Nigeria · Air',
  'UK to Nigeria · Sea',
  'Nigeria to UK/World · Air',
  'Pallet & Container',
  'B2B & Custom',
  'Logistics add-ons',
]
const branches: ServicePriceItem['branch'][] = ['All branches', 'Manchester', 'Lagos', 'Guangzhou']
const methods: ServicePriceMethod[] = ['Air', 'Sea', 'Road', 'Other']
const priceKinds: ServicePriceKind[] = ['Fixed', 'From', 'Range']
const newCategoryValue = '__new_category__'

function routeCategoryLabel(route: ServiceRouteOption) {
  return `${serviceRouteCountryLabel(route)} · ${route.mode}`
}

function countryRouteForPrice(branch: ServicePriceItem['branch'], destinationCodes: string) {
  const origin = branch === 'Manchester' ? 'GB' : branch === 'Lagos' ? 'NG' :
    branch === 'Guangzhou' ? 'CN' : ''
  const destinations = destinationCodes.split(',').map((value) => value.trim().toUpperCase())
    .filter(Boolean).map(countryNameFromCode)
  return origin && destinations.length
    ? `${countryNameFromCode(origin)} → ${destinations.join(' / ')}`
    : ''
}

function branchFromRouteOrigin(origin: ServiceRouteOption['origin']): ServicePriceItem['branch'] {
  if (origin === 'lagos') return 'Lagos'
  if (origin === 'guangzhou') return 'Guangzhou'
  return 'Manchester'
}

function normalise(value: string) {
  return value.toLowerCase().replace(/united kingdom/g, 'uk').replace(/nigerian/g, 'nigeria')
}

function matchesRouteCategory(item: ServicePriceItem, categoryName: string,
  routeCategoryTabs: Array<{ label:string; mode:'Air' | 'Sea'; branch:ServicePriceItem['branch']; destination:string }>) {
  const tab = routeCategoryTabs.find((value) => value.label === categoryName)
  if (!tab) return false
  if (item.method !== tab.mode) return false
  if (item.branch !== tab.branch && item.branch !== 'All branches') return false
  const routeText = normalise(`${item.route ?? ''} ${item.name} ${item.description}`)
  const routeWords = tab.destination
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 2 && !['cargo', 'receiver', 'city', 'standard'].includes(word))
  return routeWords.some((word) => routeText.includes(word)) || item.category === categoryName
}

function matchesPriceCategory(item: ServicePriceItem, categoryName: string,
  routeCategoryTabs: Array<{ label:string; mode:'Air' | 'Sea'; branch:ServicePriceItem['branch']; destination:string }>) {
  return categoryName === 'All' || item.category === categoryName ||
    matchesRouteCategory(item, categoryName, routeCategoryTabs)
}

function categoryIcon(category: string) {
  if (category.includes('Air')) return Plane
  if (category.includes('Sea')) return Ship
  if (category.includes('Pallet') || category.includes('Container')) return Container
  if (category.includes('B2B') || category.includes('Custom')) return Globe2
  return Box
}

function priceLabel(item: ServicePriceItem) {
  const base = money(item.price, item.currency)
  if (item.priceKind === 'Range' && item.upperPrice) return `${base} – ${money(item.upperPrice, item.currency)}`
  if (item.priceKind === 'From') return `From ${base}`
  return base
}

interface PriceDrawerProps {
  item: ServicePriceItem | 'new' | null
  categories: ServicePriceCategory[]
  createCategory?: boolean
  onClose: () => void
  skipConfirmation?: boolean
  onSaved?: () => void
}

function PriceDrawer({ item, categories, createCategory = false, onClose, skipConfirmation = false, onSaved }: PriceDrawerProps) {
  const { servicePriceItems, saveServicePrice } = useOperations()
  const { user } = useAuth()
  const { notify } = useApp()
  const [name, setName] = useState('')
  const [serviceCode, setServiceCode] = useState('')
  const [code, setCode] = useState('')
  const [categoryChoice, setCategoryChoice] = useState<ServicePriceCategory>(publishedCategories[0])
  const [newCategory, setNewCategory] = useState('')
  const [group, setGroup] = useState('')
  const [description, setDescription] = useState('')
  const [route, setRoute] = useState('')
  const [destinationCountryCodes, setDestinationCountryCodes] = useState('')
  const [destinationZone, setDestinationZone] = useState('')
  const [method, setMethod] = useState<ServicePriceMethod>('Air')
  const [priceKind, setPriceKind] = useState<ServicePriceKind>('Fixed')
  const [price, setPrice] = useState('')
  const [upperPrice, setUpperPrice] = useState('')
  const [currency, setCurrency] = useState<Currency>('GBP')
  const [branch, setBranch] = useState<ServicePriceItem['branch']>('Manchester')
  const [unit, setUnit] = useState('kg')
  const [minimumCharge, setMinimumCharge] = useState('')
  const [handlingFee, setHandlingFee] = useState('')
  const [documentationFee, setDocumentationFee] = useState('')
  const [minimumQuantity, setMinimumQuantity] = useState('')
  const [maximumQuantity, setMaximumQuantity] = useState('')
  const [schedule, setSchedule] = useState('')
  const [deliveryTime, setDeliveryTime] = useState('')
  const [taxIncluded, setTaxIncluded] = useState(false)
  const [isPublic, setIsPublic] = useState(true)
  const [displayOrder, setDisplayOrder] = useState('0')
  const [confirm, setConfirm] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!item) return
    if (item === 'new') {
      setName('')
      setServiceCode('')
      setCode('')
      setCategoryChoice(createCategory ? newCategoryValue : publishedCategories[0])
      setNewCategory('')
      setGroup('')
      setDescription('')
      setRoute('')
      setDestinationCountryCodes('')
      setDestinationZone('')
      setMethod('Air')
      setPriceKind('Fixed')
      setPrice('')
      setUpperPrice('')
      setCurrency('GBP')
      setBranch('Manchester')
      setUnit('kg')
      setMinimumCharge('')
      setHandlingFee('')
      setDocumentationFee('')
      setMinimumQuantity('')
      setMaximumQuantity('')
      setSchedule('')
      setDeliveryTime('')
      setTaxIncluded(false)
      setIsPublic(true)
      setDisplayOrder('0')
      return
    }
    setName(item.name)
    setServiceCode(item.serviceCode ?? item.code)
    setCode(item.code)
    setCategoryChoice(item.category)
    setNewCategory('')
    setGroup(item.group ?? '')
    setDescription(item.description)
    setRoute(item.route ?? '')
    setDestinationCountryCodes(item.destinationCountryCodes ?? '')
    setDestinationZone(item.destinationZone ?? '')
    setMethod(item.method ?? 'Other')
    setPriceKind(item.priceKind ?? 'Fixed')
    setPrice(item.price ? String(item.price) : '')
    setUpperPrice(item.upperPrice ? String(item.upperPrice) : '')
    setCurrency(item.currency)
    setBranch(item.branch)
    setUnit(item.unit)
    setMinimumCharge(item.minimumCharge ?? '')
    setHandlingFee(item.handlingFee ? String(item.handlingFee) : '')
    setDocumentationFee(item.documentationFee ? String(item.documentationFee) : '')
    setMinimumQuantity(item.minimumQuantity != null ? String(item.minimumQuantity) : '')
    setMaximumQuantity(item.maximumQuantity != null ? String(item.maximumQuantity) : '')
    setSchedule(item.schedule ?? '')
    setDeliveryTime(item.deliveryTime ?? '')
    setTaxIncluded(item.taxIncluded)
    setIsPublic(item.isPublic ?? true)
    setDisplayOrder(String(item.displayOrder ?? 0))
  }, [createCategory, item])

  if (!item) return null
  const existing = item === 'new' ? undefined : item
  const finalCategory = categoryChoice === newCategoryValue ? newCategory.trim() : categoryChoice
  const countryRoute = countryRouteForPrice(branch, destinationCountryCodes)
  const savedRoute = method === 'Air' || method === 'Sea' ? countryRoute : route.trim()
  const duplicate = servicePriceItems.find(
    (value) =>
      value.id !== existing?.id &&
      (value.code.toLowerCase() === code.trim().toLowerCase() ||
        value.name.toLowerCase() === name.trim().toLowerCase()) &&
      value.branch === branch,
  )
  const numericPrice = Number(price)
  const numericUpperPrice = Number(upperPrice)
  const errors = [
    !finalCategory && 'Choose or name a category.',
    name.trim().length < 3 && 'Enter the price item or service name.',
    serviceCode.trim().length < 3 && 'Enter a service code to group this price with one cargo service.',
    code.trim().length < 3 && 'Enter a short code with at least 3 characters.',
    !group.trim() && 'Enter a group so similar prices stay together.',
    !savedRoute && 'Choose the destination country for this route.',
    !destinationCountryCodes.trim() && 'Enter at least one destination country code.',
    !destinationZone.trim() && 'Enter the customer-facing destination area.',
    numericPrice <= 0 && 'Enter a price greater than zero.',
    priceKind === 'Range' && numericUpperPrice < numericPrice && 'The highest price must be the same as or higher than the starting price.',
    unit.trim().length < 3 && 'Explain how the price is charged.',
    minimumQuantity && Number(minimumQuantity) < 0 && 'Minimum quantity cannot be negative.',
    maximumQuantity && Number(maximumQuantity) < Number(minimumQuantity || 0) &&
      'Maximum quantity cannot be below the minimum.',
    description.trim().length < 6 && 'Add a short, clear description.',
    duplicate && `A matching price already exists for ${branch}.`,
  ].filter(Boolean) as string[]
  const valid = errors.length === 0

  const chooseBranch = (value: ServicePriceItem['branch']) => {
    setBranch(value)
    if (value === 'Manchester') setCurrency('GBP')
    if (value === 'Lagos') setCurrency('NGN')
    if (value === 'Guangzhou') setCurrency('USD')
  }

  const save = async () => {
    const number =
      servicePriceItems.reduce((max, value) => Math.max(max, Number(value.id.replace(/\D/g, '')) || 0), 0) + 1
    const saved: ServicePriceItem = {
      ...existing,
      id: existing?.id ?? `SPR-${String(number).padStart(3, '0')}`,
      name: name.trim(),
      serviceCode: serviceCode.trim().toUpperCase(),
      code: code.trim().toUpperCase(),
      category: finalCategory,
      group: group.trim(),
      description: description.trim(),
      route: savedRoute,
      destinationCountryCodes: destinationCountryCodes
        .split(',')
        .map((value) => value.trim().toUpperCase())
        .filter(Boolean)
        .join(','),
      destinationZone: destinationZone.trim(),
      method,
      priceKind,
      price: numericPrice,
      upperPrice: priceKind === 'Range' ? numericUpperPrice : undefined,
      currency,
      branch,
      unit: unit.trim(),
      minimumCharge: method === 'Sea' ? undefined : minimumCharge.trim() || undefined,
      handlingFee: method === 'Sea' ? undefined : handlingFee ? Number(handlingFee) : undefined,
      documentationFee: method === 'Sea' ? undefined : documentationFee ? Number(documentationFee) : undefined,
      minimumQuantity: minimumQuantity ? Number(minimumQuantity) : undefined,
      maximumQuantity: maximumQuantity ? Number(maximumQuantity) : undefined,
      handlingFeeCurrency: method !== 'Sea' && handlingFee ? currency : undefined,
      schedule: schedule.trim() || undefined,
      deliveryTime: deliveryTime.trim() || undefined,
      source: existing?.source ?? 'Staff',
      isPublic,
      displayOrder:Math.max(0, Number(displayOrder) || 0),
      taxIncluded,
      status: existing?.status ?? 'Active',
      updatedAt: '19 Jul 2026 · just now',
      updatedBy: user?.fullName ?? 'Sales manager',
    }
    try {
      setSaving(true)
      await saveServicePrice(saved)
      setConfirm(false)
      onSaved?.()
      notify({
        title: existing ? 'Shipping price updated' : 'Shipping price added',
        detail: skipConfirmation ? `${saved.category} · saved in fast editing mode.` : `${saved.category} · ${priceLabel(saved)} ${saved.unit}`,
      })
      onClose()
    } catch {
      notify({
        title: 'Shipping price was not saved',
        detail: 'The record may have changed since it was opened. Refresh the price list and try again.',
        tone: 'warning',
      })
    } finally {
      setSaving(false)
    }
  }
  const requestSave = () => {
    if (skipConfirmation) {
      void save()
      return
    }
    setConfirm(true)
  }

  return (
    <>
      <Drawer
        open
        onClose={onClose}
        title={existing ? 'Edit shipping price' : createCategory ? 'Create a price list' : 'Add shipping price'}
        description="Keep routes, charges and special conditions clear"
        width="xl"
        footer={
          <>
            <Button onClick={onClose} disabled={saving}>Cancel</Button>
            <Button variant="primary" disabled={!valid || saving} onClick={requestSave}>
              <ShieldCheck size={15} />
              {saving ? 'Saving…' : skipConfirmation ? 'Save price' : 'Review price'}
            </Button>
          </>
        }
      >
        <div className="form-section">
          <div className="pricing-form-note">
            <Info size={17} />
            <div>
              <strong>Required fields are marked with *</strong>
              <span>Use an approved fixed, “from”, or range price. Apply authorised discounts on the quotation or invoice.</span>
            </div>
          </div>
          <div className="form-grid">
            <div>
              <label className="field-label" htmlFor="price-category">
                Category <span className="field-required">*</span>
              </label>
              <select
                id="price-category"
                className="field-select"
                value={categoryChoice}
                onChange={(event) => setCategoryChoice(event.target.value)}
              >
                {categories.map((value) => (
                  <option key={value}>{value}</option>
                ))}
                <option value={newCategoryValue}>Create a new category…</option>
              </select>
            </div>
            {categoryChoice === newCategoryValue && (
              <div>
                <label className="field-label" htmlFor="new-price-category">
                  New category name <span className="field-required">*</span>
                </label>
                <input
                  id="new-price-category"
                  className="field-input"
                  value={newCategory}
                  onChange={(event) => setNewCategory(event.target.value)}
                  placeholder="e.g. China to Canada · Air"
                  autoFocus
                />
              </div>
            )}
            <div>
              <label className="field-label" htmlFor="price-group">
                Group <span className="field-required">*</span>
              </label>
              <input
                id="price-group"
                className="field-input"
                value={group}
                onChange={(event) => setGroup(event.target.value)}
                placeholder="e.g. Box shipping"
              />
            </div>
            <div>
              <label className="field-label" htmlFor="price-service-code">
                Cargo service code <span className="field-required">*</span>
              </label>
              <input
                id="price-service-code"
                className="field-input"
                value={serviceCode}
                onChange={(event) => setServiceCode(event.target.value.toUpperCase())}
                placeholder="e.g. UK-NG-AIR-MAINLAND"
              />
            </div>
            <div>
              <label className="field-label" htmlFor="price-name">
                Price item or service <span className="field-required">*</span>
              </label>
              <input
                id="price-name"
                className="field-input"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="e.g. Small sea box"
              />
            </div>
            <div>
              <label className="field-label" htmlFor="price-code">
                Short code <span className="field-required">*</span>
              </label>
              <input
                id="price-code"
                className="field-input"
                value={code}
                onChange={(event) => setCode(event.target.value)}
                placeholder="e.g. UKNG-SEA-BOX-S"
              />
            </div>
            <div>
              <label className="field-label" htmlFor="price-route">
                {method === 'Air' || method === 'Sea' ? 'Country route':'Service area'} <span className="field-required">*</span>
              </label>
              <input
                id="price-route"
                className="field-input"
                value={method === 'Air' || method === 'Sea' ? countryRoute : route}
                onChange={(event) => setRoute(event.target.value)}
                placeholder={method === 'Air' || method === 'Sea'
                  ? 'Choose the destination country code below'
                  : 'e.g. All hubs or Lagos delivery area'}
                readOnly={method === 'Air' || method === 'Sea'}
              />
              <small className="field-help">{method === 'Air' || method === 'Sea'
                ? 'The route is generated from countries only. Set the city or zone separately.'
                : 'Use this only for a local or non-freight service.'}</small>
            </div>
            <div>
              <label className="field-label" htmlFor="price-destination-countries">
                Destination country codes <span className="field-required">*</span>
              </label>
              <input
                id="price-destination-countries"
                className="field-input"
                value={destinationCountryCodes}
                onChange={(event) => setDestinationCountryCodes(event.target.value)}
                placeholder="NG or US,CA"
              />
            </div>
            <div>
              <label className="field-label" htmlFor="price-destination-zone">
                Destination location or price zone <span className="field-required">*</span>
              </label>
              <input
                id="price-destination-zone"
                className="field-input"
                value={destinationZone}
                onChange={(event) => setDestinationZone(event.target.value)}
                placeholder="Lagos Mainland, Manchester, Abuja or receiver city"
              />
            </div>
            <div>
              <label className="field-label" htmlFor="price-method">
                Shipping method <span className="field-required">*</span>
              </label>
              <select
                id="price-method"
                className="field-select"
                value={method}
                onChange={(event) => {
                  const next = event.target.value as ServicePriceMethod
                  setMethod(next)
                  if (next === 'Sea') {
                    setHandlingFee('')
                    setDocumentationFee('')
                    setMinimumCharge('')
                  }
                }}
              >
                {methods.map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="field-label" htmlFor="price-kind">
                Price type <span className="field-required">*</span>
              </label>
              <select
                id="price-kind"
                className="field-select"
                value={priceKind}
                onChange={(event) => setPriceKind(event.target.value as ServicePriceKind)}
              >
                {priceKinds.map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="field-label" htmlFor="price-branch">
                Branch <span className="field-required">*</span>
              </label>
              <select
                id="price-branch"
                className="field-select"
                value={branch}
                onChange={(event) => chooseBranch(event.target.value as ServicePriceItem['branch'])}
              >
                {branches.map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="field-label" htmlFor="price-value">
                {priceKind === 'Range' ? 'Starting price' : 'Price'} <span className="field-required">*</span>
              </label>
              <input
                id="price-value"
                className="field-input"
                type="number"
                min="0.01"
                step="0.01"
                value={price}
                onChange={(event) => setPrice(event.target.value)}
              />
            </div>
            {priceKind === 'Range' && (
              <div>
                <label className="field-label" htmlFor="price-upper">
                  Highest price <span className="field-required">*</span>
                </label>
                <input
                  id="price-upper"
                  className="field-input"
                  type="number"
                  min={price || '0.01'}
                  step="0.01"
                  value={upperPrice}
                  onChange={(event) => setUpperPrice(event.target.value)}
                />
              </div>
            )}
            <div>
              <label className="field-label" htmlFor="price-currency">
                Currency <span className="field-required">*</span>
              </label>
              <select
                id="price-currency"
                className="field-select"
                value={currency}
                onChange={(event) => setCurrency(event.target.value as Currency)}
              >
                <option>GBP</option>
                <option>NGN</option>
                <option>CNY</option>
                <option>USD</option>
              </select>
            </div>
            <div>
              <label className="field-label" htmlFor="price-unit">
                Charged by <span className="field-required">*</span>
              </label>
              <select
                id="price-unit"
                className="field-select"
                value={unit}
                onChange={(event) => setUnit(event.target.value)}
              >
                <option value="kg">Per kilogram</option>
                <option value="cbm">Per cubic metre (CBM)</option>
                <option value="box">Per box</option>
                <option value="item">Per item</option>
                <option value="pallet">Per pallet</option>
                <option value="vehicle">Per vehicle</option>
                <option value="shipment">Flat shipment price</option>
                <option value="surcharge">Surcharge</option>
                <option value="service">Per service</option>
              </select>
            </div>
            {method !== 'Sea' && <div>
              <label className="field-label" htmlFor="price-handling">Handling fee</label>
              <input
                id="price-handling"
                className="field-input"
                type="number"
                min="0"
                step="0.01"
                value={handlingFee}
                onChange={(event) => setHandlingFee(event.target.value)}
                placeholder="0.00"
              />
            </div>}
            {method !== 'Sea' && <div>
              <label className="field-label" htmlFor="price-documentation">Documentation fee</label>
              <input
                id="price-documentation"
                className="field-input"
                type="number"
                min="0"
                step="0.01"
                value={documentationFee}
                onChange={(event) => setDocumentationFee(event.target.value)}
                placeholder="0.00"
              />
            </div>}
            {method !== 'Sea' && <div>
              <label className="field-label" htmlFor="price-minimum">Minimum charge</label>
              <input
                id="price-minimum"
                className="field-input"
                value={minimumCharge}
                onChange={(event) => setMinimumCharge(event.target.value)}
                placeholder="e.g. Minimum 10 kg"
              />
            </div>}
            <div>
              <label className="field-label" htmlFor="price-min-quantity">Minimum kg / CBM</label>
              <input
                id="price-min-quantity"
                className="field-input"
                type="number"
                min="0"
                step="0.001"
                value={minimumQuantity}
                onChange={(event) => setMinimumQuantity(event.target.value)}
                placeholder="10"
              />
            </div>
            <div>
              <label className="field-label" htmlFor="price-max-quantity">Maximum kg / CBM</label>
              <input
                id="price-max-quantity"
                className="field-input"
                type="number"
                min="0"
                step="0.001"
                value={maximumQuantity}
                onChange={(event) => setMaximumQuantity(event.target.value)}
                placeholder="Leave empty for no maximum"
              />
            </div>
            <div>
              <label className="field-label" htmlFor="price-schedule">Dispatch schedule</label>
              <input
                id="price-schedule"
                className="field-input"
                value={schedule}
                onChange={(event) => setSchedule(event.target.value)}
                placeholder="e.g. Every Thursday"
              />
            </div>
            <div>
              <label className="field-label" htmlFor="price-delivery">Delivery time</label>
              <input
                id="price-delivery"
                className="field-input"
                value={deliveryTime}
                onChange={(event) => setDeliveryTime(event.target.value)}
                placeholder="e.g. 5–7 working days"
              />
            </div>
            <div>
              <label className="field-label" htmlFor="price-tax">Tax</label>
              <select
                id="price-tax"
                className="field-select"
                value={taxIncluded ? 'Included' : 'Not included'}
                onChange={(event) => setTaxIncluded(event.target.value === 'Included')}
              >
                <option>Not included</option>
                <option>Included</option>
              </select>
            </div>
            <div>
              <label className="field-label" htmlFor="price-public">Customer website</label>
              <select
                id="price-public"
                className="field-select"
                value={isPublic ? 'Published' : 'Internal only'}
                onChange={(event) => setIsPublic(event.target.value === 'Published')}
              >
                <option>Published</option>
                <option>Internal only</option>
              </select>
            </div>
            <div>
              <label className="field-label" htmlFor="price-display-order">Display order</label>
              <input
                id="price-display-order"
                className="field-input"
                type="number"
                min="0"
                step="1"
                value={displayOrder}
                onChange={(event) => setDisplayOrder(event.target.value)}
              />
            </div>
            <div className="form-grid-full">
              <label className="field-label" htmlFor="price-description">
                Simple description <span className="field-required">*</span>
              </label>
              <textarea
                id="price-description"
                className="field-textarea"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Explain when this price is used."
              />
            </div>
          </div>
          {!valid && (
            <div className="pricing-validation">
              <CircleAlert size={17} />
              <div>
                <strong>Complete these details to review the price</strong>
                <ul>
                  {errors.slice(0, 4).map((error) => (
                    <li key={error}>{error}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>
      </Drawer>
      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        onConfirm={() => void save()}
        title={existing ? 'Save these price changes?' : 'Add this shipping price?'}
        description="Check the route, method, amount and charging unit before saving."
        impact={`${finalCategory} · ${name} · ${price || 0} ${currency} ${unit}`}
        phrase="PRICE"
        confirmLabel={existing ? 'Save changes' : 'Add price'}
      />
    </>
  )
}

export default function SalesPricingPage() {
  const { servicePriceItems, serviceRoutes, setServicePriceStatus } = useOperations()
  const { user } = useAuth()
  const { notify } = useApp()
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('All')
  const [branch, setBranch] = useState('All')
  const [method, setMethod] = useState('All')
  const [status, setStatus] = useState('Active')
  const [selected, setSelected] = useState<ServicePriceItem | 'new' | null>(null)
  const [createCategory, setCreateCategory] = useState(false)
  const [statusItem, setStatusItem] = useState<ServicePriceItem | null>(null)
  const [confirmedEditCount, setConfirmedEditCount] = useState(0)
  const confirmationResetTimer = useRef<number | null>(null)
  const canManage = Boolean(user)
  const fastPriceEditing = confirmedEditCount >= 3
  useEffect(() => () => {
    if (confirmationResetTimer.current !== null) {
      window.clearTimeout(confirmationResetTimer.current)
    }
  }, [])
  const recordSuccessfulEdit = () => {
    setConfirmedEditCount((count) => count + 1)
    if (confirmationResetTimer.current !== null) {
      window.clearTimeout(confirmationResetTimer.current)
    }
    confirmationResetTimer.current = window.setTimeout(() => {
      setConfirmedEditCount(0)
      confirmationResetTimer.current = null
    }, 10 * 60 * 1000)
  }

  useEffect(() => {
    if (confirmedEditCount === 0) return undefined
    const resetTimer = window.setTimeout(() => {
      setConfirmedEditCount(0)
      if (confirmedEditCount >= 3) {
        notify({
          title: 'Price safety check is back on',
          detail: 'No price changes were made for 10 minutes.',
          tone: 'warning',
        })
      }
    }, 10 * 60 * 1000)
    return () => window.clearTimeout(resetTimer)
  }, [confirmedEditCount, notify])

  const routeCategoryTabs = useMemo(() => serviceRoutes.map((route) => ({
    label: routeCategoryLabel(route),
    mode: route.mode,
    branch: branchFromRouteOrigin(route.origin),
    destination: normalise(`${route.destinationCountry} ${route.destinationCity} ${route.label}`),
  })), [serviceRoutes])
  const categories = useMemo(
    () => Array.from(new Set([...routeCategoryTabs.map((item) => item.label), ...publishedCategories, ...servicePriceItems.map((item) => item.category)])),
    [routeCategoryTabs, servicePriceItems],
  )
  const visible = useMemo(
    () =>
      servicePriceItems.filter(
        (item) =>
          `${item.name} ${item.code} ${item.description} ${item.route ?? ''} ${item.group ?? ''}`
            .toLowerCase()
            .includes(query.toLowerCase()) &&
          matchesPriceCategory(item, category, routeCategoryTabs) &&
          (branch === 'All' || item.branch === branch) &&
          (method === 'All' || item.method === method) &&
          (status === 'All' || item.status === status),
      ),
    [branch, category, method, query, routeCategoryTabs, servicePriceItems, status],
  )
  const pages = usePagination(visible, 10, `${query}-${category}-${branch}-${method}-${status}`)
  const rows = visible.map((item) => ({
    Code: item.code,
    Category: item.category,
    Group: item.group ?? '',
    Item: item.name,
    Route: item.route ?? '',
    Method: item.method ?? '',
    PriceType: item.priceKind ?? 'Fixed',
    Price: item.price,
    HighestPrice: item.upperPrice ?? '',
    Currency: item.currency,
    Unit: item.unit,
    HandlingFee: item.handlingFee ?? '',
    MinimumCharge: item.minimumCharge ?? '',
    Schedule: item.schedule ?? '',
    DeliveryTime: item.deliveryTime ?? '',
    Branch: item.branch,
    Source: item.source ?? 'Staff',
    Status: item.status,
    Updated: item.updatedAt,
  }))

  const applyStatusChange = async (item: ServicePriceItem) => {
    try {
      await setServicePriceStatus(
        item.id,
        item.status === 'Active' ? 'Inactive' : 'Active',
        user?.fullName ?? 'Dashboard staff',
      )
      recordSuccessfulEdit()
      notify({
        title: item.status === 'Active' ? 'Shipping price turned off' : 'Shipping price reactivated',
        detail: `${item.code} · ${item.name}`,
      })
    } catch {
      notify({
        title: 'Shipping price was not changed',
        detail: 'Refresh the price list and try again.',
        tone: 'warning',
      })
    }
  }
  const changeStatus = async () => {
    if (!statusItem) return
    await applyStatusChange(statusItem)
    setStatusItem(null)
  }
  const requestStatusChange = (item: ServicePriceItem) => {
    if (fastPriceEditing) {
      void applyStatusChange(item)
      return
    }
    setStatusItem(item)
  }
  const openNew = (newList: boolean) => {
    setCreateCategory(newList)
    setSelected('new')
  }
  const closeDrawer = () => {
    setSelected(null)
    setCreateCategory(false)
  }

  return (
    <>
      <PageHeader
        eyebrow="Sales · Shipping prices"
        title="Published shipping prices and custom lists"
        description="Manage the prices staff use when creating shipments and quotes."
        actions={
          <>
            <ExportMenu filename="bigsam-shipping-prices" rows={rows} />
            {canManage && (
              <>
                <Button onClick={() => openNew(true)}>
                  <Tags size={15} />
                  New category
                </Button>
                <Button variant="primary" onClick={() => openNew(false)}>
                  <Plus size={15} />
                  Add price
                </Button>
              </>
            )}
          </>
        }
      />
      <section className="sales-section-hero sales-pricing-hero">
        <div className="sales-section-hero-icon">
          <Tags size={24} />
        </div>
        <div className="sales-section-hero-copy">
          <span>Price list</span>
          <h3>One clean place for shipment charges.</h3>
          <p>Keep air, sea, custom cargo and add-on prices easy to find and safe to edit.</p>
        </div>
        <div className="sales-section-hero-chips">
          <span>Editable lists</span>
          <span>Route based</span>
        </div>
      </section>
      <div className="sales-guidance-strip">
        <span>Use active prices for new work.</span>
        <span>Custom cargo can stay as quote-only.</span>
          <span>{fastPriceEditing ? 'Fast editing is on and resets after 10 minutes without a change.' : 'First 3 changes ask for a safety check.'}</span>
      </div>
      <div className="pricing-source-banner">
        <div className="pricing-source-icon">
          <Globe2 size={20} />
        </div>
        <div>
          <strong>BiGSAM pricing page connected</strong>
          <span>Published website prices and staff-created prices stay separated, editable and easy to check.</span>
        </div>
        <a href="https://bigsamgl.com/pricing/" target="_blank" rel="noreferrer">
          View source page <ExternalLink size={13} />
        </a>
      </div>
      <div className="pricing-category-switch" aria-label="Shipping price categories">
        <button
          type="button"
          className={category === 'All' ? 'active' : ''}
          onClick={() => setCategory('All')}
        >
          <span className="pricing-category-icon">
            <Tags size={18} />
          </span>
          <strong>All categories</strong>
          <small>{servicePriceItems.length} prices</small>
        </button>
        {categories.map((value) => {
          const Icon = categoryIcon(value)
          const count = servicePriceItems.filter((item) =>
            matchesPriceCategory(item, value, routeCategoryTabs)).length
          return (
            <button
              type="button"
              className={category === value ? 'active' : ''}
              key={value}
              onClick={() => setCategory(value)}
            >
              <span className="pricing-category-icon">
                <Icon size={18} />
              </span>
              <strong>{value}</strong>
              <small>{count} {count === 1 ? 'price' : 'prices'}</small>
            </button>
          )
        })}
      </div>
      <div className="toolbar pricing-toolbar sales-filter-panel">
        <div className="search-field">
          <Search size={15} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Price, route, code or group…"
          />
        </div>
        <select
          className="field-select compact-select"
          value={branch}
          onChange={(event) => setBranch(event.target.value)}
          aria-label="Filter by branch"
        >
          <option>All</option>
          {branches.map((value) => (
            <option key={value}>{value}</option>
          ))}
        </select>
        <select
          className="field-select compact-select"
          value={method}
          onChange={(event) => setMethod(event.target.value)}
          aria-label="Filter by shipping method"
        >
          <option>All</option>
          {methods.map((value) => (
            <option key={value}>{value}</option>
          ))}
        </select>
        <select
          className="field-select compact-select"
          value={status}
          onChange={(event) => setStatus(event.target.value)}
          aria-label="Filter by status"
        >
          <option>All</option>
          <option>Active</option>
          <option>Inactive</option>
        </select>
        <Button
          size="sm"
          onClick={() => {
            setQuery('')
            setCategory('All')
            setBranch('All')
            setMethod('All')
            setStatus('Active')
          }}
        >
          <Filter size={13} />
          Clear
        </Button>
      </div>
      <div className="shipping-price-list-shell">
        {visible.length ? (
          <div className="service-price-grid shipping-price-grid">
            {pages.pageItems.map((item) => {
              const Icon = categoryIcon(item.category)
              return (
                <Card className="service-price-card shipping-price-card" key={item.id}>
                  <div className="service-price-head">
                    <div className="exception-icon tone-blue">
                      <Icon size={16} />
                    </div>
                    <div className="shipping-price-badges">
                      {item.source === 'Published website' && <span className="source-badge">Website price</span>}
                      <StatusPill tone={item.status === 'Active' ? 'green' : 'amber'}>{item.status}</StatusPill>
                    </div>
                  </div>
                  <span className="table-id">{item.code}</span>
                  <h3>{item.name}</h3>
                  <div className="shipping-price-route">
                    <span>{item.route ?? 'Route not set'}</span>
                    <b>·</b>
                    <span>{item.method ?? 'Other'}</span>
                  </div>
                  <p>{item.description}</p>
                  <div className="service-price-value">
                    <strong>{priceLabel(item)}</strong>
                    <span>{item.unit}</span>
                  </div>
                  <div className="shipping-price-details">
                    {item.group && <span>{item.group}</span>}
                    {item.handlingFee !== undefined && (
                      <span>+ {money(item.handlingFee, item.handlingFeeCurrency ?? item.currency)} handling</span>
                    )}
                    {item.minimumCharge && <span>{item.minimumCharge}</span>}
                    {item.schedule && <span>{item.schedule}</span>}
                    {item.deliveryTime && <span>{item.deliveryTime}</span>}
                  </div>
                  <div className="service-price-meta">
                    <span>{item.branch}</span>
                    <span>Tax {item.taxIncluded ? 'included' : 'added later'}</span>
                  </div>
                  {canManage && (
                    <div className="service-price-actions">
                      <Button
                        size="sm"
                        onClick={() => {
                          setCreateCategory(false)
                          setSelected(item)
                        }}
                      >
                        <Edit3 size={13} />
                        Edit
                      </Button>
                      <Button
                        size="sm"
                        variant={item.status === 'Active' ? 'danger' : 'secondary'}
                        onClick={() => requestStatusChange(item)}
                      >
                        {item.status === 'Active' ? 'Turn off' : 'Reactivate'}
                      </Button>
                    </div>
                  )}
                </Card>
              )
            })}
          </div>
        ) : (
          <Card className="sales-table-card">
            <EmptyState
              icon={<Search size={20} />}
              title="No prices match"
              description="Change the filters or add a new price to this category."
            />
          </Card>
        )}
        <Pagination {...pages} itemLabel="prices" />
      </div>
      <PriceDrawer
        item={selected}
        categories={categories}
        createCategory={createCategory}
        onClose={closeDrawer}
        skipConfirmation={fastPriceEditing}
        onSaved={recordSuccessfulEdit}
      />
      <ConfirmDialog
        open={Boolean(statusItem)}
        onClose={() => setStatusItem(null)}
        onConfirm={changeStatus}
        title={`${statusItem?.status === 'Active' ? 'Turn off' : 'Reactivate'} this price?`}
        description="The price remains in history and can be restored later."
        impact={statusItem ? `${statusItem.name} · ${priceLabel(statusItem)} ${statusItem.unit}` : ''}
        phrase={statusItem?.status === 'Active' ? 'STOP' : 'START'}
        confirmLabel={statusItem?.status === 'Active' ? 'Turn off price' : 'Reactivate price'}
      />
    </>
  )
}
