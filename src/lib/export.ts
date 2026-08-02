import { strToU8, zipSync } from 'fflate'
import { BRAND_LOGO_PATH } from '../components/BrandLogo'
import { companyDocumentInfo, documentIssuerFromRows } from './company'

export type ExportFormat = 'csv' | 'excel' | 'word' | 'json' | 'pdf'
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

function exportMeta(title: string, rows: Row[]) {
  const issuer = documentIssuerFromRows(rows)
  const branchLabel = issuer.branch ? `${issuer.branch.name} branch` : 'All branches'
  const address = issuer.branch?.address ?? 'Manchester · Lagos · Guangzhou'
  const phone = issuer.branch?.phone ?? companyDocumentInfo.email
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

export function createExcelWorkbook(title: string, rows: Row[]) {
  const headers = Object.keys(rows[0] ?? {})
  const lastColumn = columnName(Math.max(0, headers.length - 1))
  const lastRow = rows.length + 7
  const meta = exportMeta(title, rows)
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

export function createWordDocument(title: string, rows: Row[]) {
  const headers = Object.keys(rows[0] ?? {})
  const meta = exportMeta(title, rows)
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

function tableMarkup(title: string, rows: Row[]) {
  const headers = Object.keys(rows[0] ?? {})
  const meta = exportMeta(title, rows)
  const escape = (value: CellValue) => xml(value)
  return `<html><head><meta charset="utf-8"><title>${escape(title)}</title><style>@page{size:A4 landscape;margin:12mm}*{box-sizing:border-box}body{font-family:Arial,sans-serif;color:#24324a;padding:0;margin:0;background:#fff}.doc-head{display:flex;align-items:flex-start;justify-content:space-between;gap:24px;padding:18px 0;border-bottom:3px solid #0f2b46}.brand{display:flex;align-items:center;gap:14px}.brand img{width:88px;height:72px;object-fit:contain}.brand strong{display:block;font-size:22px;color:#0f2b46}.brand span{display:block;margin-top:4px;color:#11866a;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.08em}.doc-title{text-align:right}.doc-title h1{margin:0;color:#0f2b46;font-size:22px}.doc-title p{margin:6px 0 0;color:#64748b;font-size:11px}.issuer{display:grid;grid-template-columns:1.25fr 1fr 1fr;gap:12px;margin:14px 0;padding:12px;border:1px solid #dce5e1;border-radius:12px;background:#f8fbfa}.issuer span{display:block;color:#7b8794;font-size:9px;text-transform:uppercase;font-weight:700}.issuer strong{display:block;margin-top:4px;color:#22324a;font-size:12px}.issuer p{margin:4px 0 0;color:#64748b;font-size:10px;line-height:1.4}table{width:100%;border-collapse:collapse;font-size:10px}th{background:#11866a;color:white;text-align:left;text-transform:uppercase;letter-spacing:.04em}th,td{border:1px solid #dce5e1;padding:7px;vertical-align:top}tbody tr:nth-child(even){background:#f8fbfa}.foot{display:flex;justify-content:space-between;margin-top:14px;padding-top:10px;border-top:1px solid #dce5e1;color:#7b8794;font-size:9px}</style></head><body><header class="doc-head"><div class="brand"><img src="${BRAND_LOGO_PATH}" alt="${escape(companyDocumentInfo.name)}"><div><strong>${escape(companyDocumentInfo.name)}</strong><span>${escape(companyDocumentInfo.tagline)}</span></div></div><div class="doc-title"><h1>${escape(title)}</h1><p>${escape(meta.generatedAt)} · ${escape(meta.recordCount)}</p></div></header><section class="issuer"><div><span>Issued by</span><strong>${escape(meta.branchLabel)}</strong><p>${escape(meta.address)}</p></div><div><span>Contact</span><strong>${escape(companyDocumentInfo.email)}</strong><p>${escape(meta.phone)} · ${escape(companyDocumentInfo.website)}</p></div><div><span>Company</span><strong>${escape(companyDocumentInfo.companyNumber)}</strong><p>${escape(companyDocumentInfo.vatNumber)}</p></div></section><table><thead><tr>${headers.map((header) => `<th>${escape(header)}</th>`).join('')}</tr></thead><tbody>${rows.map((row) => `<tr>${headers.map((header) => `<td>${escape(row[header])}</td>`).join('')}</tr>`).join('')}</tbody></table><footer class="foot"><span>System-generated from BiGSAM Control Centre</span><span>Check branch scope and document numbers before sharing</span></footer></body></html>`
}

export function exportRecords(format: ExportFormat, filename: string, rows: Row[]) {
  if (!rows.length) throw new Error('There is no data to download.')
  const cleanName = cleanFilename(filename)
  const headers = Object.keys(rows[0])
  if (format === 'csv') {
    const csv = [headers, ...rows.map((row) => headers.map((header) => safeCell(row[header])))].map((line) => line.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(',')).join('\r\n')
    download(`\ufeff${csv}`, 'text/csv;charset=utf-8', `${cleanName}.csv`)
  } else if (format === 'excel') {
    download(createExcelWorkbook(filename, rows), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', `${cleanName}.xlsx`)
  } else if (format === 'word') {
    download(createWordDocument(filename, rows), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', `${cleanName}.docx`)
  } else if (format === 'json') {
    const meta = exportMeta(filename, rows)
    download(JSON.stringify({ company:companyDocumentInfo.name, issuedBy:meta.branchLabel, address:meta.address, contact:meta.contact, generatedAt:meta.generatedAt, recordCount:rows.length, records:rows }, null, 2), 'application/json', `${cleanName}.json`)
  } else {
    const printWindow = window.open('', '_blank', 'noopener,noreferrer')
    if (!printWindow) throw new Error('Allow pop-ups to print or save as PDF.')
    printWindow.document.write(tableMarkup(filename, rows))
    printWindow.document.close()
    printWindow.print()
  }
}
