import React, { useState } from 'react'
import { api } from './api'
import { EMPTY, PRIORITY, STATUS, clampProgress, options, today } from './constants'

export default function TaskForm({ task, people, project, onSaved, onCancel }) {
  const [form, setForm] = useState(() => ({
    ...EMPTY,
    ...task,
    assignees: task.assignees || [],
    progress: task.progress ?? 0,
    due_date: task.due_date || ''
  }))
  const [assigneeOpen, setAssigneeOpen] = useState(false)
  const [assigneeDraft, setAssigneeDraft] = useState(form.assignees)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const field = name => ({
    value: form[name],
    onChange: e => setForm(prev => ({ ...prev, [name]: e.target.value }))
  })

  const changeStatus = value => {
    setForm(prev => ({
      ...prev,
      status: value,
      progress: value === 'yet_to_start' ? 0 : value === 'in_progress' && Number(prev.progress) === 0 ? 1 : prev.progress
    }))
  }

  const toggleAssignee = name => {
    setAssigneeDraft(prev => prev.includes(name)
      ? prev.filter(item => item !== name)
      : [...prev, name])
  }

  async function save(e) {
    e.preventDefault()
    if (!form.title.trim()) return setError('Enter a title.')
    if (form.status === 'yet_to_start' && Number(form.progress) !== 0) {
      return setError('Yet to Start tasks must remain at 0% progress.')
    }
    if (form.status === 'in_progress' && Number(form.progress) <= 0) {
      return setError('In Progress tasks must have progress greater than 0%.')
    }
    if (form.due_date) {
      if (form.status === 'yet_to_start' && form.due_date < today()) {
        return setError('Yet to Start tasks cannot have a past due date.')
      }
      if (form.status === 'completed' && form.due_date > today()) {
        return setError('Completed tasks cannot have a future due date.')
      }
    }

    setBusy(true)
    setError('')
    const payload = {
      title: form.title.trim(),
      description: form.description,
      project_id: project.id,
      assignees: form.assignees,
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

  const dateConstraint = form.status === 'yet_to_start'
    ? { min: today() }
    : form.status === 'completed'
      ? { max: today() }
      : {}

  return (
    <form className="panel" onSubmit={save} noValidate>
      <h2>{task.id ? 'Edit task' : 'New task'}</h2>
      <label>Title <i>*</i><input maxLength="120" autoFocus {...field('title')} /></label>
      <label>Description<textarea maxLength="2000" {...field('description')} /></label>

      <fieldset className="assignee-field">
        <legend>Assignee</legend>
        <button type="button" className="outline" onClick={() => {
          setAssigneeDraft(form.assignees)
          setAssigneeOpen(true)
        }}>
          {form.assignees.length ? form.assignees.join(', ') : 'Select project members'}
        </button>
        {assigneeOpen && (
          <div className="assignee-dropdown">
            <div className="assignee-options">
              {people.map(name => (
                <label key={name} className="assignee-option">
                  <input type="checkbox" checked={assigneeDraft.includes(name)} onChange={() => toggleAssignee(name)} />
                  {name}
                </label>
              ))}
            </div>
            <div className="footer">
              <button type="button" className="draft" onClick={() => setAssigneeOpen(false)}>Cancel</button>
              <button type="button" className="submit" onClick={() => {
                setForm(prev => ({ ...prev, assignees: assigneeDraft }))
                setAssigneeOpen(false)
              }}>OK</button>
            </div>
          </div>
        )}
      </fieldset>

      <label>Status<select className={`st ${form.status}`} value={form.status} onChange={e => changeStatus(e.target.value)}>{options(STATUS)}</select></label>
      <label>Priority<select {...field('priority')}>{options(PRIORITY)}</select></label>

      <div className="progress-field">
        <label htmlFor="task-progress">Progress percentage</label>
        <div className="progress-input-row">
          <input
            id="task-progress"
            type="number"
            min={form.status === 'in_progress' ? 1 : 0}
            max="100"
            step="1"
            value={form.progress}
            disabled={form.status === 'yet_to_start'}
            onChange={e => setForm(prev => ({ ...prev, progress: clampProgress(e.target.value) }))}
          />
          <span>%</span>
        </div>
        <input
          className="progress-slider"
          type="range"
          min={form.status === 'in_progress' ? 1 : 0}
          max="100"
          step="1"
          value={clampProgress(form.progress)}
          disabled={form.status === 'yet_to_start'}
          onChange={e => setForm(prev => ({ ...prev, progress: clampProgress(e.target.value) }))}
          aria-label="Adjust progress percentage"
        />
      </div>

      <label>Due date
        <input type="date" value={form.due_date} onChange={e => setForm(prev => ({ ...prev, due_date: e.target.value }))} {...dateConstraint} />
        {form.status === 'yet_to_start' && <small>Past dates are not allowed.</small>}
        {form.status === 'completed' && <small>Future dates are not allowed.</small>}
      </label>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="footer">
        <button className="draft" type="button" onClick={onCancel}>Cancel</button>
        <button className="submit" disabled={busy}>{busy ? 'Saving...' : 'Save Task'}</button>
      </div>
    </form>
  )
}
