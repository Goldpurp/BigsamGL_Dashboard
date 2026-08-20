import { AppSelect } from '../components/AppSelect'
import { ArrowLeft, CheckCircle2, CircleAlert, MapPin, PackageSearch, Plus, Search, ShieldCheck, UserRoundSearch } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Button, Card, ConfirmDialog, Drawer, EmptyState, ExportMenu, PageHeader, Pagination, StatusPill } from '../components/ui'
import { useApp } from '../context/AppContext'
import { useAuth } from '../context/AuthContext'
import { useOperations } from '../context/OperationsContext'
import { usePagination } from '../hooks/usePagination'
import { apiClient, userFacingError } from '../lib/api-client'
import type { CargoIssue, CargoIssueType } from '../types'

type IssueProblemKey = 'missing' | 'extra' | 'wrong-item' | 'misplaced' | 'damaged'

const issueProblems: Array<{
  key: IssueProblemKey
  label: string
  type: CargoIssueType
  severity: CargoIssue['severity']
}> = [
  { key:'missing', label:'Missing item or piece', type:'Piece mismatch', severity:'Urgent' },
  { key:'extra', label:'Unexpected extra item or piece', type:'Piece mismatch', severity:'High' },
  { key:'wrong-item', label:'Wrong item, label or customer', type:'Client item mismatch', severity:'High' },
  { key:'misplaced', label:'Item cannot be located', type:'Physical misplacement', severity:'Urgent' },
  { key:'damaged', label:'Item is damaged', type:'Damage', severity:'High' },
]

interface IssueShipmentApi {
  id: string
  shipmentNumber: string
  invoiceNumber?: string | null
  clientId: string
  clientNumber: string
  clientName: string
  pieceCount: number
  movementState: string
}

interface IssueShipmentPage {
  items: IssueShipmentApi[]
  hasNext?: boolean
  totalPages?: number
}

interface IssueShipmentOption {
  id: string
  reference: string
  invoiceNumber?: string
  customerId: string
  customerNumber: string
  customerName: string
  pieceCount: number
  state: string
}

async function loadAllIssueShipments(signal: AbortSignal): Promise<IssueShipmentOption[]> {
  const pageSize = 200
  const requestPage = (page: number) => apiClient.request<IssueShipmentPage>(
    `/api/customer-shipments?page=${page}&pageSize=${pageSize}`,
    { signal },
  )
  const firstPage = await requestPage(1)
  const pages = [firstPage]
  const totalPages = Math.max(1, firstPage.totalPages ?? (firstPage.hasNext ? 2 : 1))

  // Load every page, but only four at a time so a large shipment history does
  // not flood the API when the issue drawer opens.
  for (let start = 2; start <= totalPages; start += 4) {
    const batch = Array.from(
      { length: Math.min(4, totalPages - start + 1) },
      (_, index) => requestPage(start + index),
    )
    pages.push(...await Promise.all(batch))
  }

  const unique = new Map<string, IssueShipmentOption>()
  pages.flatMap((page) => page.items).forEach((shipment) => {
    unique.set(shipment.id, {
      id:shipment.id,
      reference:shipment.invoiceNumber || shipment.shipmentNumber,
      invoiceNumber:shipment.invoiceNumber ?? undefined,
      customerId:shipment.clientId,
      customerNumber:shipment.clientNumber,
      customerName:shipment.clientName,
      pieceCount:shipment.pieceCount,
      state:shipment.movementState.replace(/([a-z])([A-Z])/g, '$1 $2'),
    })
  })
  return [...unique.values()]
}

function ReportIssueDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { reportCargoIssue } = useOperations()
  const { user } = useAuth()
  const { branch, notify } = useApp()
  const shipmentQuery = useQuery({
    queryKey:['cargo-issue-shipment-options', branch],
    queryFn:({ signal }) => loadAllIssueShipments(signal),
    enabled:open,
    staleTime:30_000,
  })
  const shipments = shipmentQuery.data ?? []
  const [shipmentId, setShipmentId] = useState('')
  const shipment = shipments.find((item) => item.id === shipmentId) ?? shipments[0]
  const selectedShipmentId = shipment?.id ?? ''
  const [problemKey, setProblemKey] = useState<IssueProblemKey>('misplaced')
  const [description, setDescription] = useState('')
  const [relevantInfo, setRelevantInfo] = useState('')
  const [saving, setSaving] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const problem = issueProblems.find((item) => item.key === problemKey) ?? issueProblems[0]
  const caseOwner = user?.fullName ?? 'Signed-in staff member'
  const expectedPieces = Math.max(1, shipment?.pieceCount ?? 1)
  const foundPieces = problemKey === 'missing'
    ? Math.max(0, expectedPieces - 1)
    : problemKey === 'extra' ? expectedPieces + 1 : expectedPieces
  const valid = Boolean(shipment && description.trim().length >= 8)
  const save = async () => {
    if (!valid || !shipment || saving) return
    setSaving(true)
    setSubmitError('')
    const id = `ISS-${Date.now()}`
    const note = relevantInfo.trim()
      ? `${description.trim()}\n\nRelevant information: ${relevantInfo.trim()}`
      : description.trim()
    const issue: CargoIssue = {
      id,
      type:problem.type,
      status:problem.type === 'Physical misplacement' ? 'Searching':'Open',
      severity:problem.severity,
      shipmentId:shipment.id,
      trackingNumber:shipment.reference,
      invoiceNumber:shipment.invoiceNumber,
      clientId:shipment.customerId,
      clientName:shipment.customerName,
      expectedPieces,
      foundPieces,
      expectedLocation:shipment.state || 'Shipment record',
      currentLocation:'Not confirmed',
      lastSeenLocation:'Not confirmed',
      owner:caseOwner,
      note,
      clientVisible:false,
      openedAt:'Just now',
      events:[{
        id:`ISE-${Date.now()}`,
        action:`${problem.label} reported`,
        detail:note,
        location:'Not confirmed',
        timestamp:'Just now',
        actor:caseOwner,
      }],
    }
    try {
      await reportCargoIssue(issue)
      notify({
        title:'Item issue opened',
        detail:`${shipment.reference} is now held for an operations check.`,
        tone:'success',
        reference:shipment.reference,
        referenceLabel:'Shipment',
      })
      setShipmentId('')
      setProblemKey('misplaced')
      setDescription('')
      setRelevantInfo('')
      onClose()
    } catch (error) {
      setSubmitError(userFacingError(error))
    } finally {
      setSaving(false)
    }
  }
  return <Drawer open={open} onClose={onClose} title="Report an item issue" description="Select the shipment and describe the problem. The signed-in account is assigned automatically." footer={<><Button onClick={onClose} disabled={saving}>Cancel</Button><Button variant="primary" disabled={!valid || saving} onClick={() => void save()}><CircleAlert size={15}/>{saving ? 'Reporting issue…':'Report issue'}</Button></>} width="lg"><div className="form-section">{shipmentQuery.isError && <div className="issue-caution"><CircleAlert size={16}/><p><strong>Shipment list could not be loaded.</strong> {userFacingError(shipmentQuery.error)} <button type="button" className="text-link" onClick={() => void shipmentQuery.refetch()}>Try again</button></p></div>}{submitError && <div className="issue-caution"><CircleAlert size={16}/><p><strong>The issue was not reported.</strong> {submitError}</p></div>}<div className="form-grid"><div><label className="field-label" htmlFor="issue-shipment">Select shipment</label><AppSelect id="issue-shipment" className="field-select" value={selectedShipmentId} disabled={shipmentQuery.isPending || shipments.length === 0} onChange={(event) => setShipmentId(event.target.value)}>{shipments.length ? shipments.map((item) => <option key={item.id} value={item.id}>{item.reference} · {item.customerName} · {item.state}</option>) : <option value="">{shipmentQuery.isPending ? 'Loading all shipments…':'No shipments are available for this hub'}</option>}</AppSelect></div><div><label className="field-label" htmlFor="issue-problem">Choose problem</label><AppSelect id="issue-problem" className="field-select" value={problemKey} onChange={(event) => setProblemKey(event.target.value as IssueProblemKey)}>{issueProblems.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}</AppSelect></div></div><div className="mt-3"><label className="field-label" htmlFor="issue-description">Problem description</label><textarea id="issue-description" className="field-textarea" value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Explain what happened and what needs to be checked…"/><small className="mt-1 block text-slate-500">Include enough detail for another staff member to understand the issue.</small></div><div className="mt-3"><label className="field-label" htmlFor="issue-relevant-info">Relevant information <span className="font-normal text-slate-400">(optional)</span></label><textarea id="issue-relevant-info" className="field-textarea" value={relevantInfo} onChange={(event) => setRelevantInfo(event.target.value)} placeholder="Last known location, label number, scan point, piece count or other useful information…"/></div><p className="mt-3 flex items-center gap-2 text-sm text-slate-500"><UserRoundSearch size={15}/><span>Case owner: <strong className="text-slate-700">{caseOwner}</strong> · assigned from the signed-in account</span></p></div></Drawer>
}

