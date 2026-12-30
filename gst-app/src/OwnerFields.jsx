export const EMPTY_OWNER = { fullName: '', email: '', password: '', confirm: '' }

// Returns the account payload, or throws if the two passwords differ.
export function toOwnerPayload({ fullName, email, password, confirm }) {
  if (password !== confirm) throw new Error('The two passwords do not match.')
  return { fullName: fullName.trim(), email: email.trim(), password }
}

function OwnerFields({ value, onChange }) {
  const field = (name, label, props) => (
    <label>
      {label}
      <input
        required
        value={value[name]}
        onChange={e => onChange({ ...value, [name]: e.target.value })}
        {...props}
      />
    </label>
  )

  return (
    <>
      <h3>Your Sign-in Account</h3>
      <p className="subtext">You will be the owner of this company.</p>
      <div className="form-grid">
        {field('fullName', 'Your Name *', { maxLength: 150, autoComplete: 'name' })}
        {field('email', 'Login Email *', { type: 'email', autoComplete: 'username' })}
        {field('password', 'Password *', { type: 'password', minLength: 10, autoComplete: 'new-password', placeholder: 'At least 10 characters' })}
        {field('confirm', 'Confirm Password *', { type: 'password', minLength: 10, autoComplete: 'new-password' })}
      </div>
    </>
  )
}

export default OwnerFields
