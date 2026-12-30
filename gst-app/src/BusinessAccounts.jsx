import { useEffect, useState } from 'react'
import { createBusiness, fetchBusinesses, fetchBusinessUsers, fetchCurrentUser } from './api'
import OwnerFields, { EMPTY_OWNER, toOwnerPayload } from './OwnerFields'

const EMPTY_BUSINESS_FORM = {
  name: '',
  gstin: '',
  pan: '',
  state: '',
  email: '',
  phone: ''
}

function BusinessAccounts({ selectedBusiness, onSelectBusiness, user, onSignedIn }) {
  const [owner, setOwner] = useState(EMPTY_OWNER)
  const [accountUsers, setAccountUsers] = useState([])
  const [businesses, setBusinesses] = useState([])
  const [selectedBusinessId, setSelectedBusinessId] = useState(selectedBusiness?.id ?? null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const [members, setMembers] = useState([
    { id: 1, name: 'Admin User', email: 'admin@abc.in', role: 'Business Owner' },
    { id: 2, name: 'Rahul Sharma', email: 'rahul@abc.in', role: 'Accountant' },
    { id: 3, name: 'Priya Nair', email: 'priya@abc.in', role: 'Employee' }
  ])

  const [showUserForm, setShowUserForm] = useState(false)
  const [showBusinessForm, setShowBusinessForm] = useState(false)

  const [newUser, setNewUser] = useState({
    name: '',
    email: '',
    role: 'Employee'
  })

  const [newBusiness, setNewBusiness] = useState(EMPTY_BUSINESS_FORM)
  const [message, setMessage] = useState('')

  async function loadBusinesses() {
    setLoading(true)
    setError('')
    try {
      const data = await fetchBusinesses()
      setBusinesses(data)
      setSelectedBusinessId(prev => {
        if (prev && data.some(b => b.id === prev)) return prev
        if (selectedBusiness?.id && data.some(b => b.id === selectedBusiness.id)) {
          return selectedBusiness.id
        }
        return data.length > 0 ? data[0].id : null
      })
    } catch (err) {
      setError(err.message || 'Could not connect to the backend API.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadBusinesses()
  }, [])

  const activeBusiness =
    businesses.find(b => b.id === selectedBusinessId) || businesses[0] || selectedBusiness || null

  useEffect(() => {
    setAccountUsers([])
    if (!activeBusiness?.hasOwner) return
    let current = true
    fetchBusinessUsers(activeBusiness.id)
      .then(list => current && setAccountUsers(list))
      .catch(err => current && setError(err.message))
    return () => {
      current = false
    }
  }, [activeBusiness?.id, activeBusiness?.hasOwner])

  function handleBusinessSwitch(id) {
    setSelectedBusinessId(id)
    const found = businesses.find(b => b.id === id)
    if (found && onSelectBusiness) {
      onSelectBusiness(found)
    }
  }

  function addUser(e) {
    e.preventDefault()

    setMembers([
      ...members,
      { ...newUser, id: Date.now() }
    ])

    setNewUser({ name: '', email: '', role: 'Employee' })
    setShowUserForm(false)
    setMessage('User added successfully.')
  }

  function removeUser(id) {
    if (members.find(m => m.id === id)?.role === 'Business Owner') {
      setMessage('The Business Owner cannot be removed.')
      return
    }

    setMembers(members.filter(m => m.id !== id))
    setMessage('User removed successfully.')
  }

  async function registerBusiness(e) {
    e.preventDefault()
    setError('')
    setMessage('')
    setSubmitting(true)

    try {
      const created = await createBusiness(
        user ? newBusiness : { ...newBusiness, owner: toOwnerPayload(owner) }
      )
      if (!user) {
        onSignedIn(await fetchCurrentUser())
        setOwner(EMPTY_OWNER)
      }
      setBusinesses(prev =>
        [...prev, created].sort((a, b) => a.businessName.localeCompare(b.businessName))
      )
      setSelectedBusinessId(created.id)
      if (onSelectBusiness) {
        onSelectBusiness(created)
      }
      setNewBusiness(EMPTY_BUSINESS_FORM)
      setShowBusinessForm(false)
      setMessage('Business registered successfully.')
    } catch (err) {
      setError(err.message || 'Failed to register business.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="business-page">
      <div className="business-title">
        <div>
          <h1>Business Accounts</h1>
          <p>Manage business information and authorized users.</p>
        </div>

        <button
          className="primary-btn"
          onClick={() => setShowBusinessForm(!showBusinessForm)}
        >
          + Register Business
        </button>
      </div>

      {message && (
        <div className="success-message">
          {message}
          <button onClick={() => setMessage('')}>×</button>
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

      {showBusinessForm && (
        <section className="business-panel">
          <h2>Register a Business</h2>

          <form onSubmit={registerBusiness}>
            <div className="form-grid">
              <label>
                Legal Business Name *
                <input
                  required
                  value={newBusiness.name}
                  onChange={e => setNewBusiness({ ...newBusiness, name: e.target.value })}
                  placeholder="Enter registered business name"
                />
              </label>

              <label>
                GSTIN *
                <input
                  required
                  minLength="15"
                  maxLength="15"
                  value={newBusiness.gstin}
                  onChange={e => setNewBusiness({ ...newBusiness, gstin: e.target.value.toUpperCase() })}
                  placeholder="15-character GSTIN"
                />
              </label>

              <label>
                PAN *
                <input
                  required
                  minLength="10"
                  maxLength="10"
                  value={newBusiness.pan}
                  onChange={e => setNewBusiness({ ...newBusiness, pan: e.target.value.toUpperCase() })}
                  placeholder="10-character PAN"
                />
              </label>

              <label>
                State *
                <select
                  required
                  value={newBusiness.state}
                  onChange={e => setNewBusiness({ ...newBusiness, state: e.target.value })}
                >
                  <option value="">Select state</option>
                  {[
                    'Andhra Pradesh', 'Delhi', 'Gujarat', 'Karnataka',
                    'Kerala', 'Maharashtra', 'Tamil Nadu',
                    'Telangana', 'Uttar Pradesh', 'West Bengal'
                  ].map(state => <option key={state}>{state}</option>)}
                </select>
              </label>

              <label>
                Business Email *
                <input
                  type="email"
                  required
                  value={newBusiness.email}
                  onChange={e => setNewBusiness({ ...newBusiness, email: e.target.value })}
                  placeholder="business@example.com"
                />
              </label>

              <label>
                Phone Number
                <input
                  value={newBusiness.phone}
                  onChange={e => setNewBusiness({ ...newBusiness, phone: e.target.value })}
                  placeholder="Business phone number"
                />
              </label>
            </div>

            {!user && <OwnerFields value={owner} onChange={setOwner} />}

            <div className="form-actions">
              <button type="button" className="secondary-btn" onClick={() => setShowBusinessForm(false)}>
                Cancel
              </button>
              <button className="primary-btn" type="submit" disabled={submitting}>
                {submitting ? 'Registering...' : 'Register Business'}
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="business-panel">
        <div className="panel-heading">
          <h2>Business Profile</h2>
          <div className="panel-heading-right">
            {businesses.length > 1 && (
              <select
                className="business-selector"
                value={activeBusiness?.id ?? ''}
                onChange={e => handleBusinessSwitch(Number(e.target.value))}
              >
                {businesses.map(b => (
                  <option key={b.id} value={b.id}>
                    {b.businessName} ({b.gstin})
                  </option>
                ))}
              </select>
            )}
            {activeBusiness && <span className="business-badge">● Active</span>}
          </div>
        </div>

        {loading ? (
          <p className="subtext">Loading businesses from database...</p>
        ) : !activeBusiness ? (
          <p className="subtext">
            No businesses found in the database yet. Click + Register Business to add one.
          </p>
        ) : (
          <div className="business-details">
            <div>
              <small>LEGAL BUSINESS NAME</small>
              <strong>{activeBusiness.businessName}</strong>
            </div>
            <div>
              <small>GSTIN</small>
              <strong>{activeBusiness.gstin}</strong>
            </div>
            <div>
              <small>PAN</small>
              <strong>{activeBusiness.pan}</strong>
            </div>
            <div>
              <small>STATE</small>
              <strong>{activeBusiness.state || '—'}</strong>
            </div>
            <div>
              <small>BUSINESS EMAIL</small>
              <strong>{activeBusiness.email || '—'}</strong>
            </div>
            <div>
              <small>PHONE</small>
              <strong>{activeBusiness.phone || '—'}</strong>
            </div>
          </div>
        )}
      </section>

      {activeBusiness?.hasOwner ? (
      <section className="business-panel">
        <div className="panel-heading">
          <div>
            <h2>Business Users</h2>
            <p className="subtext">People with access to this business.</p>
          </div>
        </div>
        <div className="table-scroll">
          <table className="users-table">
            <thead>
              <tr>
                <th>USER ID</th>
                <th>USER</th>
                <th>EMAIL</th>
                <th>ROLE</th>
                <th>STATUS</th>
              </tr>
            </thead>
            <tbody>
              {accountUsers.map(member => (
                <tr key={member.id}>
                  <td>{member.id}</td>
                  <td><strong>{member.name}</strong></td>
                  <td>{member.email}</td>
                  <td><span className="role-tag">{member.role}</span></td>
                  <td><span className="user-status">{member.isActive ? 'Active' : 'Disabled'}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      ) : (
      <section className="business-panel">
        <div className="panel-heading">
          <div>
            <h2>Business Users</h2>
            <p className="subtext">
              {members.length} users have access to this business.
            </p>
          </div>

          <button className="primary-btn" onClick={() => setShowUserForm(!showUserForm)}>
            + Add User
          </button>
        </div>

        {showUserForm && (
          <form className="user-form" onSubmit={addUser}>
            <h3>Add a Business User</h3>

            <div className="form-grid">
              <label>
                Full Name *
                <input
                  required
                  value={newUser.name}
                  onChange={e => setNewUser({ ...newUser, name: e.target.value })}
                  placeholder="Enter full name"
                />
              </label>

              <label>
                Email Address *
                <input
                  required
                  type="email"
                  value={newUser.email}
                  onChange={e => setNewUser({ ...newUser, email: e.target.value })}
                  placeholder="Enter email address"
                />
              </label>

              <label>
                Role *
                <select
                  value={newUser.role}
                  onChange={e => setNewUser({ ...newUser, role: e.target.value })}
                >
                  <option>Employee</option>
                  <option>Accountant</option>
                  <option>CA Firm</option>
                  <option>Business Admin</option>
                </select>
              </label>
            </div>

            <div className="form-actions">
              <button type="button" className="secondary-btn" onClick={() => setShowUserForm(false)}>
                Cancel
              </button>
              <button type="submit" className="primary-btn">
                Add User
              </button>
            </div>
          </form>
        )}

        <div className="table-scroll">
          <table className="users-table">
            <thead>
              <tr>
                <th>USER</th>
                <th>EMAIL</th>
                <th>ROLE</th>
                <th>STATUS</th>
                <th>ACTION</th>
              </tr>
            </thead>
            <tbody>
              {members.map(member => (
                <tr key={member.id}>
                  <td><strong>{member.name}</strong></td>
                  <td>{member.email}</td>
                  <td><span className="role-tag">{member.role}</span></td>
                  <td><span className="user-status">Active</span></td>
                  <td>
                    {member.role === 'Business Owner' ? (
                      <span className="owner-label">Owner</span>
                    ) : (
                      <button className="remove-btn" onClick={() => removeUser(member.id)}>
                        Remove
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      )}
    </div>
  )
}

export default BusinessAccounts
