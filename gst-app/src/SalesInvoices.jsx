import { useEffect, useRef, useState } from 'react'
import * as XLSX from 'xlsx'
import {
  bulkUploadSalesInvoices,
  createSalesInvoice,
  fetchGstr1Json,
  fetchSalesInvoices,
} from './api'

const EMPTY_FORM = {
  customerName: '',
  customerGstin: '',
  invoiceNumber: '',
  invoiceDate: '',
  placeOfSupply: '',
  taxableValue: '',
  igst: '0',
  cgst: '0',
  sgst: '0',
}

const MONTH_MAP = {
  jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06',
  jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12',
}

function derivePeriodAndFy(isoDate) {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
    return { invoicePeriod: '', financialYear: '' }
  }
  const [yStr, mStr] = isoDate.split('-')
  const year = Number(yStr)
  const month = Number(mStr)
  const startYear = month >= 4 ? year : year - 1
  const endShort = String((startYear + 1) % 100).padStart(2, '0')
  return {
    invoicePeriod: `${yStr}-${mStr}`,
    financialYear: `${startYear}-${endShort}`,
  }
}

function parseExcelDate(value) {
  if (value === null || value === undefined || value === '') return ''
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const y = value.getFullYear()
    const m = String(value.getMonth() + 1).padStart(2, '0')
    const d = String(value.getDate()).padStart(2, '0')
    return `${y}-${m}-${d}`
  }
  if (typeof value === 'number') {
    const parsed = XLSX.SSF.parse_date_code(value)
    if (parsed && parsed.y && parsed.m && parsed.d) {
      return `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`
    }
  }
  const str = String(value).trim()
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str

  const dmyText = str.match(/^(\d{1,2})[-\s/]([A-Za-z]{3})[-\s/](\d{4})$/)
  if (dmyText) {
    const m = MONTH_MAP[dmyText[2].toLowerCase()]
    if (m) return `${dmyText[3]}-${m}-${dmyText[1].padStart(2, '0')}`
  }

  const dmyNum = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/)
  if (dmyNum) {
    return `${dmyNum[3]}-${dmyNum[2].padStart(2, '0')}-${dmyNum[1].padStart(2, '0')}`
  }

  return str
}

function parseAmount(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0
  if (!value) return 0
  const cleaned = String(value).replace(/[₹,\s]/g, '')
  const num = Number(cleaned)
  return Number.isFinite(num) ? num : 0
}

function normalizeKey(key) {
  return String(key || '').toLowerCase().replace(/[^a-z0-9]/g, '')
}

function pickField(rowMap, candidates) {
  for (const c of candidates) {
    if (rowMap[c] !== undefined && rowMap[c] !== '') return rowMap[c]
  }
  return ''
}

function formatInr(amount) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(Number(amount) || 0)
}

