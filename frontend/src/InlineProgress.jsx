import React, { useEffect, useState } from 'react'
import { clampProgress } from './constants'

export default function InlineProgress({ task, onChange, disabled = false }) {
  const [draft, setDraft] = useState(task.progress ?? 0)

  useEffect(() => {
    setDraft(task.progress ?? 0)
  }, [task.progress])

  const commit = value => {
    const progress = clampProgress(value)
    setDraft(progress)
    if (progress !== task.progress) onChange(progress)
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
          disabled={disabled}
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
          disabled={disabled}
          onChange={e => setDraft(e.target.value)}
          onBlur={() => commit(draft)}
          onKeyDown={e => {
            if (e.key === 'Enter') e.currentTarget.blur()
          }}
        />
        <span>%</span>
      </div>
    </div>
  )
}
