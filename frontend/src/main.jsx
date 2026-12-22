import React, { useCallback, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { api } from './api'
import './style.css'

const STATUS = { yet_to_start: 'Yet To Start', in_progress: 'In Progress', ready_to_deploy: 'Ready to Deploy', on_hold: 'On-Hold', done: 'Done' }
const PRIORITY = { low: 'Low', medium: 'Medium', high: 'High' }
const AREAS = ['all', 'frontend', 'backend', 'database', 'management']
const CATEGORIES = ['enhancement', 'development', 'documentation', 'decommission']
const EMPTY = { title: '', description: '', assignees: [], areas: [], category: '', progress: 0, status: 'yet_to_start', priority: 'medium', due_date: '' }
const NOFILTER = { search: '', status: '', priority: '', assignee: '' }
const cap = s => s[0].toUpperCase() + s.slice(1)
const options = o => Object.entries(o).map(([v, l]) => <option key={v} value={v}>{l}</option>)
const list = a => a.map(v => <option key={v} value={v}>{cap(v)}</option>)
const ph = text => <option value="" disabled hidden>{text}</option>

function MultiSelect({ label, options, value, onChange, allowNew }) {
  const [draft, setDraft] = useState('')
  const add = () => { const n = draft.trim(); if (n && !value.includes(n)) onChange([...value, n]); setDraft('') }
  const toggle = o => onChange(value.includes(o) ? value.filter(v => v !== o) : [...value, o])
  return (
    <details className="ms">
      <summary className={value.length ? '' : 'ph'}>{value.length ? value.map(cap).join(', ') : label}</summary>
      <div>{options.map(o => <label key={o}><input type="checkbox" checked={value.includes(o)} onChange={() => toggle(o)} />{cap(o)}</label>)}</div>
      {allowNew && <div className="addname">
        <input placeholder="Add a name" maxLength="60" value={draft} onChange={e => setDraft(e.target.value)} onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), add())} />
        <button type="button" onClick={add}>Add</button>
      </div>}
    </details>
  )
}

function Updates({ task, onChange }) {
  const [items, setItems] = useState(null)
  const [text, setText] = useState('')
  const [author, setAuthor] = useState(() => { try { return localStorage.getItem('taskflow_author') || '' } catch { return '' } })
  const [error, setError] = useState('')
  const load = useCallback(() => api(`/tasks/${task.id}/comments`).then(setItems).catch(e => setError(e.message)), [task.id])
  useEffect(() => { load() }, [load])
  async function add(e) {
    e.preventDefault()
    if (!author.trim() || !text.trim()) return setError('Enter your name and an update.')
    try { await api(`/tasks/${task.id}/comments`, 'POST', { author: author.trim(), text }); try { localStorage.setItem('taskflow_author', author.trim()) } catch { /* storage unavailable */ } setText(''); setError(''); load(); onChange() }
    catch (err) { setError(err.message) }
  }
  return (
    <div className="updates">
      <form onSubmit={add}><input placeholder="Your name" maxLength="60" value={author} onChange={e => setAuthor(e.target.value)} /><input placeholder="Add today's update" maxLength="1000" value={text} onChange={e => setText(e.target.value)} /><button className="submit">Post</button></form>
      {error && <p className="error" role="alert">{error}</p>}
      {items?.map(c => <p key={c.id}><b>{c.author}</b> <small>{new Date(c.created_at).toLocaleString()}</small><br />{c.text}</p>)}
      {items && !items.length && <p>No updates yet.</p>}
    </div>
  )
}

function TaskForm({ task, users, onSaved, onCancel }) {
  const [form, setForm] = useState(() => Object.fromEntries(Object.keys(EMPTY).map(k => [k, task[k] ?? EMPTY[k]])))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const today = new Date().toLocaleDateString('en-CA')
  const set = (k, v) => setForm({ ...form, [k]: v })
  const field = name => ({ value: form[name], onChange: e => set(name, e.target.value) })
  async function save(e) {
    e.preventDefault()
    if (!form.title.trim()) return setError('Enter a title.')
    if (form.due_date && form.due_date < today && form.due_date !== task.due_date) return setError('Due date cannot be in the past.')
    setBusy(true)
    try {
      await api(task.id ? `/tasks/${task.id}` : '/tasks', task.id ? 'PATCH' : 'POST',
        { ...form, progress: Number(form.progress), due_date: form.due_date || null, category: form.category || null })
      onSaved()
    } catch (err) { setError(err.message); setBusy(false) }
  }
  return (
    <form className="panel" onSubmit={save} noValidate>
      <h2>{task.id ? 'Edit task' : 'New task'}</h2>
      <label>Title <i>*</i><input maxLength="120" autoFocus {...field('title')} /></label>
      <label>Description<textarea maxLength="2000" {...field('description')} /></label>
      <div className="field"><b>Assignees</b><MultiSelect label="Select assignees" options={[...new Set([...users, ...form.assignees])]} value={form.assignees} onChange={v => set('assignees', v)} allowNew /></div>
      <div className="field"><b>Area</b><MultiSelect label="Select area" options={AREAS} value={form.areas} onChange={v => set('areas', v)} /></div>
      <label>Category<select required {...field('category')}>{ph('Category')}{list(CATEGORIES)}</select></label>
      <label>Progress: {form.progress}%<input type="range" min="0" max="100" step="5" {...field('progress')} /></label>
      <label>Status<select {...field('status')}>{options(STATUS)}</select></label>
      <label>Priority<select {...field('priority')}>{options(PRIORITY)}</select></label>
      <label>Due date<input type="date" min={today} {...field('due_date')} /></label>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="footer"><button className="draft" type="button" onClick={onCancel}>Cancel</button><button className="submit" disabled={busy}>Save Task</button></div>
    </form>
  )
}