function IssueDetail({ issue }: { issue: CargoIssue }) {
  const { resolveCargoIssue } = useOperations()
  const { user } = useAuth()
  const { notify } = useApp()
  const [resolution, setResolution] = useState(issue.resolution ?? '')
  const [resolveOpen, setResolveOpen] = useState(false)
  const [resolving, setResolving] = useState(false)
  const [resolveError, setResolveError] = useState('')
  const actor = user?.fullName ?? 'Staff'
  const canConclude = user?.role === 'MD' || user?.role === 'Manager'
  const isDone = issue.status === 'Resolved'
  const handleResolve = async () => {
    if (!canConclude || isDone || resolving || resolution.trim().length < 20) return
    setResolving(true)
    setResolveError('')
    try {
      await resolveCargoIssue(issue.id, resolution.trim(), issue.currentLocation, actor)
      notify({
        title:'Item issue marked done',
        detail:`${issue.id} was resolved and the resolution report was recorded.`,
        tone:'success',
        reference:issue.id,
        referenceLabel:'Case',
      })
      setResolveOpen(false)
    } catch (error) {
      setResolveError(userFacingError(error))
      setResolveOpen(false)
    } finally {
      setResolving(false)
    }
  }
  const reportRows = [{
    Case:issue.id,
    Shipment:issue.trackingNumber,
    Client:issue.clientName,
    Problem:issue.type,
    Status:isDone ? 'Done':issue.status,
    Opened:issue.openedAt,
    Resolved:issue.resolvedAt ?? '',
    Resolution:issue.resolution ?? '',
  }]
  return <>
    <Link className="text-link mb-3" to="/operations/item-issues"><ArrowLeft size={14}/>Back to item issues</Link>
    <PageHeader
      eyebrow="Operations · Item issue"
      title={issue.id}
      description={`${issue.trackingNumber} · ${issue.clientName}`}
      actions={<ExportMenu filename={`${issue.id}-resolution-report`} rows={reportRows}/>} />
    <Card className="issue-resolution-card">
      <div className="issue-resolution-head">
        <div>
          <span className="issue-resolution-eyebrow">{isDone ? 'Resolution complete':'Resolution required'}</span>
          <h2>{issue.type}</h2>
          <p>{isDone ? 'This case is complete and its resolution report is locked.':'Review the issue, record the outcome and confirm it only when the situation is resolved.'}</p>
        </div>
        <StatusPill tone={isDone ? 'green':'amber'}>{isDone ? 'Done':issue.status}</StatusPill>
      </div>

      <div className="issue-resolution-meta">
        <div><span>Shipment</span><strong>{issue.trackingNumber}</strong></div>
        <div><span>Customer</span><strong>{issue.clientName}</strong></div>
        <div><span>Case owner</span><strong>{issue.owner}</strong></div>
        <div><span>Opened</span><strong>{issue.openedAt}</strong></div>
      </div>

      <div className="issue-original-report">
        <span>Reported issue</span>
        <p>{issue.note}</p>
      </div>

      {isDone ? <div className="issue-done-report">
        <CheckCircle2 size={22}/>
        <div>
          <span>Resolution report</span>
          <p>{issue.resolution || 'Resolution completed.'}</p>
          {issue.resolvedAt && <small>Marked done {issue.resolvedAt}</small>}
        </div>
      </div> : <div className="issue-resolve-form">
        <label className="field-label" htmlFor="case-resolution">Resolution report</label>
        <textarea
          id="case-resolution"
          className="field-textarea"
          value={resolution}
          onChange={(event) => setResolution(event.target.value)}
          placeholder="Explain what was corrected, what was checked and the final outcome…"
          disabled={!canConclude || resolving}/>
        <small>Record a clear outcome of at least 20 characters. This report becomes part of the permanent case history.</small>
        {!canConclude && <div className="issue-resolution-error" role="note"><ShieldCheck size={15}/><span>Only the MD or Manager can conclude this report and mark the issue done.</span></div>}
        {resolveError && <div className="issue-resolution-error" role="alert"><CircleAlert size={15}/><span>{resolveError}</span></div>}
        <div className="issue-resolution-action">
          <p><strong>Controlled completion</strong><span>Confirm the physical item, customer ownership, quantity and final outcome before marking this case done.</span></p>
          <Button variant="primary" disabled={!canConclude || resolving || resolution.trim().length < 20} onClick={() => setResolveOpen(true)}><CheckCircle2 size={15}/>{resolving ? 'Marking done…':'Confirm resolution and mark done'}</Button>
        </div>
      </div>}
    </Card>
    <ConfirmDialog
      open={resolveOpen}
      onClose={() => !resolving && setResolveOpen(false)}
      onConfirm={() => void handleResolve()}
      title="Mark this item issue done?"
      description="The resolution report will be recorded and the case status will change to Done."
      impact="Confirm the physical item, customer ownership, quantity and final outcome. A completed case cannot be rewritten."
      phrase="RESOLVE"
      confirmLabel="Mark issue done"
      pending={resolving}/>
  </>
}

