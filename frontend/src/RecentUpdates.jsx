import React, { useCallback, useEffect, useState } from 'react'
import { api } from './api'
import { ASSIGNEES } from './constants'

export default function RecentUpdates({ task }) {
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
      await api(`/tasks/${task.id}/comments`, 'POST', { author, text: text.trim() })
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
      !ASSIGNEES.some(option => option.toLowerCase() === name.toLowerCase())
    )
  ]

  return (
    <div className="recent-updates">
      <form onSubmit={submit}>
        <select value={author} aria-label={`Employee updating ${task.title}`} onChange={e => setAuthor(e.target.value)}>
          <option value="">Select employee</option>
          {employees.map(name => <option key={name} value={name}>{name}</option>)}
        </select>
        {author && (
          <>
            <textarea rows="2" value={text} maxLength="1000" placeholder="Add recent update" onChange={e => setText(e.target.value)} />
            <button type="submit" disabled={busy || !text.trim()}>{busy ? 'Adding...' : 'Add update'}</button>
          </>
        )}
      </form>
      {error && <small className="recent-updates-error">{error}</small>}
      <div className="recent-updates-list">
        {comments.slice(0, 3).map(comment => (
          <div key={comment.id} className="recent-update">
            <b>{comment.author}</b>
            <time dateTime={comment.created_at}>{new Date(comment.created_at).toLocaleString()}</time>
            <p>{comment.text}</p>
          </div>
        ))}
      </div>
    </div>
  )
}
