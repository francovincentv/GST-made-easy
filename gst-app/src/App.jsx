import { useState } from 'react'
import './App.css'
import BusinessAccounts from './BusinessAccounts'
import HomePage from './HomePage'
import GstReconciliation from './GstReconciliation'
import Gstr2b from './Gstr2b'
import PurchaseInvoices from './PurchaseInvoices'

const SESSION_KEY = 'tandem_selected_business'

function loadSavedBusiness() {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function App() {
  const [selectedBusiness, setSelectedBusiness] = useState(loadSavedBusiness)
  const [activePage, setActivePage] = useState('Dashboard')

  function handleLogin(business) {
    setSelectedBusiness(business)
    setActivePage('Dashboard')
    try {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(business))
    } catch {
      // ignore storage errors
    }
  }

  function handleSelectBusiness(business) {
    setSelectedBusiness(business)
    try {
      if (business) {
        sessionStorage.setItem(SESSION_KEY, JSON.stringify(business))
      } else {
        sessionStorage.removeItem(SESSION_KEY)
      }
    } catch {
      // ignore storage errors
    }
  }

  function handleLogout() {
    setSelectedBusiness(null)
    try {
      sessionStorage.removeItem(SESSION_KEY)
    } catch {
      // ignore storage errors
    }
  }

  if (!selectedBusiness) {
    return <HomePage onLogin={handleLogin} />
  }

  const menu = [
    { title: 'Business Accounts', icon: '▦' },
    { title: 'Dashboard', icon: '⌂' },
    { title: 'Sales Invoices', icon: '↗' },
    { title: 'Purchase Invoices', icon: '↙' },
    { title: 'GSTR 2B', icon: '▧' },
    { title: 'GST Reconciliation', icon: '⇄' },
    { title: 'E-Invoice', icon: '▤' },
    { title: 'E-Way Bill', icon: '⇢' },
    { title: 'GST Returns', icon: '▣' },
    { title: 'Reports', icon: '▥' },
  ]

  const initials = (selectedBusiness.businessName || 'T').charAt(0).toUpperCase()

  return (
    <div className="app-layout">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">T</div>
          <div>
            <h2>Tandem GST</h2>
            <small>Tandem Business Suite</small>
          </div>
        </div>

        <div className="menu-label">WORKSPACE</div>

        <nav>
          {menu.map(item => (
            <button
              key={item.title}
              className={activePage === item.title ? 'menu-item active' : 'menu-item'}
              onClick={() => setActivePage(item.title)}
            >
              <span>{item.icon}</span>
              {item.title}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="menu-label">CONFIGURATION</div>
          <button
            className={activePage === 'Settings' ? 'menu-item active' : 'menu-item'}
            onClick={() => setActivePage('Settings')}
          >
            <span>⚙</span> Settings
          </button>
          <div className="profile">
            <div className="avatar">{initials}</div>
            <div>
              <strong>{selectedBusiness.businessName}</strong>
              <small>{selectedBusiness.gstin}</small>
            </div>
          </div>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div>
            <span className="breadcrumb">Tandem GST / </span>
            <strong>{activePage}</strong>
          </div>
          <div className="top-actions">
            <span className="status">● {selectedBusiness.businessName}</span>
            <button className="switch-btn" onClick={handleLogout}>
              Switch Company
            </button>
            <div className="avatar">{initials}</div>
          </div>
        </header>

        <div className="page-content">
          {activePage === 'Business Accounts' ? (
            <BusinessAccounts
              selectedBusiness={selectedBusiness}
              onSelectBusiness={handleSelectBusiness}
            />
          ) : activePage === 'Purchase Invoices' ? (
            <PurchaseInvoices selectedBusiness={selectedBusiness} />
          ) : activePage === 'GSTR 2B' ? (
            <Gstr2b selectedBusiness={selectedBusiness} />
          ) : activePage === 'GST Reconciliation' ? (
            <GstReconciliation selectedBusiness={selectedBusiness} />
          ) : activePage === 'Dashboard' ? (
            <>
              <div className="welcome">
                <div>
                  <h1>Good morning, {selectedBusiness.businessName}!</h1>
                  <p>Here is your business GST overview.</p>
                </div>
                <select defaultValue="2026-27">
                  <option value="2026-27">FY 2026–27</option>
                  <option value="2025-26">FY 2025–26</option>
                </select>
              </div>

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
                <span>Illustrative demo figures</span>
              </div>

              <section className="stats-grid">
                <div className="stat-card">
                  <div className="stat-icon blue">▤</div>
                  <p>Sales Invoices</p>
                  <h2>248</h2>
                  <small>Current financial year</small>
                </div>
                <div className="stat-card">
                  <div className="stat-icon purple">▧</div>
                  <p>Purchase Invoices</p>
                  <h2>186</h2>
                  <small>Current financial year</small>
                </div>
                <div className="stat-card">
                  <div className="stat-icon green">₹</div>
                  <p>Eligible ITC</p>
                  <h2>₹4.82 L</h2>
                  <small>Illustrative amount</small>
                </div>
                <div className="stat-card">
                  <div className="stat-icon orange">⇄</div>
                  <p>Pending Reconciliation</p>
                  <h2>23</h2>
                  <small>Invoices requiring review</small>
                </div>
              </section>

              <div className="content-grid">
                <section className="panel">
                  <div className="panel-heading">
                    <h2>GST Reconciliation</h2>
                    <button onClick={() => setActivePage('GST Reconciliation')}>
                      View details →
                    </button>
                  </div>
                  <div className="reconciliation">
                    <div className="recon-number">
                      <h1>87%</h1>
                      <span>Match rate</span>
                    </div>
                    <div className="progress-track">
                      <div className="progress-fill"></div>
                    </div>
                    <div className="recon-stats">
                      <div><span className="dot green-dot"></span> Matched <strong>163</strong></div>
                      <div><span className="dot orange-dot"></span> Mismatched <strong>18</strong></div>
                      <div><span className="dot gray-dot"></span> Pending <strong>23</strong></div>
                    </div>
                  </div>
                </section>

                <section className="panel">
                  <div className="panel-heading">
                    <h2>Quick Actions</h2>
                  </div>
                  <div className="quick-actions">
                    <button onClick={() => setActivePage('Sales Invoices')}>＋ Add Sales Invoice</button>
                    <button onClick={() => setActivePage('Purchase Invoices')}>＋ Add Purchase Invoice</button>
                    <button onClick={() => setActivePage('GST Reconciliation')}>⇄ Reconcile Invoices</button>
                    <button onClick={() => setActivePage('Reports')}>▤ View Reports</button>
                  </div>
                </section>
              </div>

              <section className="panel activity-panel">
                <div className="panel-heading">
                  <h2>Recent Activity</h2>
                  <button onClick={() => setActivePage('Reports')}>View all →</button>
                </div>
                <div className="activity-row">
                  <span className="activity-icon green">✓</span>
                  <div><strong>Purchase invoice uploaded</strong><small>Invoice INV-1024 · Today</small></div>
                  <span className="activity-status">Uploaded</span>
                </div>
                <div className="activity-row">
                  <span className="activity-icon blue">⇄</span>
                  <div><strong>GST reconciliation completed</strong><small>GSTR-2B comparison · Yesterday</small></div>
                  <span className="activity-status">Completed</span>
                </div>
                <div className="activity-row">
                  <span className="activity-icon orange">!</span>
                  <div><strong>Invoice mismatch identified</strong><small>Invoice INV-1018 · Yesterday</small></div>
                  <span className="activity-status pending">Review</span>
                </div>
              </section>
            </>
          ) : (
            <section className="panel placeholder">
              <h1>{activePage}</h1>
              <p>This module will be developed in our next steps.</p>
              <button onClick={() => setActivePage('Dashboard')}>
                ← Back to Dashboard
              </button>
            </section>
          )}
        </div>
      </main>
    </div>
  )
}

export default App
