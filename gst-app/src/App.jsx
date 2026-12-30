import { useEffect, useState } from 'react'
import './App.css'
import { fetchCurrentUser, signOut, UNAUTHORIZED_EVENT } from './api'
import BusinessAccounts from './BusinessAccounts'
import Dashboard from './Dashboard'
import GstReconciliation from './GstReconciliation'
import GstReturns from './GstReturns'
import Gstr2b from './Gstr2b'
import HomePage from './HomePage'
import PurchaseInvoices from './PurchaseInvoices'
import SalesInvoices from './SalesInvoices'

const SESSION_KEY = 'zira_selected_business'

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
  // undefined while the sign-in check is running, null when signed out
  const [user, setUser] = useState(undefined)

  useEffect(() => {
    fetchCurrentUser()
      .catch(() => null)
      .then(current => {
        setUser(current)
        // A saved company is only reopened for a signed-in member.
        setSelectedBusiness(prev => (current && prev?.hasOwner ? prev : null))
      })

    function handleExpired() {
      setUser(null)
      handleLogout()
    }
    window.addEventListener(UNAUTHORIZED_EVENT, handleExpired)
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, handleExpired)
  }, [])

  async function handleSignOut() {
    try {
      await signOut()
    } catch (err) {
      window.alert(err.message)
      return
    }
    setUser(null)
    handleLogout()
  }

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

  if (user === undefined) {
    return null
  }

  if (!selectedBusiness) {
    return (
      <HomePage
        user={user}
        onSignedIn={setUser}
        onSignOut={handleSignOut}
        onLogin={handleLogin}
      />
    )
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

  const initials = (selectedBusiness.businessName || 'Z').charAt(0).toUpperCase()

  return (
    <div className="app-layout">
      <aside className="sidebar">
        <div className="brand zira-sidebar-brand">
          <div className="zira-sidebar-wordmark">
            <span className="zira-sidebar-name">Zira</span>
            <span className="zira-gst-pill">GST</span>
          </div>
          <small>Business Suite</small>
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
            <span className="breadcrumb">Zira GST / </span>
            <strong>{activePage}</strong>
          </div>
          <div className="top-actions">
            <span className="status">● {selectedBusiness.businessName}</span>
            <button className="switch-btn" onClick={handleLogout}>
              Switch Company
            </button>
            {user && (
              <button className="switch-btn" onClick={handleSignOut} title={user.id}>
                Sign Out
              </button>
            )}
            <div className="avatar">{initials}</div>
          </div>
        </header>

        <div className="page-content">
          {activePage === 'Business Accounts' ? (
            <BusinessAccounts
              selectedBusiness={selectedBusiness}
              onSelectBusiness={handleSelectBusiness}
              user={user}
              onSignedIn={setUser}
            />
          ) : activePage === 'Sales Invoices' ? (
            <SalesInvoices selectedBusiness={selectedBusiness} />
          ) : activePage === 'Purchase Invoices' ? (
            <PurchaseInvoices selectedBusiness={selectedBusiness} />
          ) : activePage === 'GSTR 2B' ? (
            <Gstr2b selectedBusiness={selectedBusiness} />
          ) : activePage === 'GST Reconciliation' ? (
            <GstReconciliation selectedBusiness={selectedBusiness} />
          ) : activePage === 'GST Returns' ? (
            <GstReturns selectedBusiness={selectedBusiness} />
          ) : activePage === 'Dashboard' ? (
            <Dashboard
              selectedBusiness={selectedBusiness}
              onNavigate={setActivePage}
            />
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
