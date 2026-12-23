
import React, { useCallback, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { api } from './api'
import './style.css'

const STATUS = {
  yet_to_start: 'Yet to start',
  in_progress: 'In progress',
  ready_to_deploy: 'Ready to deploy',
  on_hold: 'On hold',
  done: 'Done'
}

const PRIORITY = {
  low: 'Low',
  medium: 'Medium',
  high: 'High'
}

const ASSIGNEES = [
  'Santosh',
  'Sathisha',
  'Apoorvi',
  'Vishwas',
  'Arvind',
  'Charles'
]

const EMPTY = {
  title: '',
  description: '',
  assignee: '',
  areas: [],
  category: null,
  progress: 0,
  status: 'yet_to_start',
  priority: 'medium',
  due_date: ''
}

const options = o =>
  Object.entries(o).map(([v, l]) => (
    <option key={v} value={v}>
      {l}
    </option>
  ))

const clampProgress = value =>
  Math.min(100, Math.max(0, Number(value) || 0))

const today = () => {
  const date = new Date()
  const offset = date.getTimezoneOffset() * 60 * 1000
  return new Date(date.getTime() - offset).toISOString().slice(0, 10)
}

function RecentUpdates({ task }) {
  const [comments, setComments] = useState([])
  const [author, setAuthor] = useState('')
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    try {
      setComments(await api(`/tasks/${task.id}/comments`))
    } catch (e) {
      setError(e.message)
    }
  }, [task.id])

  useEffect(() => {
    load()
  }, [load])

  const submit = async e => {
    e.preventDefault()
    if (!author || !text.trim()) return

    setBusy(true)
    setError('')
    try {
      await api(`/tasks/${task.id}/comments`, 'POST', {
        author,
        text: text.trim()
      })
      setText('')
      setAuthor('')
      await load()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  const employees = [
    ...ASSIGNEES,
    ...(task.assignees || []).filter(name =>
      !ASSIGNEES.some(option =>
        option.toLowerCase() === name.toLowerCase()
      )
    )
  ]

  return (
    <div className="recent-updates">
      <form onSubmit={submit}>
        <select
          value={author}
          aria-label={`Employee updating ${task.title}`}
          onChange={e => setAuthor(e.target.value)}
        >
          <option value="">Select employee</option>
          {employees.map(name => (
            <option key={name} value={name}>{name}</option>
          ))}
        </select>
        {author && (
          <>
            <textarea
              rows="2"
              value={text}
              maxLength="1000"
              placeholder="Add recent update"
              onChange={e => setText(e.target.value)}
            />
            <button type="submit" disabled={busy || !text.trim()}>
              {busy ? 'Adding...' : 'Add update'}
            </button>
          </>
        )}
      </form>

      {error && <small className="recent-updates-error">{error}</small>}

      <div className="recent-updates-list">
        {comments.slice(0, 3).map(comment => (
          <div key={comment.id} className="recent-update">
            <b>{comment.author}</b>
            <time dateTime={comment.created_at}>
              {new Date(comment.created_at).toLocaleString()}
            </time>
            <p>{comment.text}</p>
          </div>
        ))}
      </div>
    </div>
  )
}

function InlineProgress({ task, onChange }) {
  const [draft, setDraft] = useState(task.progress ?? 0)

  useEffect(() => {
    setDraft(task.progress ?? 0)
  }, [task.progress])

  const commit = value => {
    const progress = clampProgress(value)
    setDraft(progress)

    if (progress !== task.progress) {
      onChange(progress)
    }
  }

  const progress = clampProgress(draft)

  return (
    <div className="inline-progress">
      <div className="inline-progress-controls">
        <input
          className="inline-progress-slider"
          type="range"
          min="0"
          max="100"
          step="1"
          value={progress}
          aria-label={`Progress for ${task.title}`}
          onChange={e => setDraft(clampProgress(e.target.value))}
          onPointerUp={e => commit(e.currentTarget.value)}
          onKeyUp={e => commit(e.currentTarget.value)}
        />

        <input
          className="inline-progress-number"
          type="number"
          min="0"
          max="100"
          step="1"
          value={draft}
          aria-label={`Progress percentage for ${task.title}`}
          onChange={e => setDraft(e.target.value)}
          onBlur={() => commit(draft)}
          onKeyDown={e => {
            if (e.key === 'Enter') {
              e.currentTarget.blur()
            }
          }}
        />
        <span>%</span>
      </div>
    </div>
  )
}

function TaskForm({ task, onSaved, onCancel }) {
  const [form, setForm] = useState(() => ({
    ...EMPTY,
    ...task,
    assignee: (task.assignees || []).join(', '),
    progress: task.progress ?? 0,
    due_date: task.due_date || ''
  }))

  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [customAssignee, setCustomAssignee] = useState('')
  const [customAssignees, setCustomAssignees] = useState(() =>
    (task.assignees || []).filter(
      name => !ASSIGNEES.some(
        predefined => predefined.toLowerCase() === name.toLowerCase()
      )
    )
  )

  const selectedAssignees = form.assignee
    .split(',')
    .map(name => name.trim())
    .filter(Boolean)

  const assigneeOptions = [
    ...ASSIGNEES,
    ...customAssignees
  ]

  const toggleAssignee = name => {
    const exists = selectedAssignees.some(
      selected => selected.toLowerCase() === name.toLowerCase()
    )
    const next = exists
      ? selectedAssignees.filter(
          selected => selected.toLowerCase() !== name.toLowerCase()
        )
      : [...selectedAssignees, name]

    setForm(prev => ({
      ...prev,
      assignee: next.join(', ')
    }))
  }

  const addCustomAssignee = () => {
    const name = customAssignee.trim()
    if (!name) return

    if (!assigneeOptions.some(
      option => option.toLowerCase() === name.toLowerCase()
    )) {
      setCustomAssignees(prev => [...prev, name])
    }

    if (!selectedAssignees.some(
      selected => selected.toLowerCase() === name.toLowerCase()
    )) {
      setForm(prev => ({
        ...prev,
        assignee: [...selectedAssignees, name].join(', ')
      }))
    }
    setCustomAssignee('')
  }

  const field = name => ({
    value: form[name],
    onChange: e =>
      setForm(prev => ({
        ...prev,
        [name]: e.target.value
      }))
  })

  function changeProgress(value) {
    setForm(prev => ({
      ...prev,
      progress: value === ''
        ? ''
        : clampProgress(value)
    }))
  }

  async function save(e) {
    e.preventDefault()

    if (!form.title.trim()) {
      return setError('Enter a title.')
    }

    if (
      form.progress === '' ||
      Number(form.progress) < 0 ||
      Number(form.progress) > 100
    ) {
      return setError('Progress must be between 0 and 100.')
    }

    if (form.due_date && form.due_date < today()) {
      return setError('Due date cannot be in the past.')
    }

    setBusy(true)
    setError('')

    const payload = {
      title: form.title.trim(),
      description: form.description,
      assignees: form.assignee
        .split(',')
        .map(a => a.trim())
        .filter(Boolean),
      areas: form.areas || [],
      category: form.category || null,
      progress: Number(form.progress),
      status: form.status,
      priority: form.priority,
      due_date: form.due_date || null
    }

    try {
      await api(
        task.id ? `/tasks/${task.id}` : '/tasks',
        task.id ? 'PATCH' : 'POST',
        payload
      )

      onSaved(task.id ? 'Changes saved' : 'Task created')
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <form className="panel" onSubmit={save} noValidate>
      <h2>{task.id ? 'Edit task' : 'New task'}</h2>

      <label>
        Title <i>*</i>
        <input
          maxLength="120"
          autoFocus
          {...field('title')}
        />
      </label>

      <label>
        Description
        <textarea
          maxLength="2000"
          {...field('description')}
        />
      </label>

      <fieldset className="assignee-field">
        <legend>Assignee</legend>
        <div className="assignee-options">
          {assigneeOptions.map(name => (
            <label key={name} className="assignee-option">
              <input
                type="checkbox"
                checked={selectedAssignees.some(
                  selected => selected.toLowerCase() === name.toLowerCase()
                )}
                onChange={() => toggleAssignee(name)}
              />
              {name}
            </label>
          ))}
        </div>

        <div className="add-assignee">
          <input
            value={customAssignee}
            maxLength="60"
            placeholder="Add a new assignee"
            onChange={e => setCustomAssignee(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter') {
                e.preventDefault()
                addCustomAssignee()
              }
            }}
          />
          <button type="button" onClick={addCustomAssignee}>
            Add
          </button>
        </div>
      </fieldset>

      <label>
        Status
        <select
          className={`st ${form.status}`}
          {...field('status')}
        >
          {options(STATUS)}
        </select>
      </label>

      <label>
        Priority
        <select {...field('priority')}>
          {options(PRIORITY)}
        </select>
      </label>

      <div className="progress-field">
        <label htmlFor="task-progress">
          Progress percentage
        </label>

        <div className="progress-input-row">
          <input
            id="task-progress"
            type="number"
            min="0"
            max="100"
            step="1"
            value={form.progress}
            onChange={e => changeProgress(e.target.value)}
          />

          <span>%</span>
        </div>

        <input
          className="progress-slider"
          type="range"
          min="0"
          max="100"
          step="1"
          value={clampProgress(form.progress)}
          onChange={e => changeProgress(e.target.value)}
          aria-label="Adjust progress percentage"
        />
      </div>

      <label>
        Due date
        <input
          type="date"
          min={today()}
          {...field('due_date')}
        />
      </label>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}

        <div className="footer">
          <button
            className="draft"
            type="button"
            onClick={onCancel}
          >
            Cancel
          </button>

          <button
            className="submit"
            disabled={busy}
          >
            {busy ? 'Saving...' : 'Save Task'}
          </button>
        </div>
    </form>
  )
}

