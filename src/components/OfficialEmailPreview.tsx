import { Eye, RefreshCw, ShieldCheck } from 'lucide-react'
import type { Manifest } from '../types'
import { Button } from './ui'

interface OfficialEmailPreviewProps {
  html?: string
  subject: string
  body: string
  recipientName?: string
  manifest?: Manifest
  loading?: boolean
  onRefresh: () => void
}

function manifestRoute(manifest?: Manifest) {
  if (!manifest) return 'Country route shown here'
  return `${manifest.portOfLoading || 'Origin hub'} → ${manifest.portOfDischarge || 'Destination hub'}`
}

export function OfficialEmailPreview({
  html,
  subject,
  body,
  recipientName = 'Valued customer',
  manifest,
  loading = false,
  onRefresh,
}: OfficialEmailPreviewProps) {
  return <section className="official-email-preview" aria-label="Official email template preview">
    <div className="official-email-preview-head">
      <div>
        <span><Eye size={13}/>Client view</span>
        <strong>Official email preview</strong>
        <small>Rendered by the same backend template used for Brevo delivery.</small>
      </div>
      <Button size="sm" disabled={loading} onClick={onRefresh}>
        <RefreshCw size={13}/>{loading ? 'Rendering…' : 'Refresh preview'}
      </Button>
    </div>
    {html ? <iframe
      className="official-email-preview-frame"
      title="BiGSAM official email preview"
      sandbox=""
      srcDoc={html}
    /> : <div className="official-email-preview-placeholder">
      <div className="email-template-brand"><img src="/brand/bigsam-logo-transparent.png" alt="BiGSAM Global Logistics logo"/><div><strong>BiGSAM Global Logistics</strong><small>Official client communication</small></div></div>
      <div className="email-template-copy">
        <span>Company update</span>
        <h3>{subject.trim() || 'Your shipment update will appear here'}</h3>
        <p>Dear <strong>{recipientName}</strong>,</p>
        <p>{body.trim() || 'Write your message and choose an audience to preview the exact email.'}</p>
        {manifest && <div className="email-template-manifest"><small>Shipment manifest</small><strong>{manifest.manifestNumber}</strong><span>{manifestRoute(manifest)} · {manifest.mode}</span></div>}
        <p>Kind regards,<br/><strong>BiGSAM Global Logistics Team</strong></p>
      </div>
      <div className="email-template-hubs">
        <strong>Our hub contacts</strong>
        <div><b>Manchester</b><span>1 Kay Street, Openshaw, Manchester M11 2DX, United Kingdom</span><small>+44 161 223 2750</small></div>
        <div><b>Lagos</b><span>Km 19 Agege Motor Road, Ajayi Farm Bus Stop, Ikeja Along, Lagos, Nigeria</span><small>+234 906 000 4771</small></div>
        <div><b>Guangzhou</b><span>Guangzhou service office, Guangdong, China</span><small>+86 130 7026 5260 · shipfromchina@bigsamgl.com</small></div>
      </div>
      <div className="email-template-private"><ShieldCheck size={14}/>Each client receives a separate email. Other customer details are never exposed.</div>
    </div>}
  </section>
}
