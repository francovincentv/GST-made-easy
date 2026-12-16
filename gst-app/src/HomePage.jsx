import { useEffect, useState } from 'react'
import { createBusiness, fetchBusinesses } from './api'

const PRODUCTS = [
  {
    name: 'Tandem GST',
    tag: 'Live',
    active: true,
    description: 'GST compliance, invoice reconciliation, e-invoicing, and return filing.',
  },
  {
    name: 'Tandem Books',
    tag: 'Coming Soon',
    active: false,
    description: 'Automated accounting, ledgers, and real-time financial statements.',
  },
  {
    name: 'Tandem Invoice',
    tag: 'Coming Soon',
    active: false,
    description: 'Fast billing, payment tracking, and GST-ready customer invoices.',
  },
  {
    name: 'Tandem AI',
    tag: 'Coming Soon',
    active: false,
    description: 'AI copilot for tax insights, anomaly detection, and compliance alerts.',
  },
]

const EMPTY_FORM = {
  name: '',
  gstin: '',
  pan: '',
  state: '',
  email: '',
  phone: '',
}

function HomePage({ onLogin }) {
  const [businesses, setBusinesses] = useState([])
  const [selectedId, setSelectedId] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [showRegister, setShowRegister] = useState(false)
  const [form, setForm] = useState(EMPTY_FORM)
  const [submitting, setSubmitting] = useState(false)
  const [registerSuccess, setRegisterSuccess] = useState('')

  async function loadBusinesses() {
    setLoading(true)
    setError('')
    try {
      const data = await fetchBusinesses()
      setBusinesses(data)
      if (data.length > 0) {
        setSelectedId(prev =>
          prev && data.some(b => String(b.id) === String(prev)) ? prev : String(data[0].id)
        )
      } else {
        setSelectedId('')
      }
    } catch (err) {
      setError(err.message || 'Could not load businesses from the database.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadBusinesses()
  }, [])

  function handleLoginSubmit(e) {
    e.preventDefault()
    const chosen = businesses.find(b => String(b.id) === String(selectedId))
    if (chosen) {
      onLogin(chosen)
    }
  }

  async function handleRegisterSubmit(e) {
    e.preventDefault()
    setError('')
    setRegisterSuccess('')
    setSubmitting(true)
    try {
      const created = await createBusiness(form)
      setBusinesses(prev =>
        [...prev, created].sort((a, b) => a.businessName.localeCompare(b.businessName))
      )
      setSelectedId(String(created.id))
      setForm(EMPTY_FORM)
      setShowRegister(false)
      setRegisterSuccess(`${created.businessName} registered. You can log in now.`)
    } catch (err) {
      setError(err.message || 'Failed to register company.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="tandem-home">
      <header className="tandem-header">
        <div className="tandem-logo">
          <div className="brand-icon">T</div>
          <div>
            <strong>Tandem</strong>
            <small>Business Suite</small>
          </div>
        </div>
        <button
          type="button"
          className="secondary-btn"
          onClick={() => setShowRegister(v => !v)}
        >
          {showRegister ? 'Close Registration' : '+ Register Your Company'}
        </button>
      </header>

      <main className="tandem-main">
        <section className="tandem-hero">
          <div className="tandem-hero-copy">
            <span className="tandem-pill">Unified Business Platform</span>
            <h1>Run your entire business in Tandem.</h1>
            <p>
              Register your company once and access GST compliance, accounting,
              invoicing, and AI-powered finance workflows from a single workspace.
            </p>
          </div>

          <div className="tandem-login-card">
            <h2>Company Login</h2>
            <p className="subtext">
              Choose a registered business from the database to open your workspace.
            </p>

            {registerSuccess && (
              <div className="success-message">
                <span>{registerSuccess}</span>
                <button type="button" onClick={() => setRegisterSuccess('')}>×</button>
              </div>
            )}

            {error && (
              <div className="error-message">
                <span>{error}</span>
                <div className="error-actions">
                  <button type="button" onClick={loadBusinesses}>Retry</button>
                  <button type="button" onClick={() => setError('')}>×</button>
                </div>
              </div>
            )}

            {loading ? (
              <p className="subtext">Loading registered businesses...</p>
            ) : businesses.length === 0 ? (
              <div className="empty-login-state">
                <p className="subtext">No companies found in the database yet.</p>
                <button
                  type="button"
                  className="primary-btn"
                  onClick={() => setShowRegister(true)}
                >
                  + Register Your First Company
                </button>
              </div>
            ) : (
              <form className="tandem-login-form" onSubmit={handleLoginSubmit}>
                <label>
                  Select Business
                  <select
                    value={selectedId}
                    onChange={e => setSelectedId(e.target.value)}
                    required
                  >
                    {businesses.map(b => (
                      <option key={b.id} value={b.id}>
                        {b.businessName} — {b.gstin}
                      </option>
                    ))}
                  </select>
                </label>

                <button
                  type="submit"
                  className="primary-btn tandem-login-btn"
                  disabled={!selectedId}
                >
                  Login to Tandem GST →
                </button>
              </form>
            )}
          </div>
        </section>

        {showRegister && (
          <section className="business-panel tandem-register-panel">
            <h2>Register a New Company</h2>
            <form onSubmit={handleRegisterSubmit}>
              <div className="form-grid">
                <label>
                  Legal Business Name *
                  <input
                    required
                    value={form.name}
                    onChange={e => setForm({ ...form, name: e.target.value })}
                    placeholder="Enter registered business name"
                  />
                </label>

                <label>
                  GSTIN *
                  <input
                    required
                    minLength="15"
                    maxLength="15"
                    value={form.gstin}
                    onChange={e => setForm({ ...form, gstin: e.target.value.toUpperCase() })}
                    placeholder="15-character GSTIN"
                  />
                </label>

                <label>
                  PAN *
                  <input
                    required
                    minLength="10"
                    maxLength="10"
                    value={form.pan}
                    onChange={e => setForm({ ...form, pan: e.target.value.toUpperCase() })}
                    placeholder="10-character PAN"
                  />
                </label>

                <label>
                  Business Email *
                  <input
                    type="email"
                    required
                    value={form.email}
                    onChange={e => setForm({ ...form, email: e.target.value })}
                    placeholder="business@example.com"
                  />
                </label>

                <label>
                  Phone Number
                  <input
                    value={form.phone}
                    onChange={e => setForm({ ...form, phone: e.target.value })}
                    placeholder="Business phone number"
                  />
                </label>
              </div>

              <div className="form-actions">
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={() => setShowRegister(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="primary-btn" disabled={submitting}>
                  {submitting ? 'Registering...' : 'Register Company'}
                </button>
              </div>
            </form>
          </section>
        )}

        <section className="tandem-portfolio">
          <div className="section-heading">
            <h2>Tandem Product Portfolio</h2>
            <span>One company profile across every module</span>
          </div>

          <div className="portfolio-grid">
            {PRODUCTS.map(product => (
              <div
                key={product.name}
                className={product.active ? 'product-card active' : 'product-card'}
              >
                <div className="product-card-top">
                  <h3>{product.name}</h3>
                  <span className={product.active ? 'product-badge live' : 'product-badge'}>
                    {product.tag}
                  </span>
                </div>
                <p>{product.description}</p>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  )
}

export default HomePage
