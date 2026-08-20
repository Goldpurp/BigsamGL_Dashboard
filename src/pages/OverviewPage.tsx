import { useQuery } from '@tanstack/react-query'
import { CircleAlert, FileWarning, PackageCheck, ReceiptText, Ship, Warehouse } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Card, EmptyState, MetricCard, PageHeader, SectionHeader, SeeAll, StatusPill } from '../components/ui'
import { useApp } from '../context/AppContext'
import { useExchangeRates } from '../context/ExchangeRateContext'
import { useOperations } from '../context/OperationsContext'
import { apiClient } from '../lib/api-client'
import { branchName } from '../lib/branch-scope'
import { money } from '../lib/format'
import { reportingPeriodRange } from '../lib/reporting-period'
import { shipmentIsAtOriginWarehouse } from '../lib/shipment-stage'

interface OverviewApi {
  clients: number
  activeShipments: number
  onTheMoveShipments: number
  deliveredShipments: number
  openPickups: number
  manifestWarnings: number
  unreadNotifications: number
  financeByBranchAndCurrency: Array<{
    branchCode: string
    currency: string
    invoices: number
    invoiced: number
    collected: number
    outstanding: number
  }>
}

export default function OverviewPage() {
  const { branch, period, currency } = useApp()
  const { convert } = useExchangeRates()
  const { customerShipments, manifests, cargoIssues, invoices } = useOperations()
  const range = reportingPeriodRange(period)
  const overviewQuery = useQuery({
    queryKey:['dashboard-overview', branch, period],
    queryFn:()=>apiClient.request<OverviewApi>(`/api/dashboard/overview?from=${encodeURIComponent(range.fromIso)}&to=${encodeURIComponent(range.toIso)}`),
    staleTime:30_000,
  })

  const finance = overviewQuery.data?.financeByBranchAndCurrency ?? []
  const received = finance.length
    ? finance.reduce((sum,item)=>sum + convert(item.collected,item.currency as typeof currency,currency),0)
    : invoices.reduce((sum,item)=>sum + convert(item.amount-item.balance,item.currency,currency),0)
  const outstanding = finance.length
    ? finance.reduce((sum,item)=>sum + convert(item.outstanding,item.currency as typeof currency,currency),0)
    : invoices.reduce((sum,item)=>sum + convert(item.balance,item.currency,currency),0)
  const activeShipments = overviewQuery.data?.activeShipments
    ?? customerShipments.filter((item)=>shipmentIsAtOriginWarehouse(item, manifests)).length
  const onTheMoveShipments = overviewQuery.data?.onTheMoveShipments
    ?? customerShipments.filter((item)=>item.status === 'On the way').length
  const openIssues = cargoIssues.filter((item)=>item.status !== 'Resolved')
  const manifestAlerts = manifests.filter((manifest) =>
    !manifest.batchId ||
    !manifest.containerName ||
    cargoIssues.some((issue)=>issue.shipmentId === manifest.batchId && issue.status !== 'Resolved'))
  const currentShipments = customerShipments.filter((item) =>
    shipmentIsAtOriginWarehouse(item, manifests) || item.status === 'On the way')
  const branchLabel = branch === 'all' ? 'All branches' : branchName(branch)

  const metrics = [
    { label:'Money received', value:money(received,currency,true), change:`${finance.reduce((sum,item)=>sum+item.invoices,0) || invoices.length} invoices`, trend:'neutral' as const, detail:'recorded customer payments', tone:'green' as const, path:'/finance/payments', icon:ReceiptText },
    { label:'Customer debt', value:money(outstanding,currency,true), change:`${invoices.filter((item)=>item.balance>0).length} open`, trend:'neutral' as const, detail:'unpaid customer invoice balance', tone:'amber' as const, path:'/sales/invoices?status=outstanding', icon:CircleAlert },
    { label:'Active shipments', value:String(activeShipments), change:'At this hub', trend:'neutral' as const, detail:'bookings still in the warehouse', tone:'blue' as const, path:'/shipments?stage=warehouse', icon:Warehouse },
    { label:'On the move', value:String(onTheMoveShipments), change:'Departed', trend:'neutral' as const, detail:'shipments currently in transit', tone:'green' as const, path:'/shipments?stage=on-the-move', icon:Ship },
    { label:'Needs attention', value:String(openIssues.length + manifestAlerts.length), change:`${openIssues.length} package issues`, trend:'neutral' as const, detail:'open cargo and manifest checks', tone:'red' as const, path:'/operations/item-issues', icon:FileWarning },
  ]

  return <>
    <PageHeader
      eyebrow={`${branchLabel} · ${period}`}
      title="Operations overview"
      description="The current money, shipment and exception position for the selected branch."
    />

    {overviewQuery.isError && <div className="issue-caution mb-4" role="alert"><CircleAlert size={16}/><p><strong>Overview totals are unavailable.</strong> The detailed records below are still available; refresh after the API connection is restored.</p></div>}

    <section aria-label="Operational summary" className="metric-grid-primary">
      {metrics.map((metric,index)=><MetricCard key={metric.label} metric={metric} index={index}/>) }
    </section>

    <div className="dashboard-lower-grid mt-3.5">
      <Card>
        <SectionHeader title="Latest shipments" description="The newest invoice-linked customer shipments" action={<SeeAll to="/shipments" label="Open shipments"/>}/>
        <div className="overview-shipment-list">
          {currentShipments.slice(0,5).map((shipment)=><Link className="overview-shipment-row" to={`/shipments/${shipment.id}`} key={shipment.id}>
            <div className="exception-icon tone-blue"><Ship size={15}/></div>
            <div><strong>{shipment.id} · {shipment.customer}</strong><span>{shipment.route} · {shipment.status}</span></div>
            <div className="overview-shipment-payment"><StatusPill tone={shipment.paymentStatus === 'Paid' ? 'green' : shipment.paymentStatus === 'Partial' ? 'amber':'red'}>{shipment.paymentStatus}</StatusPill><small>{money(shipment.amountPaid,shipment.currency)} of {money(shipment.amount,shipment.currency)}</small></div>
          </Link>)}
          {!currentShipments.length && <EmptyState icon={<PackageCheck size={20}/>} title="No current shipments" description="Warehouse and in-transit shipments appear here. Arrived and delivered records remain in shipment history."/>}
        </div>
      </Card>

      <Card>
        <SectionHeader title="Action required" description="Only records that currently need attention" action={<StatusPill tone={openIssues.length + manifestAlerts.length ? 'red':'green'}>{openIssues.length + manifestAlerts.length} open</StatusPill>}/>
        <div className="overview-manifest-list">
          {openIssues.slice(0,3).map((issue)=><Link className="overview-manifest-row" to="/operations/item-issues" key={issue.id}>
            <div className="exception-icon tone-red"><CircleAlert size={15}/></div>
            <div><strong>{issue.type} · {issue.trackingNumber}</strong><span>{issue.clientName} · {issue.currentLocation}</span><small>{issue.severity}</small></div>
            <StatusPill tone="red">Check</StatusPill>
          </Link>)}
          {manifestAlerts.slice(0,Math.max(0,5-openIssues.length)).map((manifest)=><Link className="overview-manifest-row" to={`/operations/manifests/${manifest.manifestNumber}`} key={manifest.id}>
            <div className="exception-icon tone-red"><FileWarning size={15}/></div>
            <div><strong>{manifest.manifestNumber}</strong><span>{manifest.mode} · {manifest.portOfLoading} → {manifest.portOfDischarge}</span><small>Manifest details need completion</small></div>
            <StatusPill tone="red">Check</StatusPill>
          </Link>)}
          {!openIssues.length && !manifestAlerts.length && <EmptyState icon={<PackageCheck size={20}/>} title="Nothing needs attention" description="There are no open cargo issues or incomplete manifests."/>}
        </div>
      </Card>
    </div>
  </>
}
