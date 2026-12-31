import React, { useState } from 'react'
import { createRoot } from 'react-dom/client'
import ProjectDashboard from './ProjectDashboard'
import Login from './Login'
import './style.css'

function App() {
  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem('taskflow-user'))
    } catch {
      return null
    }
  })

  const logout = () => {
    sessionStorage.removeItem('taskflow-user')
    sessionStorage.removeItem('taskflow-user-id')
    setUser(null)
  }

  const pathname = window.location.pathname.toLowerCase()
  const accountRole = pathname === '/admin' || pathname === '/projectmanager'
    ? 'project_manager'
    : 'employee'

  return user
    ? <ProjectDashboard user={user} onLogout={logout} />
    : <Login accountRole={accountRole} onLogin={setUser} />
}

createRoot(document.getElementById('root')).render(<App />)
