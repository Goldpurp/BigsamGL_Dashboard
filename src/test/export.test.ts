import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPdfDocument, exportRecords } from '../lib/export'

const trackingRow = {
  Manifest:'BGL00000001MNF',
  Invoices:2,
  Method:'Air',
  Route:'Manchester -> Lagos, Nigeria',
  ShippingCompany:'DHL',
  CarrierReference:'BA200302',
  Status:'In transit',
  PublishedLocation:'London',
  ExpectedDate:'10 Aug 2026',
}

describe('PDF exports', () => {
  beforeEach(() => {
    const logo = readFileSync(new URL('../../public/brand/bigsam-logo-pdf.jpg', import.meta.url))
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok:true,
      arrayBuffer:async () => logo.buffer.slice(logo.byteOffset, logo.byteOffset + logo.byteLength),
    })))
  })
  afterEach(() => vi.unstubAllGlobals())

  it('creates a real downloadable PDF containing the exported tracking data', async () => {
    const pdf = await createPdfDocument('manifest-tracking-manchester', [trackingRow], 'manchester')
    const proofDirectory = process.env.BIGSAM_PDF_PROOF_OUTPUT_DIR
    if (proofDirectory) {
      mkdirSync(proofDirectory, { recursive:true })
      writeFileSync(join(proofDirectory, 'BigsamGL_Dashboard_Export_Design_Proof.pdf'), pdf)
    }
    const content = new TextDecoder().decode(pdf)

    expect(content.startsWith('%PDF-1.4')).toBe(true)
    expect(content).toContain('Manifest Tracking Manchester')
    expect(content).toContain('BGL00000001MNF')
    expect(content).toContain('OFFICIAL BIGSAM OPERATIONS REPORT')
    expect(content).toContain('BiGSAM Global Logistics')
    expect(content).toContain('/XObject << /Logo 5 0 R >>')
    expect(content).toContain('/GS1 6 0 R')
    expect(content).toContain('/Count 1')
    expect(content.endsWith('%%EOF')).toBe(true)
  })

  it('paginates longer exports without duplicating or losing records', async () => {
    const rows = Array.from({ length:32 }, (_, index) => ({
      ...trackingRow,
      Manifest:`BGL${String(index + 1).padStart(8, '0')}MNF`,
      PublishedLocation:`Checkpoint ${index + 1}`,
    }))
    const content = new TextDecoder().decode(await createPdfDocument('manifest-tracking', rows, 'manchester'))

    expect(content).toContain('/Count 3')
    expect(content).toContain('BGL00000001MNF')
    expect(content).toContain('BGL00000032MNF')
  })

  it('keeps currency symbols in PDF values instead of spelling out currency codes', async () => {
    const content = new TextDecoder().decode(await createPdfDocument('currency-symbols', [
      { Pound:'£120.00', Naira:'₦250,000.00', Yen:'¥480.00', Euro:'€99.00' },
    ], 'manchester'))

    expect(content).toContain('(\\243120.00)')
    expect(content).toContain('(N) Tj')
    expect(content).toContain('(\\245)')
    expect(content).toContain('(\\200)')
    expect(content).not.toContain('NGN ')
    expect(content).not.toContain('CNY ')
    expect(content).not.toContain('EUR ')
  })

  it('downloads the PDF directly instead of opening a blank print tab', async () => {
    const click = vi.fn()
    const remove = vi.fn()
    const anchor = { href:'', download:'', rel:'', click, remove }
    const appendChild = vi.fn()
    const open = vi.fn()
    const createObjectURL = vi.fn(() => 'blob:bigsam-pdf')
    const revokeObjectURL = vi.fn()

    vi.stubGlobal('document', { createElement:vi.fn(() => anchor), body:{ appendChild } })
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL })
    vi.stubGlobal('window', { open, setTimeout:(callback: () => void) => { callback();return 1 } })

    await exportRecords('pdf', 'manifest-tracking-manchester', [trackingRow], 'manchester')

    expect(open).not.toHaveBeenCalled()
    expect(createObjectURL).toHaveBeenCalledOnce()
    expect(appendChild).toHaveBeenCalledWith(anchor)
    expect(anchor.download).toBe('manifest-tracking-manchester.pdf')
    expect(click).toHaveBeenCalledOnce()
    expect(remove).toHaveBeenCalledOnce()
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:bigsam-pdf')
  })

  it('refuses an all-hubs or mixed-hub download', async () => {
    await expect(exportRecords('pdf', 'tracking', [trackingRow], 'all'))
      .rejects.toThrow('Select one hub')
    await expect(createPdfDocument('tracking', [
      { ...trackingRow, Hub:'Manchester' },
      { ...trackingRow, Hub:'Lagos' },
    ], 'manchester')).rejects.toThrow('more than one hub')
  })
})
