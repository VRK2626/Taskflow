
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

      onSaved()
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

      <label>
        Assignee
        <input
          maxLength="600"
          placeholder="Enter names separated by commas"
          {...field('assignee')}
        />
      </label>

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
          {...field('due_date')}
        />
      </label>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}

        <p className="note">
          * Title is mandatory. A due date cannot be in the past.
        </p>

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
  }, [filters, version])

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

  return (
    <>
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
            onSaved={() => {
              setEditing(null)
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

            {people.map(a => (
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
                          onClick={() =>
                            window.confirm(
                              `Delete "${t.title}"?`
                            ) &&
                            act(`/tasks/${t.id}`, 'DELETE')
                          }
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
