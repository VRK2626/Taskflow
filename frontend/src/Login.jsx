import React, { useState } from 'react'
import { api, auth } from './api'

export default function Login({ onAuth }) {
  const [mode, setMode] = useState('in')
  const [f, setF] = useState({ name: '', email: '', password: '', confirm: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const up = mode === 'up'
  const field = k => ({ value: f[k], onChange: e => setF({ ...f, [k]: e.target.value }) })
  const switchTo = m => { setMode(m); setError('') }

  async function submit(e) {
    e.preventDefault()
    const email = f.email.trim()
    const msg = up && !f.name.trim() ? 'Enter your name.'
      : !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ? 'Enter a valid email address.'
      : !f.password ? 'Enter your password.'
      : up && f.password.length < 8 ? 'Password must be at least 8 characters.'
      : up && f.password !== f.confirm ? 'Passwords do not match.' : ''
    if (msg) return setError(msg)
    setBusy(true)
    try {
      const body = up ? { name: f.name.trim(), email, password: f.password } : { email, password: f.password }
      const { token, user } = await api(up ? '/auth/signup' : '/auth/login', 'POST', body)
      auth.set(token)
      onAuth(user)
    } catch (err) { setError(err.message); setBusy(false) }
  }

  return (
    <>
      <div className="topbar"><b className="brand">TaskFlow</b><span>Team Task Management</span></div>
      <main className="auth">
        <h1>Welcome to <em>TaskFlow</em></h1>
        <div className="tabs">
          <button type="button" className={up ? '' : 'on'} onClick={() => switchTo('in')}>Sign In</button>
          <button type="button" className={up ? 'on' : ''} onClick={() => switchTo('up')}>Sign Up</button>
        </div>
        <form onSubmit={submit} noValidate>
          {up && <label>Name <i>*</i><input autoComplete="name" {...field('name')} /></label>}
          <label>Email <i>*</i><input type="email" autoComplete="email" {...field('email')} /></label>
          <label>Password <i>*</i><input type="password" autoComplete={up ? 'new-password' : 'current-password'} {...field('password')} /></label>
          {up && <label>Confirm Password <i>*</i><input type="password" autoComplete="new-password" {...field('confirm')} /></label>}
          {up && <p className="note">* Password must be at least 8 characters.</p>}
          {error && <p className="error" role="alert">{error}</p>}
          <button className="submit" disabled={busy}>{up ? 'Create Account' : 'Sign In'}</button>
        </form>
      </main>
    </>
  )
}
