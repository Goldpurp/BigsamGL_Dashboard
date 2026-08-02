import { ArrowLeft, ShieldX } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Card } from '../components/ui'

export default function AccessDeniedPage() {
  return <div className="grid min-h-[70vh] place-items-center"><Card className="max-w-md p-8 text-center"><div className="mx-auto grid size-14 place-items-center rounded-2xl bg-red-50 text-red-600"><ShieldX size={25} /></div><h1 className="mt-5 font-display text-2xl font-extrabold tracking-tight text-slate-800">Access denied</h1><p className="mt-2 text-[12px] leading-5 text-slate-500">Your role does not permit this workspace. Permissions are enforced by the API; changing the navigation cannot grant access.</p><Link className="button button-primary button-md mt-5" to="/overview"><ArrowLeft size={14} />Return to overview</Link></Card></div>
}
