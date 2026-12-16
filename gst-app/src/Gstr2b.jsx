import { useEffect, useRef, useState } from 'react'
import * as XLSX from 'xlsx'
import { bulkUploadGstr2b, createGstr2bEntry, fetchGstr2b } from './api'

const EMPTY_FORM = {
  supplierName: '',
  supplierGstin: '',
  invoiceNumber: '',
  invoiceDate: '',
  gstr2bPeriod: '',
  itcAvailability: 'Yes',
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

function Gstr2b({ selectedBusiness }) {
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
      const data = await fetchGstr2b(selectedBusiness.id, {
        period: period.trim(),
        financialYear: fy.trim(),
      })
      setEntries(data)
    } catch (err) {
      setError(err.message || 'Failed to load GSTR-2B records.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadEntries(periodFilter, fyFilter)
  }, [selectedBusiness?.id])

  const derivedMeta = derivePeriodAndFy(form.invoiceDate)

  async function handleManualSubmit(e) {
    e.preventDefault()
    setError('')
    setMessage('')
    setUploadErrors([])
    setSubmitting(true)
    try {
      const created = await createGstr2bEntry(selectedBusiness.id, {
        ...form,
        financialYear: derivedMeta.financialYear,
        invoicePeriod: derivedMeta.invoicePeriod,
        gstr2bPeriod: form.gstr2bPeriod.trim() || derivedMeta.invoicePeriod,
      })
      setEntries(prev => [created, ...prev])
      setForm(EMPTY_FORM)
      setShowForm(false)
      setMessage(`GSTR-2B invoice ${created.invoiceNumber} saved.`)
    } catch (err) {
      setError(err.message || 'Failed to save GSTR-2B record.')
    } finally {
      setSubmitting(false)
    }
  }

  function handleDownloadTemplate() {
    const sampleRows = [
      {
        'Supplier Name': 'Apex Components Pvt Ltd',
        'Supplier GSTIN': '32ABCDE1234F1Z5',
        'Invoice Number': 'INV-00125',
        'Invoice Date': '2026-11-25',
        'GSTR-2B Period': '2026-12',
        'Taxable Value': 10000,
        'IGST': 1800,
        'CGST': 0,
        'SGST': 0,
        'ITC Availability': 'Yes',
      },
    ]
    const worksheet = XLSX.utils.json_to_sheet(sampleRows)
    const workbook = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(workbook, worksheet, 'GSTR2B')
    XLSX.writeFile(workbook, 'gstr2b-template.xlsx')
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
        const invoicePeriod =
          String(pickField(map, ['invoiceperiod', 'invperiod']) || derived.invoicePeriod).trim()
        const financialYear =
          String(pickField(map, ['financialyear', 'fy']) || derived.financialYear).trim()
        const gstr2bPeriod = String(
          pickField(map, ['gstr2bperiod', '2bperiod', 'returnperiod', 'period']) || invoicePeriod
        ).trim()

        return {
          supplierName:
            String(
              pickField(map, [
                'suppliername',
                'tradelegalname',
                'tradename',
                'legalname',
                'supplier',
                'vendorname',
              ])
            ).trim() || null,
          supplierGstin: String(
            pickField(map, ['suppliergstin', 'gstinofsupplier', 'gstin', 'vendorgstin'])
          ).trim().toUpperCase(),
          invoiceNumber: String(
            pickField(map, ['invoicenumber', 'invoiceno', 'invno', 'docno'])
          ).trim(),
          invoiceDate,
          financialYear,
          invoicePeriod,
          gstr2bPeriod,
          taxableValue: parseAmount(
            pickField(map, ['taxablevalue', 'taxable', 'taxableamount'])
          ),
          igst: parseAmount(pickField(map, ['igst', 'integratedtax', 'igstamount'])),
          cgst: parseAmount(pickField(map, ['cgst', 'centraltax', 'cgstamount'])),
          sgst: parseAmount(pickField(map, ['sgst', 'stateuttax', 'statetax', 'sgstamount'])),
          itcAvailability:
            String(pickField(map, ['itcavailability', 'itcavailable', 'itc']) || 'Yes').trim(),
        }
      })

      const result = await bulkUploadGstr2b(selectedBusiness.id, payload)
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
      setError(err.message || 'Could not process the uploaded GSTR-2B file.')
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
    }),
    { taxable: 0, igst: 0, cgst: 0, sgst: 0 }
  )

  return (
    <div className="business-page">
      <div className="business-title">
        <div>
          <h1>GSTR 2B</h1>
          <p>
            Auto-drafted ITC statement for {selectedBusiness?.businessName} ({selectedBusiness?.gstin})
          </p>
        </div>

        <div className="purchase-actions">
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
            {uploading ? 'Uploading...' : '↑ Upload GSTR-2B Excel'}
          </button>

          <button
            type="button"
            className="primary-btn"
            onClick={() => setShowForm(v => !v)}
          >
            {showForm ? 'Close Form' : '+ Add GSTR-2B Record'}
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
          <h3>Invalid rows skipped during GSTR-2B upload ({uploadErrors.length})</h3>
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
              <h2>Add GSTR-2B Record</h2>
              <p className="subtext">
                Financial Year is derived automatically from the invoice date.
              </p>
            </div>
            {derivedMeta.financialYear && (
              <span className="derived-pill">
                FY {derivedMeta.financialYear} · Inv Period {derivedMeta.invoicePeriod}
              </span>
            )}
          </div>

          <form onSubmit={handleManualSubmit} className="manual-purchase-form">
            <div className="form-section-label">Supplier & Invoice Details</div>
            <div className="form-grid">
              <label>
                Supplier Name *
                <input
                  required
                  maxLength="200"
                  value={form.supplierName}
                  onChange={e => setForm({ ...form, supplierName: e.target.value })}
                  placeholder="Apex Components Pvt Ltd"
                />
              </label>

              <label>
                Supplier GSTIN *
                <input
                  required
                  minLength="15"
                  maxLength="15"
                  value={form.supplierGstin}
                  onChange={e =>
                    setForm({ ...form, supplierGstin: e.target.value.toUpperCase() })
                  }
                  placeholder="32ABCDE1234F1Z5"
                />
              </label>

              <label>
                Invoice Number *
                <input
                  required
                  maxLength="50"
                  value={form.invoiceNumber}
                  onChange={e => setForm({ ...form, invoiceNumber: e.target.value })}
                  placeholder="INV-00125"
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
                GSTR-2B Period
                <input
                  maxLength="7"
                  value={form.gstr2bPeriod}
                  onChange={e => setForm({ ...form, gstr2bPeriod: e.target.value })}
                  placeholder={derivedMeta.invoicePeriod || '2026-12'}
                />
              </label>

              <label>
                ITC Availability
                <select
                  value={form.itcAvailability}
                  onChange={e => setForm({ ...form, itcAvailability: e.target.value })}
                >
                  <option value="Yes">Yes</option>
                  <option value="No">No</option>
                </select>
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
                  placeholder="10000"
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
                {submitting ? 'Saving...' : 'Save GSTR-2B Record'}
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="stats-grid purchase-stats">
        <div className="stat-card">
          <p>GSTR-2B Invoices</p>
          <h2>{entries.length}</h2>
          <small>Loaded from PostgreSQL</small>
        </div>
        <div className="stat-card">
          <p>Total Taxable Value</p>
          <h2>{formatInr(totals.taxable)}</h2>
          <small>Across filtered records</small>
        </div>
        <div className="stat-card">
          <p>Total IGST</p>
          <h2>{formatInr(totals.igst)}</h2>
          <small>Inter-state ITC</small>
        </div>
        <div className="stat-card">
          <p>Total CGST + SGST</p>
          <h2>{formatInr(totals.cgst + totals.sgst)}</h2>
          <small>Intra-state ITC</small>
        </div>
      </section>

      <section className="business-panel">
        <div className="panel-heading purchase-table-header">
          <div>
            <h2>GSTR-2B Records</h2>
            <p className="subtext">
              Upload your GSTR-2B Excel/CSV file (duplicates automatically update) for GST reconciliation.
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
              placeholder="2B Period (e.g. 2026-12)"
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
            Loading GSTR-2B records from database...
          </p>
        ) : entries.length === 0 ? (
          <p className="subtext" style={{ marginTop: 16 }}>
            No GSTR-2B records found yet. Use + Add GSTR-2B Record or ↑ Upload GSTR-2B Excel to import your statement.
          </p>
        ) : (
          <div className="table-scroll">
            <table className="users-table purchase-table">
              <thead>
                <tr>
                  <th>SUPPLIER</th>
                  <th>SUPPLIER GSTIN</th>
                  <th>INVOICE NO</th>
                  <th>INVOICE DATE</th>
                  <th>FY</th>
                  <th>2B PERIOD</th>
                  <th>ITC</th>
                  <th className="num">TAXABLE VALUE</th>
                  <th className="num">IGST</th>
                  <th className="num">CGST</th>
                  <th className="num">SGST</th>
                </tr>
              </thead>
              <tbody>
                {entries.map(item => (
                  <tr key={item.id}>
                    <td><strong>{item.supplierName || '—'}</strong></td>
                    <td>{item.supplierGstin}</td>
                    <td>{item.invoiceNumber}</td>
                    <td>{item.invoiceDate}</td>
                    <td>{item.financialYear}</td>
                    <td>{item.gstr2bPeriod}</td>
                    <td>
                      <span className="role-tag">{item.itcAvailability}</span>
                    </td>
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

export default Gstr2b