function App() {
  const [tasks, setTasks] = useState(null)
  const [stats, setStats] = useState(null)
  const [people, setPeople] = useState([])
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [toast, setToast] = useState('')
  const [initialLoading, setInitialLoading] = useState(true)

  const [filters, setFilters] = useState({
    search: '',
    status: '',
    priority: '',
    assignee: ''
  })

  const [editing, setEditing] = useState(null)
  const [error, setError] = useState('')
  const [version, setVersion] = useState(0)

  const reload = useCallback(
    () => setVersion(v => v + 1),
    []
  )

  useEffect(() => {
    let active = true

    const fakeApiCall = () =>
      new Promise(resolve => window.setTimeout(resolve, 1200))

    fakeApiCall().then(() => {
      if (active) setInitialLoading(false)
    })

    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (initialLoading) return

    let stale = false

    Promise.all([
      api(
        '/tasks?' +
        new URLSearchParams(
          Object.entries(filters).filter(([, v]) => v)
        )
      ),
      api('/stats'),
      api('/people')
    ])
      .then(([t, s, p]) => {
        if (!stale) {
          setTasks(t)
          setStats(s)
          setPeople(p)
          setError('')
        }
      })
      .catch(e => {
        if (!stale) {
          setError(e.message)
        }
      })

    return () => {
      stale = true
    }
  }, [filters, version, initialLoading])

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
    onChange: e =>
      setFilters(prev => ({
        ...prev,
        [name]: e.target.value
      }))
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

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(''), 3000)
    return () => window.clearTimeout(timer)
  }, [toast])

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
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}

      {deleteTarget && (
        <div className="modal-backdrop" role="presentation">
          <div className="confirm-modal" role="dialog" aria-modal="true" aria-labelledby="delete-title">
            <h2 id="delete-title">Delete task?</h2>
            <p>Delete "{deleteTarget.title}"? This action cannot be undone.</p>
            <div className="modal-actions">
              <button type="button" className="draft" onClick={() => setDeleteTarget(null)}>
                Cancel
              </button>
              <button type="button" className="delete-confirm" onClick={confirmDelete}>
                Delete
              </button>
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
          <h1>
            Welcome to <em>TaskFlow</em>
          </h1>

          <button
            className="outline"
            onClick={() => setEditing(EMPTY)}
          >
            Add New Task
          </button>
        </header>

        {stats && (
          <dl>
            {Object.entries({
              total: 'Total',
              ...STATUS,
              overdue: 'Overdue'
            }).map(([k, l]) => (
              <div key={k} className={k}>
                <dt>{l}</dt>
                <dd>{stats[k] ?? 0}</dd>
              </div>
            ))}
          </dl>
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

          <input
            type="search"
            placeholder="Search tasks"
            {...filter('search')}
          />

          <select {...filter('status')}>
            <option value="">All statuses</option>
            {options(STATUS)}
          </select>

          <select {...filter('priority')}>
            <option value="">All priorities</option>
            {options(PRIORITY)}
          </select>

          <select {...filter('assignee')}>
            <option value="">Everyone</option>

            {[
              ...ASSIGNEES,
              ...people.filter(person =>
                !ASSIGNEES.some(
                  assignee =>
                    assignee.toLowerCase() === person.toLowerCase()
                )
              )
            ].map(a => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </div>

        {error && (
          <p className="error" role="alert">
            {error}{' '}
            <button onClick={reload}>
              Retry
            </button>
          </p>
        )}

        {!tasks ? (
          !error && <p>Loading tasks…</p>
        ) : !tasks.length ? (
          <p>
            No tasks found. Create one or change the filters.
          </p>
        ) : (
          <div className="tablewrap">
            <table>
              <thead>
                <tr>
                  <th>Task</th>
                  <th>Assignee</th>
                  <th>Priority</th>
                  <th>Progress</th>
                  <th>Due Date</th>
                  <th>Status</th>
                  <th>Recent updates</th>
                  <th></th>
                </tr>
              </thead>

              <tbody>
                {tasks.map(t => {
                  return (
                    <tr key={t.id}>
                      <td>
                        <b>{t.title}</b>

                        {t.description && (
                          <p>{t.description}</p>
                        )}
                      </td>

                      <td>
                        {t.assignees?.length
                          ? t.assignees.join(', ')
                          : 'Unassigned'}
                      </td>

                      <td>
                        <span className={'tag ' + t.priority}>
                          {PRIORITY[t.priority]}
                        </span>
                      </td>

                      <td className="progress-cell">
                        <InlineProgress
                          task={t}
                          onChange={value =>
                            act(`/tasks/${t.id}`, 'PATCH', {
                              progress: value
                            })
                          }
                        />
                      </td>

                      <td
                        className={
                          t.due_date &&
                            t.due_date < today &&
                            t.status !== 'done'
                            ? 'error'
                            : ''
                        }
                      >
                        {t.due_date || '-'}
                      </td>

                      <td>
                        <select
                          className={`st ${t.status}`}
                          aria-label={`Status of ${t.title}`}
                          value={t.status}
                          onChange={e =>
                            act(`/tasks/${t.id}`, 'PATCH', {
                              status: e.target.value
                            })
                          }
                        >
                          {options(STATUS)}
                        </select>
                      </td>

                      <td className="recent-updates-cell">
                        <RecentUpdates task={t} />
                      </td>

                      <td className="actions">
                        <button
                          className="link"
                          onClick={() => setEditing(t)}
                        >
                          Edit
                        </button>

                        <button
                          className="del"
                          aria-label={`Delete ${t.title}`}
                          title="Delete"
                          onClick={() => setDeleteTarget(t)}
                        >
                          ✕
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </>
  )
}

createRoot(document.getElementById('root')).render(<App />)
