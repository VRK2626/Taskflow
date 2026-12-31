import React from 'react'

export const STATUS = {
  yet_to_start: 'Yet to start',
  in_progress: 'In progress',
  ready_to_deploy: 'Ready to deploy',
  on_hold: 'On hold',
  completed: 'Completed'
}

export const PRIORITY = {
  low: 'Low',
  medium: 'Medium',
  high: 'High'
}

export const ASSIGNEES = [
  'Santosh',
  'Sathisha',
  'Apoorvi',
  'Vishwas',
  'Arvind',
  'Charles'
]

export const EMPTY = {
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

export const options = values =>
  Object.entries(values).map(([value, label]) =>
    React.createElement('option', { key: value, value }, label)
  )

export const clampProgress = value =>
  Math.min(100, Math.max(0, Number(value) || 0))

export const today = () => {
  const date = new Date()
  const offset = date.getTimezoneOffset() * 60 * 1000
  return new Date(date.getTime() - offset).toISOString().slice(0, 10)
}

export const formatDate = value => {
  if (!value) return '-'
  const [year, month, day] = value.slice(0, 10).split('-')
  return `${day}/${month}/${year}`
}

export const formatTimestamp = value =>
  value
    ? new Date(value).toLocaleString('en-GB', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      })
    : '-'
