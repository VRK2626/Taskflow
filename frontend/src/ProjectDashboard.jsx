import React, { useCallback, useEffect, useState } from 'react'
import { api } from './api'
import Dashboard from './Dashboard'
import StatusChart from './StatusChart'

export default function ProjectDashboard({ user, onLogout }) {
  const [projects, setProjects] = useState([])
  const [employees, setEmployees] = useState([])
  const [activeProject, setActiveProject] = useState(null)
  const [creating, setCreating] = useState(false)
  const [employeeOptionsOpen, setEmployeeOptionsOpen] = useState(false)
  const [editingProject, setEditingProject] = useState(null)
  const [deleteProjectTarget, setDeleteProjectTarget] = useState(null)
  const [managerMemberIds, setManagerMemberIds] = useState([])
  const [profileOpen, setProfileOpen] = useState(false)
  const [profileProjects, setProfileProjects] = useState([])
  const [overviewProject, setOverviewProject] = useState('all')
  const [overviewStats, setOverviewStats] = useState(null)
  const [profileRole, setProfileRole] = useState(
    () => sessionStorage.getItem('taskflow-profile-role') === 'manager' ? 'manager' : 'resource'
  )
  const [form, setForm] = useState({
    name: '',
    description: '',
    client: '',
    start_date: '',
    due_date: '',
    member_ids: []
  })
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    try {
      const memberships = await api('/profile/projects')
      setProfileProjects(memberships)
      const managerProjects = memberships.filter(project => project.project_role === 'manager')
      const storedRole = sessionStorage.getItem('taskflow-profile-role')
      const nextRole = storedRole === 'manager' && managerProjects.length ? 'manager' : 'resource'
      setProfileRole(nextRole)
      sessionStorage.setItem('taskflow-profile-role', nextRole)
      setProjects(await api(`/projects?role=${nextRole}`))
      if (nextRole === 'manager') setEmployees(await api('/employees'))
    } catch (e) {
      setError(e.message)
    }
  }, [user.role, profileRole])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    const path = overviewProject === 'all'
      ? '/stats'
      : `/stats?project_id=${overviewProject}`
    api(path)
      .then(setOverviewStats)
      .catch(() => setOverviewStats(null))
  }, [overviewProject])

  const switchRole = role => {
    if (role === 'manager' && !profileProjects.some(project => project.project_role === 'manager')) {
      setError('You do not have a manager role in any project.')
      setProfileOpen(false)
      return
    }
    setProfileRole(role)
    sessionStorage.setItem('taskflow-profile-role', role)
    setCreating(false)
    setEditingProject(null)
    setEmployeeOptionsOpen(false)
    setActiveProject(null)
    window.history.replaceState({ view: 'projects' }, '', window.location.pathname)
    setProfileOpen(false)
  }

  const initials = user.name.trim().split(/\s+/).slice(0, 2).map(part => part[0]?.toUpperCase()).join('')

  useEffect(() => {
    if (!profileOpen) return
    const close = event => {
      if (!event.target.closest('.profile-menu')) setProfileOpen(false)
    }
    const escape = event => {
      if (event.key === 'Escape') setProfileOpen(false)
    }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', escape)
    }
  }, [profileOpen])

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const projectId = params.get('project')
    if (projectId) {
      api(`/projects/${projectId}`)
        .then(detail => setActiveProject({
          ...detail,
          current_role: detail.members?.some(member => member.id === user.id && member.project_role === 'manager')
            ? 'manager'
            : 'resource'
        }))
        .catch(() => {
          setActiveProject(null)
          window.history.replaceState({ view: 'projects' }, '', window.location.pathname)
        })
    }

    const onPopState = event => {
      const id = new URLSearchParams(window.location.search).get('project')
      if (!id) {
        setActiveProject(null)
        return
      }
      api(`/projects/${id}`)
        .then(detail => setActiveProject({
          ...detail,
          current_role: detail.members?.some(member => member.id === user.id && member.project_role === 'manager')
            ? 'manager'
            : 'resource'
        }))
        .catch(() => setActiveProject(null))
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [profileRole])

  const showProjects = () => {
    setActiveProject(null)
    window.history.pushState({ view: 'projects' }, '', window.location.pathname)
  }

  const toggleMember = id => {
    setForm(previous => ({
      ...previous,
      member_ids: previous.member_ids.includes(id)
        ? previous.member_ids.filter(memberId => memberId !== id)
        : [...previous.member_ids, id]
    }))
  }

  const openProject = async project => {
    try {
      const detail = await api(`/projects/${project.id}`)
      setActiveProject({
        ...detail,
        current_role: detail.members?.some(member => member.id === user.id && member.project_role === 'manager')
          ? 'manager'
          : 'resource'
      })
      window.history.pushState({ view: 'project', projectId: detail.id }, '', `${window.location.pathname}?project=${detail.id}`)
    } catch (e) {
      setError(e.message)
    }
  }

  const submitProject = async event => {
    event.preventDefault()
    setError('')
    try {
      const project = await api(
        editingProject ? `/projects/${editingProject.id}` : '/projects',
        editingProject ? 'PATCH' : 'POST',
        {
        ...form,
        start_date: form.start_date || null,
        due_date: form.due_date || null
        }
      )
      if (editingProject) {
        await Promise.all(form.member_ids.map(memberId =>
          api(`/projects/${project.id}/members/${memberId}`, 'PATCH', {
            role: managerMemberIds.includes(memberId) ? 'manager' : 'resource'
          })
        ))
      }
      setCreating(false)
      setEditingProject(null)
      await load()
    } catch (e) {
      setError(e.message)
    }
  }

  const editProject = project => {
    setEditingProject(project)
    setForm({
      name: project.name,
      description: project.description || '',
      client: project.client || '',
      start_date: project.start_date || '',
      due_date: project.due_date || '',
      member_ids: (project.members || []).filter(member => member.id !== user.id).map(member => member.id)
    })
    setManagerMemberIds((project.members || []).filter(member =>
      member.id !== user.id && member.project_role === 'manager'
    ).map(member => member.id))
    setCreating(true)
  }

  const deleteProject = async () => {
    if (!deleteProjectTarget) return
    try {
      await api(`/projects/${deleteProjectTarget.id}`, 'DELETE')
      setDeleteProjectTarget(null)
      await load()
    } catch (e) {
      setError(e.message)
    }
  }

  if (activeProject) {
    return <Dashboard
      user={user}
      project={activeProject}
      projectRole={activeProject.current_role}
      onLogout={onLogout}
      onBackToProjects={showProjects}
      onOpenProfile={() => {
        setActiveProject(null)
        setProfileOpen(true)
        window.history.replaceState({ view: 'projects' }, '', window.location.pathname)
      }}
    />
  }

  return (
    <>
      <div className="topbar">
        <b className="brand">TaskFlow</b>
        <div className="profile-menu">
          <button type="button" className="profile-trigger" aria-label={`${user.name}, ${profileRole}`} onClick={() => setProfileOpen(value => !value)}>
            <span className="profile-avatar">{initials}</span>
            <span className="profile-trigger-label">{profileRole === 'manager' ? 'Manager' : 'Resource'} ▾</span>
          </button>
          {profileOpen && (
            <div className="profile-dropdown">
              <b>Switch profile</b>
              <button type="button" className={profileRole === 'resource' ? 'active-profile' : ''} onClick={() => switchRole('resource')}>
                <span>Resource</span>
              </button>
              <button
                type="button"
                className={profileRole === 'manager' ? 'active-profile' : ''}
                disabled={!profileProjects.some(project => project.project_role === 'manager')}
                onClick={() => switchRole('manager')}
              >
                <span>Manager</span>
              </button>
              <small>
                {profileProjects.filter(project => project.project_role === 'manager').length
                  ? 'Manager access is available in selected projects.'
                  : 'No project manager roles are assigned.'}
              </small>
              <button type="button" onClick={onLogout}><span>Logout</span></button>
            </div>
          )}
        </div>
      </div>
      <main>
        <header>
          <h1>Welcome, <em>{user.name}</em></h1>
          {profileRole === 'manager' && (
            <div className="project-page-actions">
              <button className="outline" onClick={() => {
                setEditingProject(null)
                setCreating(value => !value)
              }}>
                {creating ? 'Close' : 'Create new project'}
              </button>
            </div>
          )}
        </header>

        {creating && (
          <form className="panel project-form" onSubmit={submitProject}>
            <h2>{editingProject ? 'Edit project' : 'Create new project'}</h2>
            <label>Project name<input autoFocus value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} required /></label>
            <label>Description<textarea value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} /></label>
            <label>Client<input value={form.client} onChange={e => setForm({ ...form, client: e.target.value })} /></label>
            <div className="project-date-fields">
              <label>Start date<input type="date" value={form.start_date} onChange={e => setForm({ ...form, start_date: e.target.value })} /></label>
              <label>Due date<input type="date" min={form.start_date || undefined} value={form.due_date} onChange={e => setForm({ ...form, due_date: e.target.value })} /></label>
            </div>
            <fieldset className="assignee-field">
              <legend>Project employees</legend>
              <div className="employee-select">
                <button type="button" className="outline employee-select-trigger" onClick={() => setEmployeeOptionsOpen(value => !value)}>
                  {form.member_ids.length
                    ? employees.filter(employee => form.member_ids.includes(employee.id)).map(employee => employee.name).join(', ')
                    : 'Select employees'}
                </button>
                {employeeOptionsOpen && (
                  <div className="employee-select-options">
                    {employees.length ? employees.map(employee => (
                      <div key={employee.id} className="employee-option-row">
                        <label className="assignee-option">
                          <input type="checkbox" checked={form.member_ids.includes(employee.id)} onChange={() => toggleMember(employee.id)} />
                          {employee.name}
                        </label>
                        {editingProject && form.member_ids.includes(employee.id) && (
                          <select
                            aria-label={`Role for ${employee.name}`}
                            value={managerMemberIds.includes(employee.id) ? 'manager' : 'resource'}
                            onChange={e => setManagerMemberIds(previous =>
                              e.target.value === 'manager'
                                ? [...previous.filter(id => id !== employee.id), employee.id]
                                : previous.filter(id => id !== employee.id)
                            )}
                          >
                            <option value="resource">Resource</option>
                            <option value="manager">Manager</option>
                          </select>
                        )}
                      </div>
                    )) : <p>No signed-up employees available.</p>}
                    <button type="button" className="submit" onClick={() => setEmployeeOptionsOpen(false)}>Done</button>
                  </div>
                )}
              </div>
            </fieldset>
            <div className="footer">
              <button type="button" className="draft" onClick={() => {
                setCreating(false)
                setEditingProject(null)
              }}>Cancel</button>
              <button type="submit" className="submit">{editingProject ? 'Save changes' : 'Create project'}</button>
            </div>
          </form>
        )}

        {error && <p className="error" role="alert">{error}</p>}
        <section className="project-overview">
          <div className="project-overview-filter">
            <label>Project overview
              <select value={overviewProject} onChange={e => setOverviewProject(e.target.value)}>
                <option value="all">All projects</option>
                {projects.map(project => (
                  <option key={project.id} value={project.id}>{project.name}</option>
                ))}
              </select>
            </label>
          </div>
          {overviewStats && <StatusChart stats={overviewStats} />}
        </section>
        <section className="project-grid" aria-label="Projects">
          {projects.map(project => (
            <article key={project.id} className="project-card">
              <button type="button" className="project-card-open" onClick={() => openProject(project)}>
                <h2>{project.name}</h2>
                <p>{project.description || 'No description provided.'}</p>
                <span>{project.client || 'Internal project'} · {project.task_count ?? 0} tasks</span>
              </button>
              {profileRole === 'manager' && (
                <div className="project-card-actions">
                  <button type="button" className="icon-button" aria-label={`Edit ${project.name}`} title="Edit" onClick={() => editProject(project)}>✎</button>
                  <button type="button" className="icon-button delete-icon" aria-label={`Delete ${project.name}`} title="Delete" onClick={() => setDeleteProjectTarget(project)}>🗑</button>
                </div>
              )}
            </article>
          ))}
          {!projects.length && <p>{profileRole === 'manager' ? 'Create your first project to get started.' : 'You are not currently assigned to a project.'}</p>}
        </section>
        {deleteProjectTarget && (
          <div className="modal-backdrop" role="presentation">
            <div className="confirm-modal" role="dialog" aria-modal="true" aria-labelledby="delete-project-title">
              <h2 id="delete-project-title">Delete project?</h2>
              <p>Delete "{deleteProjectTarget.name}" and all of its tasks? This action cannot be undone.</p>
              <div className="modal-actions">
                <button type="button" className="draft" onClick={() => setDeleteProjectTarget(null)}>Cancel</button>
                <button type="button" className="delete-confirm" onClick={deleteProject}>Delete</button>
              </div>
            </div>
          </div>
        )}
      </main>
    </>
  )
}
