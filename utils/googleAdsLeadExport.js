import * as XLSX from 'xlsx'

const headers = ['Name', 'Email', 'Phone Number']

export const createLeadExportRows = (leads = []) => ({
  headers,
  rows: leads.map((lead) => [
    lead?.contact?.name || '',
    lead?.contact?.email || '',
    lead?.contact?.phone || '',
  ]),
})

const csvValue = (value) => {
  const text = String(value ?? '')
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

export const createLeadCsv = (leads) => {
  const { headers, rows } = createLeadExportRows(leads)
  return [headers, ...rows].map((row) => row.map(csvValue).join(',')).join('\r\n') + '\r\n'
}

const download = (blob, filename) => {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(url), 0)
}

export const downloadLeadsCsv = (leads, filename) => download(new Blob([createLeadCsv(leads)], { type: 'text/csv;charset=utf-8' }), filename)

export const createLeadXlsx = (leads) => {
  const { headers, rows } = createLeadExportRows(leads)
  const sheet = XLSX.utils.aoa_to_sheet([headers, ...rows])
  sheet['!cols'] = [{ wch: 28 }, { wch: 34 }, { wch: 22 }]
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, sheet, 'Google Ads Leads')
  return XLSX.write(workbook, { bookType: 'xlsx', type: 'array' })
}

export const downloadLeadsXlsx = (leads, filename) => download(new Blob([createLeadXlsx(leads)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), filename)
