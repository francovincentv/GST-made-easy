
import { useState } from 'react'

function BusinessAccounts() {
  const [business, setBusiness] = useState({
    name: 'ABC Enterprises Pvt Ltd',
    gstin: '29ABCDE1234F1Z5',
    pan: 'ABCDE1234F',
    state: 'Karnataka',
    email: 'accounts@abc-enterprises.in',
    phone: '+91 98765 43210'
  })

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

  const [newBusiness, setNewBusiness] = useState({
    name: '',
    gstin: '',
    pan: '',
    state: '',
    email: '',
    phone: ''
  })

  const [message, setMessage] = useState('')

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

  function registerBusiness(e) {
    e.preventDefault()
    setBusiness(newBusiness)
    setShowBusinessForm(false)
    setMessage('Business registered successfully.')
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
                  onChange={e => setNewBusiness({...newBusiness, name: e.target.value})}
                  placeholder="Enter registered business name"
                />
              </label>

              <label>
                GSTIN *
                <input
                  required
                  maxLength="15"
                  value={newBusiness.gstin}
                  onChange={e => setNewBusiness({...newBusiness, gstin: e.target.value.toUpperCase()})}
                  placeholder="15-character GSTIN"
                />
              </label>

              <label>
                PAN *
                <input
                  required
                  maxLength="10"
                  value={newBusiness.pan}
                  onChange={e => setNewBusiness({...newBusiness, pan: e.target.value.toUpperCase()})}
                  placeholder="10-character PAN"
                />
              </label>

              <label>
                State *
                <select
                  required
                  value={newBusiness.state}
                  onChange={e => setNewBusiness({...newBusiness, state: e.target.value})}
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
                  onChange={e => setNewBusiness({...newBusiness, email: e.target.value})}
                  placeholder="business@example.com"
                />
              </label>

              <label>
                Phone Number
                <input
                  value={newBusiness.phone}
                  onChange={e => setNewBusiness({...newBusiness, phone: e.target.value})}
                  placeholder="Business phone number"
                />
              </label>
            </div>

            <div className="form-actions">
              <button type="button" className="secondary-btn" onClick={() => setShowBusinessForm(false)}>
                Cancel
              </button>
              <button className="primary-btn" type="submit">
                Register Business
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="business-panel">
        <div className="panel-heading">
          <h2>Business Profile</h2>
          <span className="business-badge">● Active</span>
        </div>

        <div className="business-details">
          <div>
            <small>LEGAL BUSINESS NAME</small>
            <strong>{business.name}</strong>
          </div>
          <div>
            <small>GSTIN</small>
            <strong>{business.gstin}</strong>
          </div>
          <div>
            <small>PAN</small>
            <strong>{business.pan}</strong>
          </div>
          <div>
            <small>STATE</small>
            <strong>{business.state}</strong>
          </div>
          <div>
            <small>BUSINESS EMAIL</small>
            <strong>{business.email}</strong>
          </div>
          <div>
            <small>PHONE</small>
            <strong>{business.phone}</strong>
          </div>
        </div>
      </section>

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
                  onChange={e => setNewUser({...newUser, name: e.target.value})}
                  placeholder="Enter full name"
                />
              </label>

              <label>
                Email Address *
                <input
                  required
                  type="email"
                  value={newUser.email}
                  onChange={e => setNewUser({...newUser, email: e.target.value})}
                  placeholder="Enter email address"
                />
              </label>

              <label>
                Role *
                <select
                  value={newUser.role}
                  onChange={e => setNewUser({...newUser, role: e.target.value})}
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
    </div>
  )
}

export default BusinessAccounts
