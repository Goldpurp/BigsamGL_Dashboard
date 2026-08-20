const printableDocumentSelector = [
  '.invoice-print-area',
  '.receipt-print-area',
  '.manifest-print-area',
].join(', ')

export function printNamedDocument(
  title: string,
  selector = printableDocumentSelector,
) {
  if (document.body.classList.contains('printing-document')) return false

  const source = document.querySelector<HTMLElement>(selector)
  if (!source) return false

  const previousTitle = document.title
  const mobilePrint = window.matchMedia?.('(max-width: 620px)').matches
    ?? window.innerWidth <= 620
  const host = document.createElement('div')
  host.className = 'print-document-host'
  if (mobilePrint) host.classList.add('print-mobile-document')
  host.setAttribute('aria-hidden', 'true')
  host.appendChild(source.cloneNode(true))
  document.body.appendChild(host)
  document.body.classList.add('printing-document')
  document.body.classList.toggle('printing-mobile-document', mobilePrint)
  document.title = title

  let cleaned = false
  let fallback: number | undefined
  const cleanup = () => {
    if (cleaned) return
    cleaned = true
    window.clearTimeout(fallback)
    window.removeEventListener('afterprint', cleanup)
    host.remove()
    document.body.classList.remove('printing-document')
    document.body.classList.remove('printing-mobile-document')
    document.title = previousTitle
  }

  window.addEventListener('afterprint', cleanup, { once: true })
  fallback = window.setTimeout(cleanup, 60_000)

  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(() => {
      try {
        window.print()
      } catch (error) {
        cleanup()
        throw error
      }
    })
  })

  return true
}
