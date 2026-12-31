import React, { useState } from 'react'
import { api } from './api'

export default function Login({ onLogin, accountRole = 'employee' }) {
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
      if (user.role !== accountRole) {
        setError(accountRole === 'project_manager'
          ? 'Use the Employee login for this account.'
          : 'Use a Project Manager login for this account.')
        return
      }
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
      await api('/signup', 'POST', { username, password, name, role: accountRole })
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
      <p className="auth-role-heading">
        {accountRole === 'project_manager' ? 'Project Manager / RM portal' : 'Employee portal'}
      </p>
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
      <nav className="auth-links" aria-label="Portal selection">
        {accountRole !== 'project_manager'
          ? <a href="/projectmanager">Project Manager / RM</a>
          : <a href="/">Employee</a>}
      </nav>
    </main>
  )
}
