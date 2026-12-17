import { useEffect, useState } from 'react'
import { fetchGstr2b, fetchPurchaseRegister, fetchReconciliation } from './api'

function formatInr(amount) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(Number(amount) || 0)
}

function Dashboard({ selectedBusiness, onNavigate }) {
  const [financialYear, setFinancialYear] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [prEntries, setPrEntries] = useState([])
  const [g2bEntries, setG2bEntries] = useState([])
  const [recon, setRecon] = useState(null)

  async function loadDashboard(fy = financialYear) {
    if (!selectedBusiness?.id) return
    setLoading(true)
    setError('')
    try {
      const filters = fy ? { financialYear: fy } : {}
      const [pr, g2b, rec] = await Promise.all([
        fetchPurchaseRegister(selectedBusiness.id, filters),
        fetchGstr2b(selectedBusiness.id, filters),
        fetchReconciliation(selectedBusiness.id, filters),
      ])
      setPrEntries(pr)
      setG2bEntries(g2b)
      setRecon(rec)
    } catch (err) {
      setError(err.message || 'Could not load dashboard metrics from the database.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadDashboard(financialYear)
  }, [selectedBusiness?.id, financialYear])

  const summary = recon?.summary ?? {
    total: 0,
    matched: 0,
    mismatched: 0,
    missingInGstr2b: 0,
    missingInPurchaseRegister: 0,
    matchRate: 0,
  }

  const prTaxable = prEntries.reduce((sum, item) => sum + item.taxableValue, 0)
  const g2bTaxable = g2bEntries.reduce((sum, item) => sum + item.taxableValue, 0)
  const eligibleItc = g2bEntries
    .filter(item => String(item.itcAvailability || 'Yes').toLowerCase() !== 'no')
    .reduce((sum, item) => sum + item.igst + item.cgst + item.sgst, 0)

  const pendingCount =
    summary.mismatched + summary.missingInGstr2b + summary.missingInPurchaseRegister

  const recentActivity = [
    ...prEntries.map(item => ({
      id: `pr-${item.id}`,
      source: 'Purchase Register',
      title: `Purchase invoice ${item.invoiceNumber}`,
      subtitle: `${item.supplierName || item.supplierGstin} · ${item.invoiceDate}`,
      amount: formatInr(item.taxableValue + item.igst + item.cgst + item.sgst),
      date: item.createdAt || item.invoiceDate,
      icon: '↙',
      tone: 'green',
    })),
    ...g2bEntries.map(item => ({
      id: `2b-${item.id}`,
      source: 'GSTR-2B',
      title: `GSTR-2B invoice ${item.invoiceNumber}`,
      subtitle: `${item.supplierName || item.supplierGstin} · Period ${item.gstr2bPeriod}`,
      amount: formatInr(item.taxableValue + item.igst + item.cgst + item.sgst),
      date: item.createdAt || item.invoiceDate,
      icon: '▧',
      tone: 'blue',
    })),
  ]
    .sort((a, b) => String(b.date).localeCompare(String(a.date)))
    .slice(0, 5)

  return (
    <>
      <div className="welcome">
        <div>
          <h1>Good morning, {selectedBusiness.businessName}!</h1>
          <p>Live GST overview from your PostgreSQL database.</p>
        </div>
        <select
          value={financialYear}
          onChange={e => setFinancialYear(e.target.value)}
        >
          <option value="">All Financial Years</option>
          <option value="2026-27">FY 2026–27</option>
          <option value="2025-26">FY 2025–26</option>
        </select>
      </div>

      {error && (
        <div className="error-message" style={{ marginBottom: 18 }}>
          <span>{error}</span>
          <div className="error-actions">
            <button type="button" onClick={() => loadDashboard(financialYear)}>Retry</button>
            <button type="button" onClick={() => setError('')}>×</button>
          </div>
        </div>
      )}

      <section className="business-card">
        <div>
          <small>ACTIVE BUSINESS</small>
          <h2>{selectedBusiness.businessName}</h2>
          <p>
            GSTIN: {selectedBusiness.gstin}
            {selectedBusiness.state ? ` · ${selectedBusiness.state}` : ''}
          </p>
        </div>
        <div className="business-right">
          <span className="business-badge">● Active</span>
          <small>Tandem GST Workspace</small>
        </div>
      </section>

      <div className="section-heading">
        <h2>GST Overview</h2>
        <span>{loading ? 'Refreshing...' : 'Live database figures'}</span>
      </div>

      <section className="stats-grid">
        <div className="stat-card">
          <div className="stat-icon purple">↙</div>
          <p>Purchase Invoices</p>
          <h2>{loading ? '—' : prEntries.length}</h2>
          <small>Taxable: {formatInr(prTaxable)}</small>
        </div>
        <div className="stat-card">
          <div className="stat-icon blue">▧</div>
          <p>GSTR-2B Invoices</p>
          <h2>{loading ? '—' : g2bEntries.length}</h2>
          <small>Taxable: {formatInr(g2bTaxable)}</small>
        </div>
        <div className="stat-card">
          <div className="stat-icon green">₹</div>
          <p>Eligible ITC (2B)</p>
          <h2>{loading ? '—' : formatInr(eligibleItc)}</h2>
          <small>IGST + CGST + SGST available</small>
        </div>
        <div className="stat-card">
          <div className="stat-icon orange">⇄</div>
          <p>Pending Reconciliation</p>
          <h2>{loading ? '—' : pendingCount}</h2>
          <small>Mismatched or missing invoices</small>
        </div>
      </section>

      <div className="content-grid">
        <section className="panel">
          <div className="panel-heading">
            <h2>GST Reconciliation</h2>
            <button onClick={() => onNavigate('GST Reconciliation')}>
              View details →
            </button>
          </div>
          <div className="reconciliation">
            <div className="recon-number">
              <h1>{loading ? '—' : `${summary.matchRate}%`}</h1>
              <span>Match rate ({summary.matched} / {summary.total})</span>
            </div>
            <div className="progress-track">
              <div
                className="progress-fill"
                style={{ width: `${Math.min(100, Math.max(0, Number(summary.matchRate) || 0))}%` }}
              ></div>
            </div>
            <div className="recon-stats">
              <div><span className="dot green-dot"></span> Matched <strong>{summary.matched}</strong></div>
              <div><span className="dot orange-dot"></span> Mismatched <strong>{summary.mismatched}</strong></div>
              <div>
                <span className="dot gray-dot"></span> Missing{' '}
                <strong>{summary.missingInGstr2b + summary.missingInPurchaseRegister}</strong>
              </div>
            </div>
          </div>
        </section>

        <section className="panel">
          <div className="panel-heading">
            <h2>Quick Actions</h2>
          </div>
          <div className="quick-actions">
            <button onClick={() => onNavigate('Purchase Invoices')}>＋ Purchase Invoices</button>
            <button onClick={() => onNavigate('GSTR 2B')}>▧ Upload GSTR-2B</button>
            <button onClick={() => onNavigate('GST Reconciliation')}>⇄ Reconcile Invoices</button>
            <button onClick={() => onNavigate('Business Accounts')}>▦ Business Accounts</button>
          </div>
        </section>
      </div>

      <section className="panel activity-panel">
        <div className="panel-heading">
          <h2>Recent Activity</h2>
          <button onClick={() => onNavigate('Purchase Invoices')}>View invoices →</button>
        </div>
        {recentActivity.length === 0 ? (
          <p className="subtext" style={{ marginTop: 14 }}>
            No invoices recorded yet. Add or upload invoices in Purchase Invoices or GSTR 2B to see live activity here.
          </p>
        ) : (
          recentActivity.map(item => (
            <div className="activity-row" key={item.id}>
              <span className={`activity-icon ${item.tone}`}>{item.icon}</span>
              <div>
                <strong>{item.title}</strong>
                <small>{item.subtitle}</small>
              </div>
              <span className="activity-status">{item.amount}</span>
            </div>
          ))
        )}
      </section>
    </>
  )
}

export default Dashboard
