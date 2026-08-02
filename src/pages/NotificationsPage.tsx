import { Bell, CheckCheck, CircleAlert, PackageCheck, ShieldCheck, Target } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, Card, EmptyState, PageHeader, Pagination, StatusPill } from '../components/ui'
import { useOperations } from '../context/OperationsContext'
import { usePagination } from '../hooks/usePagination'

export default function NotificationsPage() {
  const { notifications, markRead, markAllRead } = useOperations()
  const [filter, setFilter] = useState('All')
  const navigate = useNavigate()
  const visible = notifications.filter((item) => filter === 'All' || (filter === 'Unread' ? !item.read : item.type === filter.toLowerCase()))
  const pages = usePagination(visible, 10, filter)
  const iconFor = (type:string) => type === 'shipment' ? PackageCheck : type === 'sales' ? Target : type === 'security' ? ShieldCheck : type === 'approval' ? CircleAlert : Bell
  return <>
    <PageHeader eyebrow="Notifications" title="Updates that need your attention" description="Shipment, sales, approval and security updates in one list." actions={<Button onClick={markAllRead}><CheckCheck size={15}/>Mark all as read</Button>} />
    <div className="tabs mb-3.5">{['All','Unread','Shipment','Sales','Approval','Security'].map((item) => <button key={item} className={`tab ${filter === item ? 'active' : ''}`} aria-pressed={filter === item} onClick={() => setFilter(item)}>{item}</button>)}</div>
    <Card className="notification-list overflow-hidden">
      {pages.pageItems.map((item) => {
        const Icon = iconFor(item.type)
        return <button className={`side-item notification-row ${!item.read ? 'unread' : ''}`} key={item.id} onClick={() => { markRead(item.id); navigate(item.path) }}>
          <div className={`exception-icon ${item.urgent ? 'tone-red' : 'tone-blue'}`}><Icon size={15}/></div>
          <div className="side-item-copy"><strong>{item.title}</strong><span>{item.message}</span></div>
          <div className="notification-time"><span>{item.createdAt}</span>{!item.read && <i/>}</div>
        </button>
      })}
      {!visible.length && <EmptyState icon={<Bell size={20}/>} eyebrow={notifications.length ? 'No filter results':'Inbox clear'} title={notifications.length ? 'No updates match this filter':'No updates yet'} description={notifications.length ? 'Choose All or another update type.':'Shipment, sales, approval and security updates will appear here automatically.'}/>} 
      {visible.length > 0 && <Pagination {...pages} itemLabel="updates"/>}
    </Card>
    <div className="mt-3 flex flex-wrap items-center gap-2 text-[10px] text-slate-500"><StatusPill tone="green">Live in workspace</StatusPill><span>Shipment updates created in Operations appear here straight away.</span></div>
  </>
}
