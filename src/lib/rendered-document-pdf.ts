import { apiClient } from './api-client'

const LOGO_PATH = '/brand/bigsam-logo-transparent.png'

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.addEventListener('load', () => resolve(String(reader.result)), { once:true })
    reader.addEventListener('error', () => reject(reader.error ?? new Error('The brand asset could not be read.')), { once:true })
    reader.readAsDataURL(blob)
  })
}

async function assetDataUrl(path: string) {
  const url = new URL(path, window.location.origin)
  if (url.origin !== window.location.origin)
    throw new Error('PDF assets must come from the dashboard origin.')
  const response = await fetch(url, { credentials:'same-origin', cache:'force-cache' })
  if (!response.ok) throw new Error(`The PDF brand asset could not be loaded (${response.status}).`)
  return blobToDataUrl(await response.blob())
}

function documentCss() {
  const rules: string[] = []
  for (const sheet of Array.from(document.styleSheets)) {
    try {
      rules.push(Array.from(sheet.cssRules, (rule) => rule.cssText).join('\n'))
    } catch {
      // Cross-origin stylesheets cannot be read. The dashboard bundle is same-origin.
    }
  }
  return rules.join('\n')
}

async function inlineImages(root: HTMLElement) {
  await Promise.all(Array.from(root.querySelectorAll<HTMLImageElement>('img')).map(async (image) => {
    if (!image.src || image.src.startsWith('data:')) return
    image.src = await assetDataUrl(image.src)
    image.removeAttribute('srcset')
  }))
}

function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000)
}

/**
 * Sends an isolated clone of the visible React document to Chromium. Text,
 * borders and SVG icons remain vector; raster brand art is embedded at source
 * resolution so the API never has to fetch or screenshot it.
 */
export async function downloadRenderedDocumentPdf(
  source: HTMLElement,
  fileName: string,
) {
  const clone = source.cloneNode(true) as HTMLElement
  const receiptHistory = clone.querySelector<HTMLElement>('.invoice-receipt-history')
  receiptHistory?.classList.remove('no-print')
  clone.querySelectorAll<HTMLElement>('.no-print').forEach((element) => element.remove())
  await inlineImages(clone)

  const logoDataUrl = await assetDataUrl(LOGO_PATH)
  const css = documentCss()
  const safeTitle = fileName.replace(/\.pdf$/i, '').replace(/[&<>"']/g, (character) => ({
    '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;',
  })[character] ?? character)
  const htmlContent = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=794,initial-scale=1">
  <meta name="bigsam-pdf-layout" content="document-only">
  <meta name="bigsam-pdf-brand" content="approved">
  <title>${safeTitle}</title>
  <style>${css}</style>
  <style>
    html,body{width:210mm!important;min-width:210mm!important;margin:0!important;background:#fff!important}
    body.pdf-document-exact{position:relative!important}
    .bigsam-pdf-page-underlay{position:fixed;z-index:0;inset:0;pointer-events:none;background:radial-gradient(circle at 100% 0,rgba(17,134,106,.11) 0,rgba(17,134,106,.045) 24mm,transparent 25mm),radial-gradient(circle at 0 100%,rgba(15,43,70,.055) 0,rgba(15,43,70,.02) 29mm,transparent 30mm),linear-gradient(90deg,#0f2b46 0 55mm,#11866a 55mm 83mm,transparent 83mm) top/100% 2.4mm no-repeat!important}
    .bigsam-pdf-page-underlay::before{content:"";position:absolute;left:50%;top:51%;width:145mm;height:145mm;background:url("${logoDataUrl}") center/contain no-repeat;opacity:.045;filter:grayscale(1) contrast(1.08);transform:translate(-50%,-50%)}
    .bigsam-pdf-page-underlay::after{content:"BIGSAM GLOBAL LOGISTICS";position:absolute;left:0;right:0;bottom:6mm;color:rgba(15,43,70,.12);font:800 6px Arial,sans-serif;letter-spacing:.24em;text-align:center}
    .print-document-host{position:relative!important;z-index:1!important}
    body.pdf-document-exact .invoice-print-area{background:transparent!important}
    body.pdf-document-exact .invoice-receipt-history{display:grid!important}
    body.pdf-document-exact .invoice-print-area::before{display:none!important}
    *{print-color-adjust:exact!important;-webkit-print-color-adjust:exact!important}
  </style>
</head>
<body class="printing-document pdf-document-exact">
  <div class="bigsam-pdf-page-underlay" aria-hidden="true"></div>
  <div class="print-document-host">${clone.outerHTML}</div>
</body>
</html>`

  const controller = new AbortController()
  const timeout = window.setTimeout(() => controller.abort(), 75_000)
  try {
    const response = await apiClient.response('/api/documents/pdf', {
      method:'POST',
      headers:{ Accept:'application/pdf' },
      body:JSON.stringify({ htmlContent }),
      signal:controller.signal,
    })
    downloadBlob(await response.blob(), fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`)
  } finally {
    window.clearTimeout(timeout)
  }
}
