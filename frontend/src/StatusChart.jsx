import React, { useState } from 'react'
import { STATUS } from './constants'

const STATUS_CHART_COLORS = {
  yet_to_start: '#94a3b8',
  in_progress: '#3b82f6',
  ready_to_deploy: '#22c55e',
  on_hold: '#f59e0b',
  completed: '#8b5cf6',
  overdue: '#dc2626'
}

export default function StatusChart({ stats }) {
  const [tooltip, setTooltip] = useState(null)
  const statuses = [...Object.keys(STATUS), 'overdue']
  const labels = { ...STATUS, overdue: 'Overdue' }
  const chartValue = status =>
    status === 'overdue'
      ? Number(stats?.overdue) || 0
      : Math.max(0, (Number(stats?.[status]) || 0) -
        (Number(stats?.overdue_by_status?.[status]) || 0))
  const total = Number(stats?.total) || statuses.reduce(
    (sum, status) => sum + chartValue(status),
    0
  )
  const radius = 54
  const circumference = 2 * Math.PI * radius
  let offset = 0

  return (
    <section className="status-chart-card" aria-label="Task status chart">
      <div>
        <h2>Tasks by status</h2>
        <p>{total} tasks</p>
      </div>

      <div className="status-chart-wrap">
        {total > 0 ? (
          <div className="status-chart-container">
            {tooltip && (
              <div
                className="status-chart-tooltip"
                role="tooltip"
                style={{ left: tooltip.x, top: tooltip.y }}
              >
                <b>{tooltip.label}</b>
                <span>{tooltip.value} tasks</span>
              </div>
            )}
            <svg className="status-chart" viewBox="0 0 140 140" role="img" aria-label="Task status pie chart">
            <circle cx="70" cy="70" r={radius} fill="none" stroke="#e5e7eb" strokeWidth="20" />
            {statuses.map(status => {
              const value = chartValue(status)
              const segmentLength = total ? circumference * value / total : 0
              const segmentOffset = offset
              offset += segmentLength

              return value > 0 ? (
                <circle
                  key={status}
                  cx="70"
                  cy="70"
                  r={radius}
                  fill="none"
                  stroke={STATUS_CHART_COLORS[status]}
                  strokeWidth="20"
                  strokeDasharray={`${segmentLength} ${circumference - segmentLength}`}
                  strokeDashoffset={-segmentOffset}
                  transform="rotate(-90 70 70)"
                  className="status-chart-segment"
                  tabIndex="0"
                  onMouseMove={event => {
                    const bounds = event.currentTarget.ownerSVGElement.getBoundingClientRect()
                    setTooltip({
                      x: event.clientX - bounds.left,
                      y: event.clientY - bounds.top,
                      label: labels[status],
                      value
                    })
                  }}
                  onMouseLeave={() => setTooltip(null)}
                  onFocus={event => {
                    const bounds = event.currentTarget.ownerSVGElement.getBoundingClientRect()
                    setTooltip({
                      x: bounds.width / 2,
                      y: bounds.height / 2,
                      label: labels[status],
                      value
                    })
                  }}
                  onBlur={() => setTooltip(null)}
                />
              ) : null
            })}
            <text x="70" y="66" textAnchor="middle" className="status-chart-total">{total}</text>
            <text x="70" y="82" textAnchor="middle" className="status-chart-caption">tasks</text>
            </svg>
          </div>
        ) : (
          <div className="status-chart-empty">No tasks</div>
        )}

        <div className="status-chart-legend">
          {statuses.map(status => (
            <div className="status-chart-legend-item" key={status}>
              <span className="status-chart-swatch" style={{ background: STATUS_CHART_COLORS[status] }} />
              <span>{labels[status]}</span>
              <b>{chartValue(status)}</b>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
