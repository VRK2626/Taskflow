import React, { useCallback, useEffect, useState } from 'react'
import { api } from './api'
import { formatTimestamp } from './constants'

export default function RecentUpdates({ task, user, projectRole = 'resource' }) {
  const [comments, setComments] = useState([])
  const [text, setText] = useState('')
  const [editing, setEditing] = useState(null)
  const [editText, setEditText] = useState('')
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

  const submit = async event => {
    event.preventDefault()
    if (!text.trim()) return
    setBusy(true)
    setError('')
    try {
      await api(`/tasks/${task.id}/comments`, 'POST', { text: text.trim() })
      setText('')
      await load()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  const saveEdit = async comment => {
    if (!editText.trim()) return
    setBusy(true)
    try {
      await api(`/tasks/${task.id}/comments/${comment.id}`, 'PATCH', { text: editText.trim() })
      setEditing(null)
      await load()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  const remove = async comment => {
    setBusy(true)
    try {
      await api(`/tasks/${task.id}/comments/${comment.id}`, 'DELETE')
      await load()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  const canManage = comment => projectRole === 'manager' || comment.author_id === user.id

  return (
    <div className="recent-updates">
      <form onSubmit={submit}>
        <textarea rows="2" value={text} maxLength="1000" placeholder={`Comment as ${user.name}`} onChange={e => setText(e.target.value)} />
        <button type="submit" disabled={busy || !text.trim()}>{busy ? 'Adding...' : 'Add comment'}</button>
      </form>
      {error && <small className="recent-updates-error">{error}</small>}
      <div className="recent-updates-list">
        {comments.slice(0, 3).map(comment => {
          const label = comment.deleted_at ? 'Deleted' : comment.updated_at ? 'Edited' : ''
          const timestamp = comment.updated_at || comment.created_at
          return (
            <div key={comment.id} className="recent-update">
              <div className="comment-line">
                {label && <span className={comment.deleted_at ? 'deleted-label' : 'edited-label'}>({label}) </span>}
                <b>{comment.author}</b>
                <time dateTime={timestamp}> - {formatTimestamp(timestamp)}</time>
                <span>: {comment.deleted_at ? <del>{comment.deleted_text || comment.text}</del> : comment.text}</span>
              </div>
              {canManage(comment) && !comment.deleted_at && (
                <div className="comment-actions">
                  <button type="button" className="icon-button" aria-label={`Edit comment by ${comment.author}`} title="Edit" onClick={() => {
                    setEditing(comment.id)
                    setEditText(comment.text)
                  }}>✎</button>
                  <button type="button" className="icon-button delete-icon" aria-label={`Delete comment by ${comment.author}`} title="Delete" onClick={() => remove(comment)}>🗑</button>
                </div>
              )}
              {editing === comment.id && (
                <div className="comment-edit">
                  <textarea rows="2" value={editText} maxLength="1000" onChange={e => setEditText(e.target.value)} />
                  <button type="button" onClick={() => saveEdit(comment)} disabled={!editText.trim() || busy}>Save</button>
                  <button type="button" onClick={() => setEditing(null)}>Cancel</button>
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
