import { useEffect, useState } from 'react'
import * as XLSX from 'xlsx'
import { fetchReconciliation } from './api'

const STATUS_TABS = [
  'All',
  'Matched',
  'Mismatched',
  'Missing in GSTR-2B',
  'Missing in Purchase Register',
]

function formatInr(amount) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(Number(amount) || 0)
}

function statusClass(status) {
  if (status === 'Matched') return 'recon-badge matched'
  if (status === 'Mismatched') return 'recon-badge mismatched'
  if (status === 'Missing in GSTR-2B') return 'recon-badge missing-2b'
  return 'recon-badge missing-pr'
}

function GstReconciliation({ selectedBusiness }) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [fyFilter, setFyFilter] = useState('')
  const [periodFilter, setPeriodFilter] = useState('')
  const [tolerance, setTolerance] = useState('1')
  const [includeLocked, setIncludeLocked] = useState(false)
  const [activeTab, setActiveTab] = useState('All')

  async function runReconciliation(
    fy = fyFilter,
    period = periodFilter,
    tol = tolerance,
    showLocked = includeLocked
  ) {
    if (!selectedBusiness?.id) return
    setLoading(true)
    setError('')
    try {
      const result = await fetchReconciliation(selectedBusiness.id, {
        financialYear: fy.trim(),
        period: period.trim(),
        tolerance: tol === '' ? 1 : Number(tol),
        includeLocked: showLocked,
      })
      setData(result)
    } catch (err) {
      setError(err.message || 'Failed to run GST reconciliation.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    runReconciliation(fyFilter, periodFilter, tolerance, includeLocked)
  }, [selectedBusiness?.id, includeLocked])

  const summary = data?.summary ?? {
    total: 0,
    matched: 0,
    mismatched: 0,
    missingInGstr2b: 0,
    missingInPurchaseRegister: 0,
    lockedCount: 0,
    matchRate: 0,
    prTotalTaxable: 0,
    gstr2bTotalTaxable: 0,
    prTotalTax: 0,
    gstr2bTotalTax: 0,
    taxDifference: 0,
  }

  const allItems = Array.isArray(data?.items) ? data.items : []
  const filteredItems =
    activeTab === 'All'
      ? allItems
      : allItems.filter(item => item.status === activeTab)

  function tabCount(tab) {
    if (tab === 'All') return summary.total
    if (tab === 'Matched') return summary.matched
    if (tab === 'Mismatched') return summary.mismatched
    if (tab === 'Missing in GSTR-2B') return summary.missingInGstr2b
    return summary.missingInPurchaseRegister
  }

  function handleExportExcel() {
    const rows = filteredItems.map(item => ({
      Status: item.status,
      'Supplier Name': item.supplierName || '',
      'Supplier GSTIN': item.supplierGstin,
      'Invoice Number': item.invoiceNumber,
      'Financial Year': item.financialYear,
      'PR Invoice Date': item.prInvoiceDate || '',
      '2B Invoice Date': item.gstr2bInvoiceDate || '',
      'PR Period': item.purchaseRegisterPeriod || '',
      'GSTR-2B Period': item.gstr2bPeriod || '',
      'PR Taxable Value': item.prTaxableValue,
      '2B Taxable Value': item.gstr2bTaxableValue,
      'PR Total Tax': item.prTotalTax,
      '2B Total Tax': item.gstr2bTotalTax,
      'Tax Difference (PR - 2B)': item.taxDifference,
      'Return Status': item.claimInfo
        ? `${item.claimInfo.status} (${item.claimInfo.returnType} ${item.claimInfo.returnPeriod})`
        : 'Unclaimed',
      Discrepancies: (item.differences || []).join('; '),
    }))
    const ws = XLSX.utils.json_to_sheet(rows)
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'Reconciliation')
    XLSX.writeFile(wb, 'gst-reconciliation-report.xlsx')
  }

  return (
    <div className="business-page">
      <div className="business-title">
        <div>
          <h1>GST Reconciliation</h1>
          <p>
            Purchase Register vs. GSTR-2B for {selectedBusiness?.businessName} ({selectedBusiness?.gstin})
          </p>
        </div>

        <div className="purchase-actions">
          <button
            type="button"
            className="secondary-btn"
            disabled={filteredItems.length === 0}
            onClick={handleExportExcel}
          >
            ↓ Export Excel Report
          </button>
          <button
            type="button"
            className="primary-btn"
            disabled={loading}
            onClick={() => runReconciliation(fyFilter, periodFilter, tolerance)}
          >
            {loading ? 'Reconciling...' : '↻ Run Reconciliation'}
          </button>
        </div>
      </div>

      {error && (
        <div className="error-message">
          <span>{error}</span>
          <div className="error-actions">
            <button
              type="button"
              onClick={() => runReconciliation(fyFilter, periodFilter, tolerance)}
            >
              Retry
            </button>
            <button type="button" onClick={() => setError('')}>×</button>
          </div>
        </div>
      )}

      <section className="stats-grid purchase-stats">
        <div className="stat-card">
          <p>Match Rate</p>
          <h2>{summary.matchRate}%</h2>
          <small>
            {summary.matched} of {summary.total} invoices matched
          </small>
        </div>
        <div className="stat-card">
          <p>Mismatched</p>
          <h2>{summary.mismatched}</h2>
          <small>Amount or date differences</small>
        </div>
        <div className="stat-card">
          <p>Missing in GSTR-2B</p>
          <h2>{summary.missingInGstr2b}</h2>
          <small>In Purchase Register only</small>
        </div>
        <div className="stat-card">
          <p>Missing in Purchase Register</p>
          <h2>{summary.missingInPurchaseRegister}</h2>
          <small>In GSTR-2B only</small>
        </div>
      </section>

      <section className="business-panel">
        <div className="recon-totals-bar">
          <div>
            <small>PURCHASE REGISTER TAX</small>
            <strong>{formatInr(summary.prTotalTax)}</strong>
          </div>
          <div>
            <small>GSTR-2B TAX (ITC)</small>
            <strong>{formatInr(summary.gstr2bTotalTax)}</strong>
          </div>
          <div>
            <small>NET TAX DIFFERENCE (PR − 2B)</small>
            <strong className={Math.abs(summary.taxDifference) > 1 ? 'diff-alert' : 'diff-ok'}>
              {formatInr(summary.taxDifference)}
            </strong>
          </div>
        </div>
      </section>

      <section className="business-panel">
        <div className="panel-heading purchase-table-header">
          <div className="recon-tabs">
            {STATUS_TABS.map(tab => (
              <button
                key={tab}
                type="button"
                className={activeTab === tab ? 'recon-tab active' : 'recon-tab'}
                onClick={() => setActiveTab(tab)}
              >
                {tab} <span>{tabCount(tab)}</span>
              </button>
            ))}
          </div>

          <form
            className="filter-bar"
            onSubmit={e => {
              e.preventDefault()
              runReconciliation(fyFilter, periodFilter, tolerance)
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
            <input
              type="number"
              min="0"
              step="0.5"
              value={tolerance}
              onChange={e => setTolerance(e.target.value)}
              placeholder="Tolerance ₹"
              title="Rounding tolerance in ₹"
              style={{ width: 105 }}
            />
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#46556a', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={includeLocked}
                onChange={e => setIncludeLocked(e.target.checked)}
                style={{ width: 'auto' }}
              />
              Include locked / filed{summary.lockedCount > 0 ? ` (${summary.lockedCount})` : ''}
            </label>
            <button type="submit" className="secondary-btn">Apply</button>
          </form>
        </div>

        {loading ? (
          <p className="subtext" style={{ marginTop: 16 }}>
            Comparing Purchase Register and GSTR-2B records...
          </p>
        ) : filteredItems.length === 0 ? (
          <p className="subtext" style={{ marginTop: 16 }}>
            {allItems.length === 0
              ? 'No Purchase Register or GSTR-2B records found yet. Upload records in both modules to reconcile.'
              : `No invoices in "${activeTab}".`}
          </p>
        ) : (
          <div className="table-scroll">
            <table className="users-table purchase-table">
              <thead>
                <tr>
                  <th>STATUS</th>
                  <th>SUPPLIER / GSTIN</th>
                  <th>INVOICE</th>
                  <th className="num">PR TAXABLE</th>
                  <th className="num">2B TAXABLE</th>
                  <th className="num">PR TAX</th>
                  <th className="num">2B TAX</th>
                  <th className="num">TAX DIFF</th>
                  <th>NOTES</th>
                </tr>
              </thead>
              <tbody>
                {filteredItems.map(item => (
                  <tr key={item.key}>
                    <td>
                      <span className={statusClass(item.status)}>{item.status}</span>
                      {item.claimInfo && (
                        <div className="cell-sub">
                          {item.claimInfo.status} · {item.claimInfo.returnType} {item.claimInfo.returnPeriod}
                        </div>
                      )}
                    </td>
                    <td>
                      <strong>{item.supplierName || item.supplierGstin}</strong>
                      <div className="cell-sub">{item.supplierGstin}</div>
                    </td>
                    <td>
                      <strong>{item.invoiceNumber}</strong>
                      <div className="cell-sub">
                        {item.prInvoiceDate || item.gstr2bInvoiceDate} · FY {item.financialYear}
                      </div>
                    </td>
                    <td className="num">{formatInr(item.prTaxableValue)}</td>
                    <td className="num">{formatInr(item.gstr2bTaxableValue)}</td>
                    <td className="num">{formatInr(item.prTotalTax)}</td>
                    <td className="num">{formatInr(item.gstr2bTotalTax)}</td>
                    <td className={Math.abs(item.taxDifference) > Number(tolerance || 1) ? 'num diff-alert' : 'num'}>
                      {formatInr(item.taxDifference)}
                    </td>
                    <td>
                      {item.differences && item.differences.length > 0
                        ? item.differences.join(', ')
                        : 'Exact match'}
                    </td>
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

export default GstReconciliation
