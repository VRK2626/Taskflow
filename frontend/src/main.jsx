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
    sessionStorage.removeItem('taskflow-profile-role')
    setUser(null)
  }

  return user
    ? <ProjectDashboard user={user} onLogout={logout} />
    : <Login onLogin={setUser} />
}

createRoot(document.getElementById('root')).render(<App />)
