import { useEffect, useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  CalendarClock,
  Eye,
  EyeOff,
  Megaphone,
  Pencil,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from 'lucide-react'
import { AppSelect } from '../components/AppSelect'
import { AttachmentUploader } from '../components/AttachmentUploader'
import {
  Button,
  Card,
  ConfirmDialog,
  Drawer,
  EmptyState,
  PageHeader,
  StatusPill,
} from '../components/ui'
import { useApp } from '../context/AppContext'
import { apiClient, apiUrl, userFacingError } from '../lib/api-client'
import { filesMeetUploadRules } from '../lib/file-selection'

type Destination = 'None' | 'Home' | 'Services' | 'Tracking' | 'Rates' | 'Help' | 'News' | 'Login'
type DisplayFrequency = 'EveryVisit' | 'OncePerSession' | 'OncePerDay'

interface WebsitePromotion {
  id: string
  title: string
  message: string
  imageAltText: string
  imageUrl: string
  buttonText?: string | null
  destination: Destination
  displayFrequency: DisplayFrequency
  priority: number
  isActive: boolean
  startsAtUtc?: string | null
  endsAtUtc?: string | null
  createdAt: string
  lastModifiedAt?: string | null
}

interface PromotionForm {
  title: string
  message: string
  imageAltText: string
  buttonText: string
  destination: Destination
  displayFrequency: DisplayFrequency
  priority: number
  isActive: boolean
  startsAt: string
  endsAt: string
  image: File | null
}

const emptyForm: PromotionForm = {
  title: '', message: '', imageAltText: '', buttonText: '', destination: 'None',
  displayFrequency: 'EveryVisit', priority: 50, isActive: false,
  startsAt: '', endsAt: '', image: null,
}

const PROMOTION_IMAGE_RULES = {
  maxFileBytes: 5_000_000,
  acceptedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
} as const

const destinationLabels: Record<Destination, string> = {
  None: 'No button', Home: 'Home', Services: 'What we do', Tracking: 'Track goods',
  Rates: 'Prices', Help: 'Get help', News: 'Shipping news', Login: 'Log in',
}

const frequencyLabels: Record<DisplayFrequency, string> = {
  OncePerDay: 'Once a day', OncePerSession: 'Once per visit', EveryVisit: 'Every app opening',
}

function toLocalDateTime(value?: string | null) {
  if (!value) return ''
  const date = new Date(value)
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
  return local.toISOString().slice(0, 16)
}

function toUtc(value: string) {
  return value ? new Date(value).toISOString() : ''
}

function stateFor(item: WebsitePromotion) {
  const now = Date.now()
  if (!item.isActive) return { label:'Off', tone:'slate' as const }
  if (item.startsAtUtc && new Date(item.startsAtUtc).getTime() > now)
    return { label:'Scheduled', tone:'blue' as const }
  if (item.endsAtUtc && new Date(item.endsAtUtc).getTime() <= now)
    return { label:'Ended', tone:'amber' as const }
  return { label:'Live', tone:'green' as const }
}

function formatDate(value?: string | null) {
  return value ? new Date(value).toLocaleString(undefined, {
    day:'2-digit', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit',
  }) : 'No date set'
}

export default function WebsitePromotionsPage() {
  const queryClient = useQueryClient()
  const { notify } = useApp()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [editing, setEditing] = useState<WebsitePromotion | null>(null)
  const [form, setForm] = useState<PromotionForm>(emptyForm)
  const [busy, setBusy] = useState(false)
  const [deleteItem, setDeleteItem] = useState<WebsitePromotion | null>(null)
  const [imagePreview, setImagePreview] = useState('')

  const query = useQuery({
    queryKey: ['website-promotions'],
    queryFn: () => apiClient.request<WebsitePromotion[]>('/api/admin/website-promotions'),
    staleTime: 15_000,
  })
  const promotions = query.data ?? []
  const counts = useMemo(() => ({
    live: promotions.filter((item) => stateFor(item).label === 'Live').length,
    scheduled: promotions.filter((item) => stateFor(item).label === 'Scheduled').length,
  }), [promotions])

  useEffect(() => () => {
    if (imagePreview.startsWith('blob:')) URL.revokeObjectURL(imagePreview)
  }, [imagePreview])

  const close = () => {
    if (busy) return
    setDrawerOpen(false)
    setEditing(null)
    setForm(emptyForm)
    setImagePreview('')
  }

  const openCreate = () => {
    setEditing(null)
    setForm(emptyForm)
    setImagePreview('')
    setDrawerOpen(true)
  }

  const openEdit = (item: WebsitePromotion) => {
    setEditing(item)
    setForm({
      title:item.title, message:item.message, imageAltText:item.imageAltText,
      buttonText:item.buttonText ?? '', destination:item.destination,
      displayFrequency:item.displayFrequency, priority:item.priority, isActive:item.isActive,
      startsAt:toLocalDateTime(item.startsAtUtc), endsAt:toLocalDateTime(item.endsAtUtc), image:null,
    })
    setImagePreview(apiUrl(item.imageUrl))
    setDrawerOpen(true)
  }

  const chooseImage = (file: File | null) => {
    if (imagePreview.startsWith('blob:')) URL.revokeObjectURL(imagePreview)
    setForm((current) => ({ ...current, image:file }))
    setImagePreview(file ? URL.createObjectURL(file) : editing ? apiUrl(editing.imageUrl) : '')
  }

  const valid = form.title.trim().length > 0 && form.title.trim().length <= 120 &&
    form.message.trim().length > 0 && form.message.trim().length <= 600 &&
    form.imageAltText.trim().length > 0 && form.imageAltText.trim().length <= 160 &&
    Boolean(editing || form.image) &&
    (!form.image || filesMeetUploadRules([form.image], PROMOTION_IMAGE_RULES)) &&
    (form.destination === 'None' || (form.buttonText.trim().length > 0 && form.buttonText.trim().length <= 40)) &&
    (!form.startsAt || !form.endsAt || new Date(form.endsAt) > new Date(form.startsAt))

  const save = async () => {
    if (!valid) return
    setBusy(true)
    try {
      const body = new FormData()
      body.append('title', form.title.trim())
      body.append('message', form.message.trim())
      body.append('imageAltText', form.imageAltText.trim())
      body.append('buttonText', form.destination === 'None' ? '' : form.buttonText.trim())
      body.append('destination', form.destination)
      body.append('displayFrequency', form.displayFrequency)
      body.append('priority', String(form.priority))
      body.append('isActive', String(form.isActive))
      if (form.startsAt) body.append('startsAtUtc', toUtc(form.startsAt))
      if (form.endsAt) body.append('endsAtUtc', toUtc(form.endsAt))
      if (form.image) body.append('image', form.image, form.image.name)
      await apiClient.request<WebsitePromotion>(editing
        ? `/api/admin/website-promotions/${editing.id}`
        : '/api/admin/website-promotions', { method:editing ? 'PUT' : 'POST', body })
      await queryClient.invalidateQueries({ queryKey:['website-promotions'] })
      notify({
        title: editing ? 'Website advert updated' : 'Website advert created',
        detail: form.isActive ? 'Visitors can see it when its schedule is live.' : 'It is saved but still switched off.',
      })
      setDrawerOpen(false)
      setEditing(null)
      setForm(emptyForm)
      setImagePreview('')
    } catch (error) {
      notify({ title:'Advert was not saved', detail:userFacingError(error), tone:'warning' })
    } finally {
      setBusy(false)
    }
  }

  const toggle = async (item: WebsitePromotion) => {
    setBusy(true)
    try {
      await apiClient.request(`/api/admin/website-promotions/${item.id}/status`, {
        method:'PATCH', body:JSON.stringify({ isActive:!item.isActive }),
      })
      await queryClient.invalidateQueries({ queryKey:['website-promotions'] })
      notify({
        title: item.isActive ? 'Advert switched off' : 'Advert switched on',
        detail: item.isActive ? 'Visitors will no longer receive this advert.' : 'It will show when its dates are live.',
      })
    } catch (error) {
      notify({ title:'Status was not changed', detail:userFacingError(error), tone:'warning' })
    } finally { setBusy(false) }
  }

  const remove = async () => {
    if (!deleteItem) return
    setBusy(true)
    try {
      await apiClient.request(`/api/admin/website-promotions/${deleteItem.id}`, { method:'DELETE' })
      await queryClient.invalidateQueries({ queryKey:['website-promotions'] })
      notify({ title:'Advert deleted', detail:'The advert and its image were removed.' })
      setDeleteItem(null)
    } catch (error) {
      notify({ title:'Advert was not deleted', detail:userFacingError(error), tone:'warning' })
    } finally { setBusy(false) }
  }

  return <>
    <PageHeader
      eyebrow="Website"
      title="Startup adverts"
      description="Choose the image and offer visitors see when the BiGSAM website opens."
      actions={<>
        <Button disabled={query.isFetching} onClick={() => void query.refetch()}><RefreshCw size={15}/>Refresh</Button>
        <Button variant="primary" onClick={openCreate}><Plus size={15}/>New advert</Button>
      </>}
    />

    <div className="finance-control-strip">
      <ShieldCheck size={17}/>
      <div><strong>Safe website promotions</strong><span>Only JPG, PNG and WebP images are accepted. Dates, status and every change are recorded by the backend.</span></div>
    </div>

    <div className="mini-stat-grid website-promotion-stats">
      <Card className="mini-stat"><div className="mini-stat-head"><span>All adverts</span><Megaphone size={15}/></div><strong>{promotions.length}</strong><small>Saved in the backend</small></Card>
      <Card className="mini-stat"><div className="mini-stat-head"><span>Live now</span><Eye size={15}/></div><strong>{counts.live}</strong><small>Ready for visitors</small></Card>
      <Card className="mini-stat"><div className="mini-stat-head"><span>Scheduled</span><CalendarClock size={15}/></div><strong>{counts.scheduled}</strong><small>Starts later</small></Card>
    </div>

    {query.isError ? <EmptyState icon={<Megaphone size={22}/>} eyebrow="Could not load adverts" title="Check the backend connection" description={userFacingError(query.error)} action={<Button onClick={() => void query.refetch()}>Try again</Button>}/>
      : promotions.length ? <div className="website-promotion-grid">{promotions.map((item) => {
        const status = stateFor(item)
        return <Card className="website-promotion-card" key={item.id}>
          <div className="website-promotion-image"><img src={apiUrl(item.imageUrl)} alt={item.imageAltText}/><StatusPill tone={status.tone}>{status.label}</StatusPill></div>
          <div className="website-promotion-copy">
            <div><span>{frequencyLabels[item.displayFrequency]} · Priority {item.priority}</span><h2>{item.title}</h2><p>{item.message}</p></div>
            <dl><div><dt>Starts</dt><dd>{formatDate(item.startsAtUtc)}</dd></div><div><dt>Ends</dt><dd>{formatDate(item.endsAtUtc)}</dd></div><div><dt>Button</dt><dd>{item.destination === 'None' ? 'No button' : `${item.buttonText} → ${destinationLabels[item.destination]}`}</dd></div></dl>
            <div className="website-promotion-actions">
              <Button size="sm" onClick={() => openEdit(item)}><Pencil size={14}/>Edit</Button>
              <Button size="sm" disabled={busy} onClick={() => void toggle(item)}>{item.isActive ? <EyeOff size={14}/> : <Eye size={14}/>} {item.isActive ? 'Switch off' : 'Switch on'}</Button>
              <Button size="icon" variant="ghost" aria-label={`Delete ${item.title}`} onClick={() => setDeleteItem(item)}><Trash2 size={15}/></Button>
            </div>
          </div>
        </Card>
      })}</div>
      : !query.isLoading && <EmptyState icon={<Megaphone size={22}/>} eyebrow="Website adverts" title="No adverts yet" description="Create the first promotion visitors will see when the website opens." action={<Button variant="primary" onClick={openCreate}><Plus size={14}/>Create advert</Button>}/>
    }

    <Drawer open={drawerOpen} onClose={close} width="lg" title={editing ? 'Edit website advert' : 'Create website advert'} description="Keep the words short and use one clear image" footer={<><Button disabled={busy} onClick={close}>Cancel</Button><Button variant="primary" loading={busy} disabled={!valid} onClick={() => void save()}>{editing ? 'Save changes' : 'Create advert'}</Button></>}>
      <div className="website-promotion-editor">
        <AttachmentUploader
          id="website-promotion-image"
          label="Advert image"
          description="Use a clear landscape image that remains readable on phones and desktop screens."
          prompt="Drop the advert image here"
          browseLabel={imagePreview ? 'Replace image' : 'Choose image'}
          accept="image/jpeg,image/png,image/webp"
          acceptedLabel="JPG, PNG or WebP"
          files={form.image ? [form.image] : []}
          onFilesChange={(nextFiles) => chooseImage(nextFiles[0] ?? null)}
          existingFileLabel={editing && !form.image ? 'Current image retained' : undefined}
          preview={imagePreview ? (
            <img
              src={imagePreview}
              alt={form.imageAltText.trim() || 'Advert image preview'}
            />
          ) : undefined}
          {...PROMOTION_IMAGE_RULES}
        />

        <div className="form-grid">
          <label><span className="field-label">Title</span><input className="field-input" maxLength={120} value={form.title} onChange={(event) => setForm((current) => ({ ...current, title:event.target.value }))} placeholder="Summer shipping offer"/><small className="field-help">{form.title.length}/120</small></label>
          <label><span className="field-label">Image description</span><input className="field-input" maxLength={160} value={form.imageAltText} onChange={(event) => setForm((current) => ({ ...current, imageAltText:event.target.value }))} placeholder="Boxes ready for air shipping"/><small className="field-help">For visitors who cannot see the image.</small></label>
          <label className="form-grid-span"><span className="field-label">Short message</span><textarea className="field-textarea" maxLength={600} rows={4} value={form.message} onChange={(event) => setForm((current) => ({ ...current, message:event.target.value }))} placeholder="Send your goods this week and get a faster quote."/><small className="field-help">{form.message.length}/600</small></label>
          <label><span className="field-label">Button page</span><AppSelect className="field-select" value={form.destination} onChange={(event) => setForm((current) => ({ ...current, destination:event.target.value as Destination, buttonText:event.target.value === 'None' ? '' : current.buttonText }))}>{Object.entries(destinationLabels).map(([value,label]) => <option key={value} value={value}>{label}</option>)}</AppSelect></label>
          <label><span className="field-label">Button words</span><input className="field-input" maxLength={40} disabled={form.destination === 'None'} value={form.buttonText} onChange={(event) => setForm((current) => ({ ...current, buttonText:event.target.value }))} placeholder="Get a price"/></label>
          <label><span className="field-label">How often to show</span><AppSelect className="field-select" value={form.displayFrequency} onChange={(event) => setForm((current) => ({ ...current, displayFrequency:event.target.value as DisplayFrequency }))}>{Object.entries(frequencyLabels).map(([value,label]) => <option key={value} value={value}>{label}</option>)}</AppSelect></label>
          <label><span className="field-label">Priority</span><input className="field-input" type="number" min={0} max={100} value={form.priority} onChange={(event) => setForm((current) => ({ ...current, priority:Number(event.target.value) }))}/><small className="field-help">Higher numbers show first.</small></label>
          <label><span className="field-label">Start date (optional)</span><input className="field-input" type="datetime-local" value={form.startsAt} onChange={(event) => setForm((current) => ({ ...current, startsAt:event.target.value }))}/></label>
          <label><span className="field-label">End date (optional)</span><input className="field-input" type="datetime-local" value={form.endsAt} onChange={(event) => setForm((current) => ({ ...current, endsAt:event.target.value }))}/></label>
        </div>
        <label className="website-promotion-switch"><input type="checkbox" checked={form.isActive} onChange={(event) => setForm((current) => ({ ...current, isActive:event.target.checked }))}/><span><strong>Switch advert on</strong><small>It will show only when the dates are live.</small></span></label>
        {form.startsAt && form.endsAt && new Date(form.endsAt) <= new Date(form.startsAt) && <div className="website-promotion-warning">The end date must be after the start date.</div>}
      </div>
    </Drawer>

    <ConfirmDialog open={Boolean(deleteItem)} onClose={() => !busy && setDeleteItem(null)} onConfirm={() => void remove()} title="Delete this advert?" description={`“${deleteItem?.title ?? ''}” and its image will be removed.`} impact="Visitors will not see it again. This action is recorded." confirmLabel="Delete advert"/>
  </>
}
