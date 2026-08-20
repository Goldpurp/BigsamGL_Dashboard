import { strToU8, zipSync } from 'fflate'
import { companyDocumentInfo, documentIssuerFromRows } from './company'
import type { BranchId } from '../types'
import type { OperatingBranchId } from './branch-scope'

export type ExportFormat = 'excel' | 'word' | 'pdf'
type CellValue = string | number | boolean | null | undefined
type Row = Record<string, CellValue>

function safeCell(value: CellValue) {
  const text = value == null ? '' : String(value)
  return /^[=+@-]/.test(text) ? `'${text}` : text
}

function xml(value: CellValue) {
  return safeCell(value)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;')
}

function cleanFilename(filename: string) {
  return filename.replace(/[^a-z0-9-_]/gi, '-').replace(/-+/g, '-').toLowerCase()
}

function download(content: BlobPart, mime: string, filename: string) {
  const url = URL.createObjectURL(new Blob([content], { type:mime }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.rel = 'noopener'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function columnName(index: number) {
  let current = index + 1
  let name = ''
  while (current > 0) {
    const remainder = (current - 1) % 26
    name = String.fromCharCode(65 + remainder) + name
    current = Math.floor((current - 1) / 26)
  }
  return name
}

function spreadsheetStyle(header: string, value: CellValue) {
  if (typeof value !== 'number') return 0
  const lower = header.toLowerCase()
  if (/(amount|balance|price|cost|spend|paid|left|total|value|debit|credit)/.test(lower)) return 4
  return Number.isInteger(value) ? 5 : 4
}

function excelCell(reference: string, value: CellValue, style = 0) {
  if (typeof value === 'number' && Number.isFinite(value)) return `<c r="${reference}" s="${style}" t="n"><v>${value}</v></c>`
  if (typeof value === 'boolean') return `<c r="${reference}" s="${style}" t="b"><v>${value ? 1 : 0}</v></c>`
  return `<c r="${reference}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${xml(value)}</t></is></c>`
}

function exportMeta(title: string, rows: Row[], branch: OperatingBranchId) {
  const issuer = documentIssuerFromRows(rows, branch)
  const branchLabel = `${issuer.branch.name} hub`
  const address = issuer.branch.address
  const phone = issuer.branch.phone
  const generatedAt = new Date().toLocaleString()
  return {
    title,
    branchLabel,
    address,
    phone,
    generatedAt,
    recordCount: `${rows.length} record${rows.length === 1 ? '' : 's'}`,
    line: `${companyDocumentInfo.name} · ${branchLabel} · ${address}`,
    contact: `${companyDocumentInfo.email} · ${companyDocumentInfo.website} · ${phone}`,
  }
}

export function createExcelWorkbook(title: string, rows: Row[], branch: OperatingBranchId) {
  const headers = Object.keys(rows[0] ?? {})
  const lastColumn = columnName(Math.max(0, headers.length - 1))
  const lastRow = rows.length + 7
  const meta = exportMeta(title, rows, branch)
  const sheetName = title.replace(/[\\/*?:[\]]/g, ' ').trim().slice(0, 31) || 'Report'
  const widths = headers.map((header) => {
    const maximum = rows.reduce((longest, row) => Math.max(longest, safeCell(row[header]).length), header.length)
    return Math.min(46, Math.max(11, maximum + 2))
  })
  const dataRows = rows.map((row, rowIndex) => {
    const number = rowIndex + 8
    const cells = headers.map((header, columnIndex) => excelCell(`${columnName(columnIndex)}${number}`, row[header], spreadsheetStyle(header, row[header]))).join('')
    return `<row r="${number}"${rowIndex % 2 ? ' s="1" customFormat="1"' : ''}>${cells}</row>`
  }).join('')
  const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <dimension ref="A1:${lastColumn}${lastRow}"/>
  <sheetViews><sheetView workbookViewId="0" showGridLines="0"><pane ySplit="7" topLeftCell="A8" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A8" sqref="A8"/></sheetView></sheetViews>
  <sheetFormatPr defaultRowHeight="18"/>
  <cols>${widths.map((width, index) => `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`).join('')}</cols>
  <sheetData>
    <row r="1" ht="30" customHeight="1">${excelCell('A1', companyDocumentInfo.name, 1)}</row>
    <row r="2" ht="22" customHeight="1">${excelCell('A2', title, 6)}</row>
    <row r="3" ht="20" customHeight="1">${excelCell('A3', `Issued by ${meta.branchLabel}`, 2)}</row>
    <row r="4" ht="20" customHeight="1">${excelCell('A4', meta.address, 2)}</row>
    <row r="5" ht="20" customHeight="1">${excelCell('A5', `${meta.contact} · ${companyDocumentInfo.companyNumber} · ${companyDocumentInfo.vatNumber}`, 2)}</row>
    <row r="6" ht="20" customHeight="1">${excelCell('A6', `Generated ${meta.generatedAt} · ${meta.recordCount}`, 2)}</row>
    <row r="7" ht="25" customHeight="1">${headers.map((header, index) => excelCell(`${columnName(index)}7`, header, 3)).join('')}</row>
    ${dataRows}
  </sheetData>
  <autoFilter ref="A7:${lastColumn}${lastRow}"/>
  <mergeCells count="6"><mergeCell ref="A1:${lastColumn}1"/><mergeCell ref="A2:${lastColumn}2"/><mergeCell ref="A3:${lastColumn}3"/><mergeCell ref="A4:${lastColumn}4"/><mergeCell ref="A5:${lastColumn}5"/><mergeCell ref="A6:${lastColumn}6"/></mergeCells>
  <pageMargins left="0.25" right="0.25" top="0.5" bottom="0.5" header="0.2" footer="0.2"/>
  <pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/>
</worksheet>`
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.00;[Red]-#,##0.00"/></numFmts>
  <fonts count="5">
    <font><sz val="10"/><name val="Aptos"/></font>
    <font><b/><sz val="18"/><color rgb="FFFFFFFF"/><name val="Aptos Display"/></font>
    <font><sz val="10"/><color rgb="FF64748B"/><name val="Aptos"/></font>
    <font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Aptos"/></font>
    <font><b/><sz val="14"/><color rgb="FF0F2B46"/><name val="Aptos Display"/></font>
  </fonts>
  <fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0F2B46"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FF11866A"/><bgColor indexed="64"/></patternFill></fill></fills>
  <borders count="2"><border/><border><left style="thin"><color rgb="FFDCE5E1"/></left><right style="thin"><color rgb="FFDCE5E1"/></right><top style="thin"><color rgb="FFDCE5E1"/></top><bottom style="thin"><color rgb="FFDCE5E1"/></bottom><diagonal/></border></borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="7">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center"/></xf>
    <xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="center"/></xf>
    <xf numFmtId="0" fontId="3" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
    <xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="1" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="4" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="center"/></xf>
  </cellXfs>
  <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`
  const generatedAt = new Date().toISOString()
  const files: Record<string, Uint8Array> = {
    '[Content_Types].xml':strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>`),
    '_rels/.rels':strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>`),
    'xl/workbook.xml':strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView/></bookViews><sheets><sheet name="${xml(sheetName)}" sheetId="1" r:id="rId1"/></sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`),
    'xl/_rels/workbook.xml.rels':strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`),
    'xl/worksheets/sheet1.xml':strToU8(sheet),
    'xl/styles.xml':strToU8(styles),
    'docProps/core.xml':strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${xml(title)}</dc:title><dc:creator>BiGSAM Global Logistics</dc:creator><cp:lastModifiedBy>BiGSAM Global Logistics</cp:lastModifiedBy><dcterms:created xsi:type="dcterms:W3CDTF">${generatedAt}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${generatedAt}</dcterms:modified></cp:coreProperties>`),
    'docProps/app.xml':strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes"><Application>BiGSAM Control Centre</Application><AppVersion>1.0</AppVersion></Properties>`),
  }
  return zipSync(files, { level:6 })
}

function wordParagraph(value: CellValue, bold = false, size = 18, color = '24324A', shading?: string) {
  return `<w:p>${shading ? `<w:pPr><w:shd w:fill="${shading}"/></w:pPr>` : ''}<w:r><w:rPr>${bold ? '<w:b/>' : ''}<w:color w:val="${color}"/><w:sz w:val="${size}"/></w:rPr><w:t xml:space="preserve">${xml(value)}</w:t></w:r></w:p>`
}

export function createWordDocument(title: string, rows: Row[], branch: OperatingBranchId) {
  const headers = Object.keys(rows[0] ?? {})
  const meta = exportMeta(title, rows, branch)
  const tableRow = (values: CellValue[], header = false) => `<w:tr>${values.map((value) => `<w:tc><w:tcPr>${header ? '<w:shd w:fill="11866A"/>' : ''}</w:tcPr>${wordParagraph(value, header, header ? 18 : 16, header ? 'FFFFFF' : '334155')}</w:tc>`).join('')}</w:tr>`
  const document = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${wordParagraph(companyDocumentInfo.name, true, 34, 'FFFFFF', '0F2B46')}${wordParagraph(companyDocumentInfo.tagline, false, 17, 'D5F2E8', '0F2B46')}${wordParagraph(title, true, 28, '0F2B46')}${wordParagraph(`Issued by ${meta.branchLabel}`, true, 18, '11866A')}${wordParagraph(meta.address, false, 18, '334155')}${wordParagraph(`${meta.contact} · ${companyDocumentInfo.companyNumber} · ${companyDocumentInfo.vatNumber}`, false, 16, '64748B')}${wordParagraph(`Generated ${meta.generatedAt} · ${meta.recordCount}`, false, 16, '64748B')}<w:p/><w:tbl><w:tblPr><w:tblW w:w="0" w:type="auto"/><w:tblLayout w:type="autofit"/><w:tblBorders><w:top w:val="single" w:sz="4" w:color="DCE5E1"/><w:left w:val="single" w:sz="4" w:color="DCE5E1"/><w:bottom w:val="single" w:sz="4" w:color="DCE5E1"/><w:right w:val="single" w:sz="4" w:color="DCE5E1"/><w:insideH w:val="single" w:sz="4" w:color="DCE5E1"/><w:insideV w:val="single" w:sz="4" w:color="DCE5E1"/></w:tblBorders></w:tblPr>${tableRow(headers, true)}${rows.map((row) => tableRow(headers.map((header) => row[header]))).join('')}</w:tbl><w:p/><w:p><w:r><w:rPr><w:color w:val="94A3B8"/><w:sz w:val="14"/></w:rPr><w:t xml:space="preserve">System-generated from BiGSAM Control Centre. Check branch scope, dates and document numbers before sharing.</w:t></w:r></w:p><w:sectPr><w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/><w:pgMar w:top="720" w:right="540" w:bottom="720" w:left="540" w:header="360" w:footer="360" w:gutter="0"/></w:sectPr></w:body></w:document>`
  const files: Record<string, Uint8Array> = {
    '[Content_Types].xml':strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>`),
    '_rels/.rels':strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>`),
    'word/document.xml':strToU8(document),
    'word/_rels/document.xml.rels':strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>`),
    'word/styles.xml':strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Aptos" w:hAnsi="Aptos"/></w:rPr></w:rPrDefault></w:docDefaults></w:styles>`),
    'docProps/core.xml':strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${xml(title)}</dc:title><dc:creator>BiGSAM Global Logistics</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${new Date().toISOString()}</dcterms:created></cp:coreProperties>`),
    'docProps/app.xml':strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>BiGSAM Control Centre</Application></Properties>`),
  }
  return zipSync(files, { level:6 })
}

function pdfSafe(value: CellValue) {
  return safeCell(value)
    .replaceAll('\u00a3', '\\243')
    .replaceAll('\u20a6', 'NGN ')
    .replaceAll('\u20ac', 'EUR ')
    .replaceAll('\u00a5', 'CNY ')
    .replace(/[\u2010-\u2015]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[^\x20-\x7E\\]/g, ' ')
    .replace(/\\(?!243)/g, '\\\\')
    .replace(/([()])/g, '\\$1')
    .replace(/\s+/g, ' ')
    .trim()
}

function pdfText(value: CellValue, x: number, y: number, size = 8, bold = false, color = '0.13 0.20 0.29') {
  const source = safeCell(value)
  const runs = source.split(/([₦¥€])/)
  let cursor = x
  let output = ''
  for (const run of runs) {
    if (!run) continue
    if (run === '₦') {
      output += `BT /${bold ? 'F2':'F1'} ${size} Tf ${color} rg ${cursor.toFixed(2)} ${y.toFixed(2)} Td (N) Tj ET\n`
      output += pdfLine(cursor - size * 0.04, y + size * 0.30, cursor + size * 0.70, y + size * 0.30, color)
      output += pdfLine(cursor - size * 0.04, y + size * 0.53, cursor + size * 0.70, y + size * 0.53, color)
      cursor += size * 0.72
      continue
    }
    if (run === '¥' || run === '€') {
      output += `BT /${bold ? 'F2':'F1'} ${size} Tf ${color} rg ${cursor.toFixed(2)} ${y.toFixed(2)} Td (${run === '¥' ? '\\245':'\\200'}) Tj ET\n`
      cursor += size * 0.62
      continue
    }
    output += `BT /${bold ? 'F2':'F1'} ${size} Tf ${color} rg ${cursor.toFixed(2)} ${y.toFixed(2)} Td (${pdfSafe(run)}) Tj ET\n`
    cursor += safeCell(run).length * size * 0.50
  }
  return output
}

function pdfRect(x: number, y: number, width: number, height: number, color: string) {
  return `${color} rg ${x.toFixed(2)} ${y.toFixed(2)} ${width.toFixed(2)} ${height.toFixed(2)} re f\n`
}

function pdfLine(x1: number, y1: number, x2: number, y2: number, color = '0.84 0.89 0.87') {
  return `${color} RG 0.6 w ${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S\n`
}

function humanTitle(value: string) {
  return value
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase())
}

function fitPdfLines(value: CellValue, width: number, fontSize: number) {
  const text = safeCell(value).replace(/\s+/g, ' ').trim()
  if (!text) return ['-']
  const capacity = Math.max(5, Math.floor((width - 10) / (fontSize * 0.52)))
  const words = text.split(' ')
  const lines: string[] = []
  let current = ''
  for (const word of words) {
    const chunks = word.length > capacity
      ? Array.from({ length:Math.ceil(word.length / capacity) }, (_, index) => word.slice(index * capacity, (index + 1) * capacity))
      : [word]
    for (const chunk of chunks) {
      const next = current ? `${current} ${chunk}`:chunk
      if (next.length <= capacity) {
        current = next
        continue
      }
      if (current) lines.push(current)
      current = chunk
    }
  }
  if (current) lines.push(current)
  return lines.length ? lines:['-']
}

function concatBytes(parts: Uint8Array[]) {
  const output = new Uint8Array(parts.reduce((length, part) => length + part.length, 0))
  let offset = 0
  parts.forEach((part) => { output.set(part, offset); offset += part.length })
  return output
}

function buildPdf(objects: Array<string | Uint8Array>) {
  const chunks: Uint8Array[] = [strToU8('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n')]
  const offsets = [0]
  let length = chunks[0].length
  objects.forEach((object, index) => {
    offsets.push(length)
    const bytes = typeof object === 'string' ? strToU8(object) : object
    const chunk = concatBytes([
      strToU8(`${index + 1} 0 obj\n`),
      bytes,
      strToU8('\nendobj\n'),
    ])
    chunks.push(chunk)
    length += chunk.length
  })
  const xref = strToU8(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.slice(1).map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info ${objects.length} 0 R >>\nstartxref\n${length}\n%%EOF`)
  chunks.push(xref)
  return concatBytes(chunks)
}

async function loadPdfLogoObject() {
  const response = await fetch('/brand/bigsam-logo-pdf.jpg', {
    credentials:'same-origin',
    cache:'force-cache',
  })
  if (!response.ok) throw new Error('The approved BiGSAM PDF logo could not be loaded.')
  const logo = new Uint8Array(await response.arrayBuffer())
  return concatBytes([
    strToU8(`<< /Type /XObject /Subtype /Image /Width 504 /Height 496 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${logo.length} >>\nstream\n`),
    logo,
    strToU8('\nendstream'),
  ])
}

export async function createPdfDocument(title: string, rows: Row[], branch: OperatingBranchId) {
  if (!rows.length) throw new Error('There is no data to download.')
  const headers = Object.keys(rows[0] ?? {})
  const meta = exportMeta(title, rows, branch)
  const pageWidth = 842
  const pageHeight = 595
  const margin = 30
  const tableWidth = pageWidth - (margin * 2)
  const fontSize = headers.length <= 6 ? 7.5:headers.length <= 9 ? 6.25:5.2
  const lengthWeights = headers.map((header) => {
    const longest = rows.reduce((length, row) => Math.max(length, safeCell(row[header]).length), header.length)
    return Math.max(7, Math.min(24, longest))
  })
  const weightTotal = lengthWeights.reduce((sum, weight) => sum + weight, 0)
  const widths = lengthWeights.map((weight) => tableWidth * (weight / weightTotal))
  const lineHeight = 9
  const tableTop = 448
  const tableBottom = 60
  const headerLines = headers.map((header, index) => fitPdfLines(humanTitle(header).toUpperCase(), widths[index], fontSize))
  const headerHeight = Math.max(32, 14 + Math.max(...headerLines.map((lines) => lines.length)) * lineHeight)
  const minimumRowHeight = headers.length <= 6 ? 31:28
  const rowLayouts = rows.map((row) => {
    const lines = headers.map((header, index) => fitPdfLines(row[header], widths[index], fontSize))
    return {
      lines,
      height:Math.max(minimumRowHeight, 14 + Math.max(...lines.map((value) => value.length)) * lineHeight),
    }
  })
  type RowLayout = (typeof rowLayouts)[number]
  const pageRows: RowLayout[][] = []
  let currentPage: RowLayout[] = []
  let currentHeight = 0
  const availableHeight = tableTop - headerHeight - tableBottom
  rowLayouts.forEach((layout) => {
    if (currentPage.length > 0 && currentHeight + layout.height > availableHeight) {
      pageRows.push(currentPage)
      currentPage = []
      currentHeight = 0
    }
    currentPage.push(layout)
    currentHeight += layout.height
  })
  if (currentPage.length) pageRows.push(currentPage)
  const objects: Array<string | Uint8Array> = [
    '',
    '',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
    await loadPdfLogoObject(),
    '<< /Type /ExtGState /CA 0.05 /ca 0.05 >>',
  ]
  const pageIds: number[] = []

  pageRows.forEach((records, pageIndex) => {
    let stream = ''
    stream += pdfRect(0, 0, pageWidth, pageHeight, '1 1 1')
    // The approved logo is embedded once and drawn on every PDF page as both the
    // official header mark and a restrained watermark.
    stream += pdfRect(0, pageHeight - 7, pageWidth, 7, '0.06 0.17 0.27')
    stream += pdfRect(0, pageHeight - 7, 174, 7, '0.07 0.53 0.42')
    stream += pdfRect(pageWidth - 126, pageHeight - 88, 126, 81, '0.94 0.98 0.96')
    stream += pdfRect(0, 0, 74, 40, '0.96 0.98 0.97')
    stream += 'q /GS1 gs 148 0 0 146 347 218 cm /Logo Do Q\n'
    stream += pdfRect(margin, 515, tableWidth, 50, '0.06 0.17 0.27')
    stream += pdfRect(margin, 515, 6, 50, '0.07 0.53 0.42')
    stream += 'q 40 0 0 39 40 521 cm /Logo Do Q\n'
    stream += pdfText(companyDocumentInfo.name, margin + 58, 544, 16, true, '1 1 1')
    stream += pdfText(companyDocumentInfo.tagline.toUpperCase(), margin + 58, 529, 7, true, '0.55 0.92 0.82')
    stream += pdfText(humanTitle(title), pageWidth - 300, 544, 13, true, '1 1 1')
    stream += pdfText(`Page ${pageIndex + 1} of ${pageRows.length}`, pageWidth - 300, 529, 7, false, '0.83 0.89 0.93')
    stream += pdfRect(margin, 463, tableWidth, 38, '0.96 0.98 0.97')
    stream += pdfText(`Issued by ${meta.branchLabel}`, margin + 12, 486, 8, true)
    stream += pdfText(meta.address, margin + 12, 473, 6.5, false, '0.39 0.47 0.55')
    stream += pdfText('OFFICIAL BIGSAM OPERATIONS REPORT', 430, 497, 6, true, '0.07 0.53 0.42')
    stream += pdfText(`${meta.recordCount} - generated ${meta.generatedAt}`, 430, 486, 7, true)
    stream += pdfText(`${companyDocumentInfo.email} - ${meta.phone}`, 430, 473, 6.5, false, '0.39 0.47 0.55')

    stream += pdfRect(margin, tableTop - headerHeight, tableWidth, headerHeight, '0.07 0.53 0.42')
    let x = margin
    headers.forEach((_header, index) => {
      headerLines[index].forEach((line, lineIndex) => {
        stream += pdfText(line, x + 5, tableTop - 13 - (lineIndex * 9), fontSize, true, '1 1 1')
      })
      if (index) stream += pdfLine(x, tableTop - headerHeight, x, tableTop, '0.24 0.67 0.58')
      x += widths[index]
    })

    let cursorTop = tableTop - headerHeight
    records.forEach((layout, rowIndex) => {
      const top = cursorTop
      const bottom = top - layout.height
      if (rowIndex % 2) stream += pdfRect(margin, bottom, tableWidth, layout.height, '0.97 0.99 0.98')
      stream += pdfLine(margin, bottom, margin + tableWidth, bottom)
      let cellX = margin
      headers.forEach((_header, columnIndex) => {
        const lines = layout.lines[columnIndex]
        lines.forEach((line, lineIndex) => {
          stream += pdfText(line, cellX + 5, top - 11 - (lineIndex * 9), fontSize, columnIndex === 0)
        })
        if (columnIndex) stream += pdfLine(cellX, bottom, cellX, top)
        cellX += widths[columnIndex]
      })
      cursorTop = bottom
    })

    stream += pdfLine(margin, 47, margin + tableWidth, 47, '0.06 0.17 0.27')
    stream += pdfText('BiGSAM Global Logistics - secure system-generated document', margin, 31, 6.5, true, '0.31 0.39 0.46')
    stream += pdfText(`${companyDocumentInfo.website} - ${companyDocumentInfo.companyNumber} - ${companyDocumentInfo.vatNumber}`, 430, 31, 6.5, false, '0.39 0.47 0.55')

    const pageId = objects.length + 1
    const streamId = pageId + 1
    pageIds.push(pageId)
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> /XObject << /Logo 5 0 R >> /ExtGState << /GS1 6 0 R >> >> /Contents ${streamId} 0 R >>`)
    objects.push(`<< /Length ${strToU8(stream).length} >>\nstream\n${stream}endstream`)
  })

  const infoId = objects.length + 1
  objects[0] = '<< /Type /Catalog /Pages 2 0 R >>'
  objects[1] = `<< /Type /Pages /Count ${pageIds.length} /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] >>`
  objects.push(`<< /Title (${pdfSafe(humanTitle(title))}) /Author (${pdfSafe(companyDocumentInfo.name)}) /Creator (BiGSAM Control Centre) /Producer (BiGSAM PDF Export) >>`)
  if (infoId !== objects.length) throw new Error('The PDF document could not be finalized.')
  return buildPdf(objects)
}

export async function exportRecords(
  format: ExportFormat,
  filename: string,
  rows: Row[],
  branch: BranchId,
) {
  if (!rows.length) throw new Error('There is no data to download.')
  if (branch === 'all') {
    throw new Error('Select one hub before downloading data.')
  }
  const cleanName = cleanFilename(filename)
  if (format === 'excel') {
    download(createExcelWorkbook(filename, rows, branch), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', `${cleanName}.xlsx`)
  } else if (format === 'word') {
    download(createWordDocument(filename, rows, branch), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', `${cleanName}.docx`)
  } else {
    download(await createPdfDocument(filename, rows, branch), 'application/pdf', `${cleanName}.pdf`)
  }
}