function SalesInvoices({ selectedBusiness }) {
  const [entries, setEntries] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [uploadErrors, setUploadErrors] = useState([])

  const [periodFilter, setPeriodFilter] = useState('')
  const [fyFilter, setFyFilter] = useState('')

  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState(EMPTY_FORM)
  const [submitting, setSubmitting] = useState(false)
  const [uploading, setUploading] = useState(false)

  const fileInputRef = useRef(null)

  async function loadEntries(period = periodFilter, fy = fyFilter) {
    if (!selectedBusiness?.id) return
    setLoading(true)
    setError('')
    try {
      const data = await fetchSalesInvoices(selectedBusiness.id, {
        period: period.trim(),
        financialYear: fy.trim(),
      })
      setEntries(data)
    } catch (err) {
      setError(err.message || 'Failed to load sales invoices.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadEntries(periodFilter, fyFilter)
  }, [selectedBusiness?.id])

  const derivedMeta = derivePeriodAndFy(form.invoiceDate)
  const supplyBadge = form.customerGstin.trim() ? 'B2B' : 'B2C'

  async function handleManualSubmit(e) {
    e.preventDefault()
    setError('')
    setMessage('')
    setUploadErrors([])
    setSubmitting(true)
    try {
      const created = await createSalesInvoice(selectedBusiness.id, {
        ...form,
        financialYear: derivedMeta.financialYear,
        invoicePeriod: derivedMeta.invoicePeriod,
      })
      setEntries(prev => [created, ...prev])
      setForm(EMPTY_FORM)
      setShowForm(false)
      setMessage(`Sales invoice ${created.invoiceNumber} saved.`)
    } catch (err) {
      setError(err.message || 'Failed to save sales invoice.')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleDownloadGstr1Json() {
    if (!selectedBusiness?.id) return
    setError('')
    setMessage('')
    try {
      const payload = await fetchGstr1Json(selectedBusiness.id, {
        period: periodFilter,
        financialYear: fyFilter,
      })
      const gstin = (payload.gstin || selectedBusiness.gstin || 'BUSINESS').toUpperCase()
      const fp = payload.fp || 'PERIOD'
      const filename = `GSTR1_${gstin}_${fp}.json`
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json',
      })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = filename
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
      const b2bCount = (payload.b2b || []).reduce((sum, g) => sum + (g.inv?.length || 0), 0)
      const b2clCount = (payload.b2cl || []).reduce((sum, g) => sum + (g.inv?.length || 0), 0)
      const b2csCount = (payload.b2cs || []).length
      setMessage(`Downloaded GSTN GSTR-1 JSON (${filename}) — ${b2bCount} B2B, ${b2clCount} B2CL, ${b2csCount} B2CS summary row${b2csCount === 1 ? '' : 's'}.`)
    } catch (err) {
      setError(err.message || 'Failed to generate GSTR-1 JSON.')
    }
  }

  function handleDownloadTemplate() {
    const sampleRows = [
      {
        'Customer Name': 'Horizon Retail Pvt Ltd',
        'Customer GSTIN': '29ABCDE1234F1Z5',
        'Invoice Number': 'SAL-2026-001',
        'Invoice Date': '2026-11-20',
        'Place of Supply': 'Karnataka',
        'Taxable Value': 25000,
        'IGST': 0,
        'CGST': 2250,
        'SGST': 2250,
      },
    ]
    const worksheet = XLSX.utils.json_to_sheet(sampleRows)
    const workbook = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(workbook, worksheet, 'SalesInvoices')
    XLSX.writeFile(workbook, 'sales-invoices-template.xlsx')
  }

  async function handleExcelUpload(e) {
    const file = e.target.files?.[0]
    if (!file) return
    e.target.value = ''

    setError('')
    setMessage('')
    setUploadErrors([])
    setUploading(true)

    try {
      const buffer = await file.arrayBuffer()
      const workbook = XLSX.read(buffer, { type: 'array', cellDates: true })
      const firstSheet = workbook.Sheets[workbook.SheetNames[0]]
      const rawRows = XLSX.utils.sheet_to_json(firstSheet, { defval: '' })

      if (!rawRows.length) {
        setError('The uploaded spreadsheet contains no rows.')
        return
      }

      const payload = rawRows.map(raw => {
        const map = {}
        for (const [k, v] of Object.entries(raw)) {
          map[normalizeKey(k)] = v
        }
        const invoiceDate = parseExcelDate(
          pickField(map, ['invoicedate', 'invdate', 'date'])
        )
        const derived = derivePeriodAndFy(invoiceDate)
        const customerGstin = String(
          pickField(map, ['customergstin', 'buyergstin', 'recipientgstin', 'gstin'])
        ).trim().toUpperCase()

        return {
          customerName: String(
            pickField(map, ['customername', 'customer', 'buyername', 'partyname', 'recipientname'])
          ).trim(),
          customerGstin: customerGstin || null,
          invoiceNumber: String(
            pickField(map, ['invoicenumber', 'invoiceno', 'invno', 'billno'])
          ).trim(),
          invoiceDate,
          financialYear: String(pickField(map, ['financialyear', 'fy']) || derived.financialYear).trim(),
          invoicePeriod: String(pickField(map, ['invoiceperiod', 'period']) || derived.invoicePeriod).trim(),
          placeOfSupply: String(pickField(map, ['placeofsupply', 'pos', 'state']) || '').trim() || null,
          taxableValue: parseAmount(pickField(map, ['taxablevalue', 'taxable', 'taxableamount'])),
          igst: parseAmount(pickField(map, ['igst', 'integratedtax'])),
          cgst: parseAmount(pickField(map, ['cgst', 'centraltax'])),
          sgst: parseAmount(pickField(map, ['sgst', 'stateuttax', 'statetax'])),
        }
      })

      const result = await bulkUploadSalesInvoices(selectedBusiness.id, payload)
      const inserted = result.inserted ?? 0
      const updated = result.updated ?? 0
      const skipped = result.skipped ?? 0
      const rowErrors = Array.isArray(result.errors) ? result.errors : []

      const parts = []
      if (inserted) parts.push(`${inserted} added`)
      if (updated) parts.push(`${updated} updated`)
      if (skipped) parts.push(`${skipped} invalid skipped`)

      setMessage(`Upload complete: ${parts.length ? parts.join(', ') : 'no changes'}.`)
      setUploadErrors(rowErrors)
      await loadEntries(periodFilter, fyFilter)
    } catch (err) {
      setError(err.message || 'Could not process the uploaded sales Excel file.')
    } finally {
      setUploading(false)
    }
  }

  const totals = entries.reduce(
    (acc, item) => ({
      taxable: acc.taxable + item.taxableValue,
      igst: acc.igst + item.igst,
      cgst: acc.cgst + item.cgst,
      sgst: acc.sgst + item.sgst,
      b2b: acc.b2b + (item.supplyType === 'B2B' ? 1 : 0),
    }),
    { taxable: 0, igst: 0, cgst: 0, sgst: 0, b2b: 0 }
  )

  const totalOutputTax = totals.igst + totals.cgst + totals.sgst

  return (
    <div className="business-page">
      <div className="business-title">
        <div>
          <h1>Sales Invoices</h1>
          <p>
            Outward supplies for {selectedBusiness?.businessName} (auto-feeds GSTR-3B Table 3.1)
          </p>
        </div>

        <div className="purchase-actions">
          <button
            type="button"
            className="secondary-btn"
            onClick={handleDownloadGstr1Json}
            disabled={entries.length === 0}
          >
            ↓ GSTR-1 JSON
          </button>

          <button
            type="button"
            className="secondary-btn"
            onClick={handleDownloadTemplate}
          >
            ↓ Excel Template
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            style={{ display: 'none' }}
            onChange={handleExcelUpload}
          />
          <button
            type="button"
            className="secondary-btn"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
          >
            {uploading ? 'Uploading...' : '↑ Upload Excel'}
          </button>

          <button
            type="button"
            className="primary-btn"
            onClick={() => setShowForm(v => !v)}
          >
            {showForm ? 'Close Form' : '+ Add Sales Invoice'}
          </button>
        </div>
      </div>

      {message && (
        <div className="success-message">
          <span>{message}</span>
          <button type="button" onClick={() => setMessage('')}>×</button>
        </div>
      )}

      {error && (
        <div className="error-message">
          <span>{error}</span>
          <div className="error-actions">
            <button type="button" onClick={() => loadEntries(periodFilter, fyFilter)}>Retry</button>
            <button type="button" onClick={() => setError('')}>×</button>
          </div>
        </div>
      )}

      {uploadErrors.length > 0 && (
        <section className="business-panel upload-errors-panel">
          <h3>Invalid rows skipped during Excel upload ({uploadErrors.length})</h3>
          <ul>
            {uploadErrors.slice(0, 10).map((item, idx) => (
              <li key={idx}>
                Row {item.row}: {item.message}
              </li>
            ))}
            {uploadErrors.length > 10 && (
              <li>...and {uploadErrors.length - 10} more row(s).</li>
            )}
          </ul>
        </section>
      )}

      {showForm && (
        <section className="business-panel manual-purchase-panel">
          <div className="panel-heading">
            <div>
              <h2>Add Sales Invoice</h2>
              <p className="subtext">
                Leave Customer GSTIN blank for B2C invoices; FY and Period are derived from Invoice Date.
              </p>
            </div>
            <span className="derived-pill">
              {supplyBadge}
              {derivedMeta.financialYear
                ? ` · FY ${derivedMeta.financialYear} · ${derivedMeta.invoicePeriod}`
                : ''}
            </span>
          </div>

          <form onSubmit={handleManualSubmit} className="manual-purchase-form">
            <div className="form-section-label">Customer & Invoice Details</div>
            <div className="form-grid">
              <label>
                Customer Name *
                <input
                  required
                  maxLength="200"
                  value={form.customerName}
                  onChange={e => setForm({ ...form, customerName: e.target.value })}
                  placeholder="Horizon Retail Pvt Ltd"
                />
              </label>

              <label>
                Customer GSTIN (optional for B2C)
                <input
                  maxLength="15"
                  value={form.customerGstin}
                  onChange={e =>
                    setForm({ ...form, customerGstin: e.target.value.toUpperCase() })
                  }
                  placeholder="15-character GSTIN"
                />
              </label>

              <label>
                Invoice Number *
                <input
                  required
                  maxLength="50"
                  value={form.invoiceNumber}
                  onChange={e => setForm({ ...form, invoiceNumber: e.target.value })}
                  placeholder="SAL-2026-001"
                />
              </label>

              <label>
                Invoice Date *
                <input
                  type="date"
                  required
                  value={form.invoiceDate}
                  onChange={e => setForm({ ...form, invoiceDate: e.target.value })}
                />
              </label>

              <label>
                Place of Supply
                <input
                  maxLength="100"
                  value={form.placeOfSupply}
                  onChange={e => setForm({ ...form, placeOfSupply: e.target.value })}
                  placeholder="Karnataka"
                />
              </label>
            </div>

            <div className="form-section-label">Tax & Amounts (₹)</div>
            <div className="amounts-grid">
              <label>
                Taxable Value *
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={form.taxableValue}
                  onChange={e => setForm({ ...form, taxableValue: e.target.value })}
                  placeholder="25000"
                />
              </label>

              <label>
                IGST
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={form.igst}
                  onChange={e => setForm({ ...form, igst: e.target.value })}
                />
              </label>

              <label>
                CGST
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={form.cgst}
                  onChange={e => setForm({ ...form, cgst: e.target.value })}
                />
              </label>

              <label>
                SGST
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={form.sgst}
                  onChange={e => setForm({ ...form, sgst: e.target.value })}
                />
              </label>
            </div>

            <div className="form-actions">
              <button
                type="button"
                className="secondary-btn"
                onClick={() => setShowForm(false)}
              >
                Cancel
              </button>
              <button type="submit" className="primary-btn" disabled={submitting}>
                {submitting ? 'Saving...' : 'Save Sales Invoice'}
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="stats-grid purchase-stats">
        <div className="stat-card">
          <p>Total Sales Invoices</p>
          <h2>{entries.length}</h2>
          <small>
            {totals.b2b} B2B · {entries.length - totals.b2b} B2C
          </small>
        </div>
        <div className="stat-card">
          <p>Total Taxable Value</p>
          <h2>{formatInr(totals.taxable)}</h2>
          <small>Outward supplies</small>
        </div>
        <div className="stat-card">
          <p>Total Output Tax</p>
          <h2>{formatInr(totalOutputTax)}</h2>
          <small>IGST + CGST + SGST</small>
        </div>
        <div className="stat-card">
          <p>Total Invoice Value</p>
          <h2>{formatInr(totals.taxable + totalOutputTax)}</h2>
          <small>Taxable + output tax</small>
        </div>
      </section>

      <section className="business-panel">
        <div className="panel-heading purchase-table-header">
          <div>
            <h2>Sales Register Records</h2>
            <p className="subtext">
              Upload an Excel/CSV file (duplicates automatically update) or add outward invoices manually.
            </p>
          </div>

          <form
            className="filter-bar"
            onSubmit={e => {
              e.preventDefault()
              loadEntries(periodFilter, fyFilter)
            }}
          >
            <input
              value={fyFilter}
              onChange={e => setFyFilter(e.target.value)}
              placeholder="FY (e.g. 2026-27)"
              maxLength="7"
            />
            <input
              value={periodFilter}
              onChange={e => setPeriodFilter(e.target.value)}
              placeholder="Period (e.g. 2026-11)"
              maxLength="7"
            />
            <button type="submit" className="secondary-btn">Filter</button>
            {(periodFilter || fyFilter) && (
              <button
                type="button"
                className="secondary-btn"
                onClick={() => {
                  setPeriodFilter('')
                  setFyFilter('')
                  loadEntries('', '')
                }}
              >
                Clear
              </button>
            )}
          </form>
        </div>

        {loading ? (
          <p className="subtext" style={{ marginTop: 16 }}>
            Loading sales invoices from database...
          </p>
        ) : entries.length === 0 ? (
          <p className="subtext" style={{ marginTop: 16 }}>
            No sales invoices recorded yet. Use + Add Sales Invoice or ↑ Upload Excel to add outward supplies.
          </p>
        ) : (
          <div className="table-scroll">
            <table className="users-table purchase-table">
              <thead>
                <tr>
                  <th>TYPE</th>
                  <th>CUSTOMER</th>
                  <th>GSTIN</th>
                  <th>INVOICE NO</th>
                  <th>DATE</th>
                  <th>PERIOD</th>
                  <th className="num">TAXABLE</th>
                  <th className="num">IGST</th>
                  <th className="num">CGST</th>
                  <th className="num">SGST</th>
                </tr>
              </thead>
              <tbody>
                {entries.map(item => (
                  <tr key={item.id}>
                    <td>
                      <span className="role-tag">{item.supplyType}</span>
                    </td>
                    <td><strong>{item.customerName}</strong></td>
                    <td>{item.customerGstin || '—'}</td>
                    <td>{item.invoiceNumber}</td>
                    <td>{item.invoiceDate}</td>
                    <td>{item.invoicePeriod}</td>
                    <td className="num">{formatInr(item.taxableValue)}</td>
                    <td className="num">{formatInr(item.igst)}</td>
                    <td className="num">{formatInr(item.cgst)}</td>
                    <td className="num">{formatInr(item.sgst)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}

export default SalesInvoices
