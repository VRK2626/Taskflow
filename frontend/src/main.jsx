import React, { useCallback, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { api } from './api'
import './style.css'

const STATUS = { todo: 'To do', in_progress: 'In progress', done: 'Done' }
const PRIORITY = { low: 'Low', medium: 'Medium', high: 'High' }
const EMPTY = { title: '', description: '', assignee: '', status: 'todo', priority: 'medium', due_date: '' }
const options = o => Object.entries(o).map(([v, l]) => <option key={v} value={v}>{l}</option>)

function TaskForm({ task, onSaved, onCancel }) {
  const [form, setForm] = useState(() => Object.fromEntries(Object.keys(EMPTY).map(k => [k, task[k] ?? ''])))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const field = name => ({ value: form[name], onChange: e => setForm({ ...form, [name]: e.target.value }) })
  async function save(e) {
    e.preventDefault()
    if (!form.title.trim()) return setError('Enter a title.')
    setBusy(true)
    try {
      await api(task.id ? `/tasks/${task.id}` : '/tasks', task.id ? 'PATCH' : 'POST', { ...form, due_date: form.due_date || null })
      onSaved()
    } catch (err) { setError(err.message); setBusy(false) }
  }
  return (
    <form className="panel" onSubmit={save} noValidate>
      <h2>{task.id ? 'Edit task' : 'New task'}</h2>
      <label>Title <i>*</i><input maxLength="120" autoFocus {...field('title')} /></label>
      <label>Description<textarea maxLength="2000" {...field('description')} /></label>
      <label>Assignee<input maxLength="60" {...field('assignee')} /></label>
      <label>Status<select {...field('status')}>{options(STATUS)}</select></label>
      <label>Priority<select {...field('priority')}>{options(PRIORITY)}</select></label>
      <label>Due date<input type="date" {...field('due_date')} /></label>
      {error && <p className="error" role="alert">{error}</p>}
      <p className="note">* Title is mandatory. A due date cannot be in the past.</p>
      <div className="footer"><button className="draft" type="button" onClick={onCancel}>Cancel</button><button className="submit" disabled={busy}>Save Task</button></div>
    </form>
  )
}

function App() {
  const [tasks, setTasks] = useState(null)
  const [stats, setStats] = useState(null)
  const [filters, setFilters] = useState({ search: '', status: '', priority: '', assignee: '' })
  const [editing, setEditing] = useState(null)
  const [error, setError] = useState('')
  const [version, setVersion] = useState(0)
  const reload = useCallback(() => setVersion(v => v + 1), [])

  useEffect(() => {
    let stale = false
    Promise.all([api('/tasks?' + new URLSearchParams(Object.entries(filters).filter(([, v]) => v))), api('/stats')])
      .then(([t, s]) => { if (!stale) { setTasks(t); setStats(s); setError('') } })
      .catch(e => { if (!stale) setError(e.message) })
    return () => { stale = true }
  }, [filters, version])

  const act = async (...args) => {
    try { await api(...args); reload() } catch (e) { setError(e.message) }
  }
  const filter = name => ({ 'aria-label': name, value: filters[name], onChange: e => setFilters({ ...filters, [name]: e.target.value }) })
  const today = new Date().toLocaleDateString('en-CA')

  return (
    <><div className="topbar"><b className="brand">TaskFlow</b><span>Team Task Management</span></div>
    <main>
      <header><h1>Welcome to <em>TaskFlow</em></h1><button className="outline" onClick={() => setEditing(EMPTY)}>Add New Task</button></header>
      {stats && <dl>{Object.entries({ total: 'Total', ...STATUS, overdue: 'Overdue' }).map(([k, l]) =>
        <div key={k} className={k}><dt>{l}</dt><dd>{stats[k]}</dd></div>)}</dl>}
      {editing && <TaskForm key={editing.id ?? 'new'} task={editing} onCancel={() => setEditing(null)} onSaved={() => { setEditing(null); reload() }} />}
      <div className="filters">
        <b>Filter Tasks</b>
        <input type="search" placeholder="Search tasks" {...filter('search')} />
        <select {...filter('status')}><option value="">All statuses</option>{options(STATUS)}</select>
        <select {...filter('priority')}><option value="">All priorities</option>{options(PRIORITY)}</select>
        <select {...filter('assignee')}><option value="">Everyone</option>{stats?.assignees.map(a => <option key={a}>{a}</option>)}</select>
      </div>
      {error && <p className="error" role="alert">{error} <button onClick={reload}>Retry</button></p>}
      {!tasks ? !error && <p>Loading tasks…</p> : !tasks.length ? <p>No tasks found. Create one or change the filters.</p> :
        <div className="tablewrap"><table>
          <thead><tr><th>Task</th><th>Assignee</th><th>Priority</th><th>Due Date</th><th>Status</th><th></th></tr></thead>
          <tbody>{tasks.map(t => (
            <tr key={t.id}>
              <td><b>{t.title}</b>{t.description && <p>{t.description}</p>}</td>
              <td>{t.assignee || 'Unassigned'}</td>
              <td><span className={'tag ' + t.priority}>{PRIORITY[t.priority]}</span></td>
              <td className={t.due_date && t.due_date < today && t.status !== 'done' ? 'error' : ''}>{t.due_date || '-'}</td>
              <td><select aria-label={`Status of ${t.title}`} value={t.status} onChange={e => act(`/tasks/${t.id}`, 'PATCH', { status: e.target.value })}>{options(STATUS)}</select></td>
              <td className="actions">
                <button className="link" onClick={() => setEditing(t)}>Edit</button>
                <button className="del" aria-label={`Delete ${t.title}`} title="Delete" onClick={() => window.confirm(`Delete "${t.title}"?`) && act(`/tasks/${t.id}`, 'DELETE')}>✕</button>
              </td>
            </tr>))}</tbody></table></div>}
    </main></>
  )
}

createRoot(document.getElementById('root')).render(<App />)
