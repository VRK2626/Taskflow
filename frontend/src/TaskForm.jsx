import React, { useState } from 'react'
import { api } from './api'
import { ASSIGNEES, EMPTY, PRIORITY, STATUS, clampProgress, options, today } from './constants'

export default function TaskForm({ task, onSaved, onCancel }) {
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
    (task.assignees || []).filter(name =>
      !ASSIGNEES.some(predefined => predefined.toLowerCase() === name.toLowerCase())
    )
  )

  const selectedAssignees = form.assignee.split(',').map(name => name.trim()).filter(Boolean)
  const assigneeOptions = [...ASSIGNEES, ...customAssignees]

  const toggleAssignee = name => {
    const exists = selectedAssignees.some(selected => selected.toLowerCase() === name.toLowerCase())
    const next = exists
      ? selectedAssignees.filter(selected => selected.toLowerCase() !== name.toLowerCase())
      : [...selectedAssignees, name]
    setForm(prev => ({ ...prev, assignee: next.join(', ') }))
  }

  const addCustomAssignee = () => {
    const name = customAssignee.trim()
    if (!name) return
    if (!assigneeOptions.some(option => option.toLowerCase() === name.toLowerCase())) {
      setCustomAssignees(prev => [...prev, name])
    }
    if (!selectedAssignees.some(selected => selected.toLowerCase() === name.toLowerCase())) {
      setForm(prev => ({ ...prev, assignee: [...selectedAssignees, name].join(', ') }))
    }
    setCustomAssignee('')
  }

  const field = name => ({
    value: form[name],
    onChange: e => setForm(prev => ({ ...prev, [name]: e.target.value }))
  })

  function changeProgress(value) {
    setForm(prev => ({ ...prev, progress: value === '' ? '' : clampProgress(value) }))
  }

  async function save(e) {
    e.preventDefault()
    if (!form.title.trim()) return setError('Enter a title.')
    if (form.progress === '' || Number(form.progress) < 0 || Number(form.progress) > 100) {
      return setError('Progress must be between 0 and 100.')
    }
    if (form.due_date && form.due_date < today()) return setError('Due date cannot be in the past.')

    setBusy(true)
    setError('')
    const payload = {
      title: form.title.trim(),
      description: form.description,
      assignees: form.assignee.split(',').map(a => a.trim()).filter(Boolean),
      areas: form.areas || [],
      category: form.category || null,
      progress: Number(form.progress),
      status: form.status,
      priority: form.priority,
      due_date: form.due_date || null
    }

    try {
      await api(task.id ? `/tasks/${task.id}` : '/tasks', task.id ? 'PATCH' : 'POST', payload)
      onSaved(task.id ? 'Changes saved' : 'Task created')
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <form className="panel" onSubmit={save} noValidate>
      <h2>{task.id ? 'Edit task' : 'New task'}</h2>
      <label>Title <i>*</i><input maxLength="120" autoFocus {...field('title')} /></label>
      <label>Description<textarea maxLength="2000" {...field('description')} /></label>

      <fieldset className="assignee-field">
        <legend>Assignee</legend>
        <div className="assignee-options">
          {assigneeOptions.map(name => (
            <label key={name} className="assignee-option">
              <input
                type="checkbox"
                checked={selectedAssignees.some(selected => selected.toLowerCase() === name.toLowerCase())}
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
          <button type="button" onClick={addCustomAssignee}>Add</button>
        </div>
      </fieldset>

      <label>Status<select className={`st ${form.status}`} {...field('status')}>{options(STATUS)}</select></label>
      <label>Priority<select {...field('priority')}>{options(PRIORITY)}</select></label>

      <div className="progress-field">
        <label htmlFor="task-progress">Progress percentage</label>
        <div className="progress-input-row">
          <input id="task-progress" type="number" min="0" max="100" step="1" value={form.progress} onChange={e => changeProgress(e.target.value)} />
          <span>%</span>
        </div>
        <input className="progress-slider" type="range" min="0" max="100" step="1" value={clampProgress(form.progress)} onChange={e => changeProgress(e.target.value)} aria-label="Adjust progress percentage" />
      </div>

      <label>Due date<input type="date" min={today()} {...field('due_date')} /></label>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="footer">
        <button className="draft" type="button" onClick={onCancel}>Cancel</button>
        <button className="submit" disabled={busy}>{busy ? 'Saving...' : 'Save Task'}</button>
      </div>
    </form>
  )
}
