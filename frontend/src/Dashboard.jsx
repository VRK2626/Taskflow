import React, { useCallback, useEffect, useState } from 'react'
import { api } from './api'
import { ASSIGNEES, EMPTY, PRIORITY, STATUS, options } from './constants'
import InlineProgress from './InlineProgress'
import RecentUpdates from './RecentUpdates'
import StatusChart from './StatusChart'
import TaskForm from './TaskForm'

export default function Dashboard() {
  const [tasks, setTasks] = useState(null)
  const [stats, setStats] = useState(null)
  const [people, setPeople] = useState([])
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [toast, setToast] = useState('')
  const [initialLoading, setInitialLoading] = useState(true)
  const [filters, setFilters] = useState({ search: '', status: '', priority: '', assignee: '' })
  const [editing, setEditing] = useState(null)
  const [error, setError] = useState('')
  const [version, setVersion] = useState(0)

  const reload = useCallback(() => setVersion(v => v + 1), [])

  useEffect(() => {
    let active = true
    const fakeApiCall = () => new Promise(resolve => window.setTimeout(resolve, 1200))
    fakeApiCall().then(() => {
      if (active) setInitialLoading(false)
    })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (initialLoading) return
    let stale = false
    Promise.all([
      api('/tasks?' + new URLSearchParams(Object.entries(filters).filter(([, value]) => value))),
      api('/stats'),
      api('/people')
    ])
      .then(([taskData, statsData, peopleData]) => {
        if (!stale) {
          setTasks(taskData)
          setStats(statsData)
          setPeople(peopleData)
          setError('')
        }
      })
      .catch(e => {
        if (!stale) setError(e.message)
      })
    return () => { stale = true }
  }, [filters, version, initialLoading])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(''), 3000)
    return () => window.clearTimeout(timer)
  }, [toast])

  const act = async (...args) => {
    try {
      await api(...args)
      reload()
    } catch (e) {
      setError(e.message)
    }
  }

  const filter = name => ({
    'aria-label': name,
    value: filters[name],
    onChange: e => setFilters(prev => ({ ...prev, [name]: e.target.value }))
  })

  const today = new Date().toLocaleDateString('en-CA')

  const confirmDelete = async () => {
    if (!deleteTarget) return
    try {
      await api(`/tasks/${deleteTarget.id}`, 'DELETE')
      setDeleteTarget(null)
      setToast('Task deleted')
      reload()
    } catch (e) {
      setError(e.message)
      setDeleteTarget(null)
    }
  }

  if (initialLoading) {
    return (
      <main className="landing-loader" aria-live="polite">
        <div className="landing-loader-card">
          <div className="spinner" aria-hidden="true" />
          <h1>TaskFlow</h1>
          <p>Loading dashboard...</p>
        </div>
      </main>
    )
  }

  return (
    <>
      {toast && <div className="toast" role="status">{toast}</div>}
      {deleteTarget && (
        <div className="modal-backdrop" role="presentation">
          <div className="confirm-modal" role="dialog" aria-modal="true" aria-labelledby="delete-title">
            <h2 id="delete-title">Delete task?</h2>
            <p>Delete "{deleteTarget.title}"? This action cannot be undone.</p>
            <div className="modal-actions">
              <button type="button" className="draft" onClick={() => setDeleteTarget(null)}>Cancel</button>
              <button type="button" className="delete-confirm" onClick={confirmDelete}>Delete</button>
            </div>
          </div>
        </div>
      )}

      <div className="topbar">
        <b className="brand">TaskFlow</b>
        <span>Team Task Management</span>
      </div>

      <main>
        <header>
          <h1>Welcome to <em>TaskFlow</em></h1>
          <button className="outline" onClick={() => setEditing(EMPTY)}>Add New Task</button>
        </header>

        {stats && (
          <>
            <dl>
              {Object.entries({ total: 'Total', ...STATUS, overdue: 'Overdue' }).map(([key, label]) => (
                <div key={key} className={key}>
                  <dt>{label}</dt>
                  <dd>{stats[key] ?? 0}</dd>
                </div>
              ))}
            </dl>
            <StatusChart stats={stats} />
          </>
        )}

        {editing && (
          <TaskForm
            key={editing.id ?? 'new'}
            task={editing}
            onCancel={() => setEditing(null)}
            onSaved={message => {
              setEditing(null)
              setToast(message)
              reload()
            }}
          />
        )}

        <div className="filters">
          <b>Filter Tasks</b>
          <input type="search" placeholder="Search tasks" {...filter('search')} />
          <select {...filter('status')}><option value="">All statuses</option>{options(STATUS)}</select>
          <select {...filter('priority')}><option value="">All priorities</option>{options(PRIORITY)}</select>
          <select {...filter('assignee')}>
            <option value="">Everyone</option>
            {[...ASSIGNEES, ...people.filter(person => !ASSIGNEES.some(assignee => assignee.toLowerCase() === person.toLowerCase()))].map(name => (
              <option key={name} value={name}>{name}</option>
            ))}
          </select>
        </div>

        {error && <p className="error" role="alert">{error} <button onClick={reload}>Retry</button></p>}

        {!tasks ? (
          !error && <p>Loading tasks…</p>
        ) : !tasks.length ? (
          <p>No tasks found. Create one or change the filters.</p>
        ) : (
          <div className="tablewrap">
            <table>
              <thead>
                <tr>
                  <th>Task</th><th>Assignee</th><th>Priority</th><th>Progress</th>
                  <th>Due Date</th><th>Status</th><th>Recent updates</th><th></th>
                </tr>
              </thead>
              <tbody>
                {tasks.map(task => (
                  <tr key={task.id}>
                    <td><b>{task.title}</b>{task.description && <p>{task.description}</p>}</td>
                    <td>{task.assignees?.length ? task.assignees.join(', ') : 'Unassigned'}</td>
                    <td><span className={'tag ' + task.priority}>{PRIORITY[task.priority]}</span></td>
                    <td className="progress-cell">
                      <InlineProgress task={task} onChange={value => act(`/tasks/${task.id}`, 'PATCH', { progress: value })} />
                    </td>
                    <td className={task.due_date && task.due_date < today && task.status !== 'done' ? 'error' : ''}>
                      {task.due_date || '-'}
                    </td>
                    <td>
                      <select
                        className={`st ${task.status}`}
                        aria-label={`Status of ${task.title}`}
                        value={task.status}
                        onChange={e => act(`/tasks/${task.id}`, 'PATCH', { status: e.target.value })}
                      >
                        {options(STATUS)}
                      </select>
                    </td>
                    <td className="recent-updates-cell"><RecentUpdates task={task} /></td>
                    <td className="actions">
                      <button className="link" onClick={() => setEditing(task)}>Edit</button>
                      <button className="del" aria-label={`Delete ${task.title}`} title="Delete" onClick={() => setDeleteTarget(task)}>✕</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </>
  )
}
