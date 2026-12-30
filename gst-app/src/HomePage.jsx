import { useEffect, useState } from 'react'
import { createBusiness, fetchBusinesses, fetchCurrentUser, signIn } from './api'
import OwnerFields, { EMPTY_OWNER, toOwnerPayload } from './OwnerFields'

const PRODUCTS = [
  {
    name: 'Zira GST',
    tag: 'Live',
    active: true,
    description: 'GST compliance, invoice reconciliation, e-invoicing, and return filing.',
  },
  {
    name: 'Zira Books',
    tag: 'Coming Soon',
    active: false,
    description: 'Automated accounting, ledgers, and real-time financial statements.',
  },
  {
    name: 'Zira Invoice',
    tag: 'Coming Soon',
    active: false,
    description: 'Fast billing, payment tracking, and GST-ready customer invoices.',
  },
  {
    name: 'Zira AI',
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

function HomePage({ user, onSignedIn, onSignOut, onLogin }) {
  const [owner, setOwner] = useState(EMPTY_OWNER)
  const [credentials, setCredentials] = useState({ email: '', password: '' })
  const [signingIn, setSigningIn] = useState(false)
  const [businesses, setBusinesses] = useState([])
  // id of the user whose companies are in `businesses`
  const [loadedFor, setLoadedFor] = useState(null)
  const [error, setError] = useState('')

  const [showRegister, setShowRegister] = useState(false)
  const [form, setForm] = useState(EMPTY_FORM)
  const [submitting, setSubmitting] = useState(false)

  const loading = Boolean(user) && loadedFor !== user.id && !error
  const choosingCompany = Boolean(user) && (loading || businesses.length > 0)

  async function loadBusinesses() {
    if (!user) {
      setBusinesses([])
      setLoadedFor(null)
      return
    }
    setError('')
    try {
      setBusinesses(await fetchBusinesses())
      setLoadedFor(user.id)
    } catch (err) {
      setError(err.message || 'Could not load businesses from the database.')
    }
  }

  useEffect(() => {
    loadBusinesses()
  }, [user?.id])

  async function handleSignInSubmit(e) {
    e.preventDefault()
    setError('')
    setSigningIn(true)
    try {
      const signedIn = await signIn(credentials.email, credentials.password)
      setCredentials({ email: '', password: '' })
      // With a single company there is nothing to choose, so open it straight away.
      // If the list fails to load here, the company screen loads it again.
      const companies = await fetchBusinesses().catch(() => [])
      onSignedIn(signedIn)
      if (companies.length === 1) {
        onLogin(companies[0])
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setSigningIn(false)
    }
  }

  async function handleRegisterSubmit(e) {
    e.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      const created = await createBusiness(
        user ? form : { ...form, owner: toOwnerPayload(owner) }
      )
      if (!user) {
        onSignedIn(await fetchCurrentUser())
        setOwner(EMPTY_OWNER)
      }
      setForm(EMPTY_FORM)
      setShowRegister(false)
      onLogin(created)
    } catch (err) {
      setError(err.message || 'Failed to register company.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="zira-home">
      <header className="zira-header">
        <div className="zira-logo">
          <div className="zira-wordmark">
            <span className="zira-wordmark-name">Zira</span>
            <span className="zira-wordmark-sub">Business Suite</span>
          </div>
        </div>
        <div className="zira-header-actions">
          {user && (
            <>
              <span className="subtext" title={user.id}>Signed in as <strong>{user.fullName}</strong></span>
              <button type="button" className="secondary-btn" onClick={onSignOut}>
                Sign Out
              </button>
            </>
          )}
          <button
            type="button"
            className={showRegister ? 'secondary-btn' : 'primary-btn zira-register-btn'}
            onClick={() => {
              setError('')
              setShowRegister(v => !v)
            }}
          >
            {showRegister ? 'Close Registration' : '+ Register Your Company'}
          </button>
        </div>
      </header>

      <main className="zira-main">
        {showRegister ? null : choosingCompany ? (
          <section className="company-picker">
            <div>
              <h1>Choose a company</h1>
              <p className="subtext">Select the business you want to work on.</p>
            </div>

            {loading ? (
              <p className="subtext">Loading your companies...</p>
            ) : (
              <div className="company-grid">
                {businesses.map(b => (
                  <button
                    key={b.id}
                    type="button"
                    className="company-card"
                    onClick={() => onLogin(b)}
                  >
                    <span className="company-card-top">
                      <span className="company-initial">{b.businessName.charAt(0).toUpperCase()}</span>
                      <span className="role-tag">{b.role}</span>
                    </span>
                    <strong>{b.businessName}</strong>
                    <span>GSTIN: {b.gstin}</span>
                    {b.state && <span>{b.state}</span>}
                  </button>
                ))}
              </div>
            )}
          </section>
        ) : (
          <section className="zira-hero">
            <div className="zira-hero-copy">
              <span className="zira-pill">Unified Business Platform</span>
              <h1>Run your entire business with Zira.</h1>
              <p>
                Register your company once and access GST compliance, accounting,
                invoicing, and AI-powered finance workflows from a single workspace.
              </p>
            </div>

            <div className="zira-login-card">
              <h2>Company Login</h2>

              {error && (
                <div className="error-message">
                  <span>{error}</span>
                  <div className="error-actions">
                    {user && <button type="button" onClick={loadBusinesses}>Retry</button>}
                    <button type="button" onClick={() => setError('')}>×</button>
                  </div>
                </div>
              )}

              {user ? (
                <div className="empty-login-state">
                  <p className="subtext">You have no companies yet.</p>
                  <button type="button" className="primary-btn" onClick={() => setShowRegister(true)}>
                    + Register Your Company
                  </button>
                </div>
              ) : (
                <>
                  <p className="subtext">Sign in to open the companies linked to your account.</p>
                  <form className="zira-login-form" onSubmit={handleSignInSubmit}>
                    <label>
                      Email
                      <input
                        type="email"
                        required
                        autoComplete="username"
                        value={credentials.email}
                        onChange={e => setCredentials({ ...credentials, email: e.target.value })}
                      />
                    </label>
                    <label>
                      Password
                      <input
                        type="password"
                        required
                        autoComplete="current-password"
                        value={credentials.password}
                        onChange={e => setCredentials({ ...credentials, password: e.target.value })}
                      />
                    </label>
                    <button type="submit" className="primary-btn zira-login-btn" disabled={signingIn}>
                      {signingIn ? 'Signing in...' : 'Sign In'}
                    </button>
                  </form>
                  <p className="subtext">New to Zira? Register your company to create an account.</p>
                </>
              )}
            </div>
          </section>
        )}

        {showRegister && (
          <section className="business-panel zira-register-panel">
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

              {!user && <OwnerFields value={owner} onChange={setOwner} />}

              {error && <div className="error-message"><span>{error}</span></div>}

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

        {!choosingCompany && (
          <section className="zira-portfolio">
            <div className="section-heading">
              <h2>Zira Product Portfolio</h2>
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
        )}
      </main>
    </div>
  )
}

export default HomePage
