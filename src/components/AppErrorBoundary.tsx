import { Component, type ErrorInfo, type ReactNode } from 'react'
import { AlertTriangle, RefreshCw } from 'lucide-react'
import { BrandMark } from './BrandLogo'

interface Props { children:ReactNode }
interface State { failed:boolean }

export class AppErrorBoundary extends Component<Props,State> {
  state:State={failed:false}

  static getDerivedStateFromError():State { return {failed:true} }

  componentDidCatch(error:Error,info:ErrorInfo){
    if(import.meta.env.DEV) console.error('BiGSAM dashboard render failed',error,info)
  }

  render(){
    if(!this.state.failed)return this.props.children
    return <main className="fatal-error-page"><div className="fatal-error-card"><BrandMark/><div className="fatal-error-icon"><AlertTriangle size={21}/></div><p className="eyebrow">Page recovery</p><h1>This page could not finish loading</h1><p>No data was submitted. Reload the dashboard, then try the action again. If the problem continues, send the time and page name to an administrator.</p><button className="button button-primary button-md" onClick={()=>window.location.reload()}><RefreshCw size={15}/>Reload dashboard</button></div></main>
  }
}
