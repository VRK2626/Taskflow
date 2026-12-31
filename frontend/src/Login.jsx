import React, { useState } from 'react'
import { api } from './api'

export default function Login({ onLogin }) {
  const [mode, setMode] = useState('login')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)

  const login = async event => {
    event.preventDefault()
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const user = await api('/login', 'POST', { username, password })
      sessionStorage.setItem('taskflow-user-id', String(user.id))
      sessionStorage.setItem('taskflow-user', JSON.stringify(user))
      onLogin(user)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  const signup = async event => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await api('/signup', 'POST', { username, password, name, role: 'employee' })
      setMode('login')
      setPassword('')
      setError('')
      setName('')
      setNotice('Account created. Please log in.')
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="auth">
      <h1>TaskFlow</h1>
      <div className="tabs auth-tabs">
        <button type="button" className={mode === 'login' ? 'on' : ''} onClick={() => setMode('login')}>Login</button>
        <button type="button" className={mode === 'signup' ? 'on' : ''} onClick={() => setMode('signup')}>Sign up</button>
      </div>
      <form onSubmit={mode === 'login' ? login : signup} className="panel">
        {mode === 'signup' && <label>Full name<input value={name} onChange={e => setName(e.target.value)} required /></label>}
        <label>Username<input autoFocus value={username} onChange={e => setUsername(e.target.value)} required /></label>
        <label>Password<input type="password" value={password} onChange={e => setPassword(e.target.value)} required /></label>
        {error && <p className="error" role="alert">{error}</p>}
        {notice && <p role="status">{notice}</p>}
        <button className="submit auth-submit" disabled={busy}>{busy ? 'Please wait...' : mode === 'login' ? 'Login' : 'Create account'}</button>
      </form>
    </main>
  )
}