export default function CargoIssuesPage() {
  const { issueId } = useParams()
  const { cargoIssues } = useOperations()
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('Open work')
  const [reportOpen, setReportOpen] = useState(false)
  const navigate = useNavigate()
  const { hasPermission } = useAuth()
  const selected = cargoIssues.find((item) => item.id === issueId)
  const filtered = useMemo(() => cargoIssues.filter((item) => (status === 'All' || status === 'Open work' && item.status !== 'Resolved' || item.status === status) && `${item.id} ${item.type} ${item.trackingNumber} ${item.clientName} ${item.currentLocation} ${item.owner}`.toLowerCase().includes(query.toLowerCase())), [cargoIssues, query, status])
  const pages = usePagination(filtered, 10, `${query}-${status}`)
  if (selected) return <IssueDetail issue={selected}/>
  const exportRows = filtered.map((item) => ({ Case:item.id, Problem:item.type, Tracking:item.trackingNumber, Client:item.clientName, Expected:item.expectedPieces, Found:item.foundPieces, ExpectedLocation:item.expectedLocation, CurrentLocation:item.currentLocation, Owner:item.owner, Status:item.status === 'Resolved' ? 'Done':item.status, Opened:item.openedAt }))
  const statusTabs = [{ label:'Open work', value:'Open work' },{ label:'All', value:'All' },{ label:'Searching', value:'Searching' },{ label:'Found · checking', value:'Found · checking' },{ label:'Done', value:'Resolved' }]
  return <><PageHeader eyebrow="Operations · Item issues" title="Match every item to its owner and place" description="Stop wrong items, find misplaced goods and keep a full physical movement history." actions={<><ExportMenu filename="cargo-item-issues" rows={exportRows}/>{hasPermission('operations:manage') && <Button variant="primary" onClick={() => setReportOpen(true)}><Plus size={15}/>Report item issue</Button>}</>}/><div className="mini-stat-grid">{[{label:'Open work',value:String(cargoIssues.filter((item) => item.status !== 'Resolved').length),meta:'Held from normal movement',icon:CircleAlert},{label:'Physical searches',value:String(cargoIssues.filter((item) => item.type === 'Physical misplacement' && item.status !== 'Resolved').length),meta:'Last-seen trail active',icon:PackageSearch},{label:'Client item checks',value:String(cargoIssues.filter((item) => item.type === 'Client item mismatch' && item.status !== 'Resolved').length),meta:'Ownership being checked',icon:UserRoundSearch},{label:'Done',value:String(cargoIssues.filter((item) => item.status === 'Resolved').length),meta:'Resolution confirmed',icon:CheckCircle2}].map((item) => { const Icon=item.icon; return <Card className="mini-stat" key={item.label}><div className="mini-stat-head"><span>{item.label}</span><Icon size={15}/></div><strong>{item.value}</strong><small>{item.meta}</small></Card> })}</div><div className="toolbar"><div className="search-field"><Search size={15}/><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Case, tracking, client, location or owner…"/></div><div className="tabs">{statusTabs.map((item) => <button className={`tab ${status === item.value ? 'active':''}`} key={item.value} onClick={() => setStatus(item.value)}>{item.label}</button>)}</div></div><Card className="data-card">{filtered.length ? <div className="table-scroll"><table className="data-table"><thead><tr><th>Case</th><th>Problem</th><th>Tracking</th><th>Client</th><th>Piece check</th><th>Current position</th><th>Owner</th><th>State</th></tr></thead><tbody>{pages.pageItems.map((item) => <tr key={item.id} onClick={() => navigate(`/operations/item-issues/${item.id}`)}><td className="table-id">{item.id}</td><td><strong className="block text-slate-700">{item.type}</strong><small className="text-slate-400">{item.severity}</small></td><td>{item.trackingNumber}</td><td>{item.clientName}</td><td>{item.foundPieces} / {item.expectedPieces}</td><td><span className="inline-flex items-center gap-1"><MapPin size={11}/>{item.currentLocation}</span></td><td>{item.owner}</td><td><StatusPill tone={item.status === 'Resolved' ? 'green':item.severity === 'Urgent' ? 'red':'amber'}>{item.status === 'Resolved' ? 'Done':item.status}</StatusPill></td></tr>)}</tbody></table></div> : <EmptyState icon={<PackageSearch size={21}/>} eyebrow={cargoIssues.length ? 'No filter results':'Item control ready'} title={cargoIssues.length ? 'No item issues match':'No item issues reported'} description={cargoIssues.length ? 'Clear the search or choose another issue state.':'New mismatch, damage and physical-location checks will appear here with their full movement history.'} action={hasPermission('operations:manage') ? <Button variant="primary" onClick={() => setReportOpen(true)}><Plus size={14}/>Report first issue</Button> : undefined}/>}<Pagination {...pages} itemLabel="cases"/></Card><ReportIssueDrawer open={reportOpen} onClose={() => setReportOpen(false)}/></>
}