function TaskBoard() {
  const [tasks, setTasks] = useState(null)
  const [stats, setStats] = useState(null)
  const [filters, setFilters] = useState(NOFILTER)
  const [editing, setEditing] = useState(null)
  const [error, setError] = useState('')
  const [users, setUsers] = useState([])
  const [open, setOpen] = useState(null)
  const [version, setVersion] = useState(0)
  const reload = useCallback(() => setVersion(v => v + 1), [])

  useEffect(() => { api('/people').then(setUsers).catch(() => {}) }, [version])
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
      <header><h1>Welcome to <em>TaskFlow</em></h1><button className="outline" onClick={() => setEditing({ ...EMPTY, assignees: [] })}>Add New Task</button></header>
      {stats && <dl>{Object.entries({ total: 'Total', ...STATUS, overdue: 'Overdue' }).map(([k, l]) =>
        <div key={k} className={k}><dt>{l}</dt><dd>{stats[k]}</dd></div>)}</dl>}
      {editing && <TaskForm users={users} key={editing.id ?? 'new'} task={editing} onCancel={() => setEditing(null)} onSaved={() => { setEditing(null); reload() }} />}
      <div className="filters">
        <b>Filter Tasks</b>
        <input type="search" placeholder="Search tasks" {...filter('search')} />
        <select required {...filter('status')}>{ph('Status')}{options(STATUS)}</select>
        <select required {...filter('priority')}>{ph('Priority')}{options(PRIORITY)}</select>
        <select required {...filter('assignee')}>{ph('Assignee')}{users.map(u => <option key={u}>{u}</option>)}</select>
        {Object.values(filters).some(Boolean) && <button className="link" onClick={() => setFilters(NOFILTER)}>Clear</button>}
      </div>
      {error && <p className="error" role="alert">{error} <button onClick={reload}>Retry</button></p>}
      {!tasks ? !error && <p>Loading tasks…</p> : !tasks.length ? <p>No tasks found. Create one or change the filters.</p> :
        <div className="tablewrap"><table>
          <thead><tr><th>Category</th><th>Area</th><th className="task">Task</th><th>Assignees</th><th>Due Date</th><th>Progress</th><th>Status</th><th>Priority</th><th className="task">Latest Update</th><th></th></tr></thead>
          <tbody>{tasks.map(t => (
            <React.Fragment key={t.id}>
              <tr>
                <td>{t.category ? cap(t.category) : '-'}</td>
                <td>{t.areas.length ? t.areas.map(a => <span key={a} className="tag">{cap(a)}</span>) : '-'}</td>
                <td className="task"><b>{t.title}</b>{t.description && <p>{t.description}</p>}</td>
                <td>{t.assignees.length ? t.assignees.join(', ') : 'Unassigned'}</td>
                <td className={t.due_date && t.due_date < today && t.status !== 'done' ? 'error' : ''}>{t.due_date || '-'}</td>
                <td><div className="bar"><i style={{ width: t.progress + '%' }} /></div>{t.progress}%</td>
                <td className={'st ' + t.status}><select aria-label={`Status of ${t.title}`} value={t.status} onChange={e => act(`/tasks/${t.id}`, 'PATCH', { status: e.target.value })}>{options(STATUS)}</select></td>
                <td><span className={'tag ' + t.priority}>{PRIORITY[t.priority]}</span></td>
                <td className="task latest"><p title={t.latest_update || ''}>{t.latest_update || 'No updates yet'}</p><button className="link" onClick={() => setOpen(open === t.id ? null : t.id)}>Updates ({t.comment_count})</button></td>
                <td className="actions">
                  <button className="link" onClick={() => setEditing(t)}>Edit</button>
                  <button className="del" aria-label={`Delete ${t.title}`} title="Delete" onClick={() => window.confirm(`Delete "${t.title}"?`) && act(`/tasks/${t.id}`, 'DELETE')}>✕</button>
                </td>
              </tr>
              {open === t.id && <tr><td colSpan="10"><Updates task={t} onChange={reload} /></td></tr>}
            </React.Fragment>))}</tbody>
        </table></div>}
    </main></>
  )
}

createRoot(document.getElementById('root')).render(<TaskBoard />)
