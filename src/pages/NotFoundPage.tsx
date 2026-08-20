import { ArrowLeft, MapPinOff } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Card } from '../components/ui'

export default function NotFoundPage() {
  return <div className="grid min-h-[70vh] place-items-center"><Card className="max-w-md p-8 text-center"><div className="mx-auto grid size-14 place-items-center rounded-2xl bg-emerald-50 text-emerald-700"><MapPinOff size={25}/></div><p className="eyebrow mt-5">Control centre</p><h1 className="mt-2 font-display text-2xl font-extrabold tracking-tight text-slate-800">Page not found</h1><p className="mt-2 text-[12px] leading-5 text-slate-500">This address does not match a dashboard workspace. Return to the overview and choose a page from the navigation.</p><Link className="button button-primary button-md mt-5" to="/overview"><ArrowLeft size={14}/>Return to overview</Link></Card></div>
}
