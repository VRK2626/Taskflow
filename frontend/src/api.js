const K = 'taskflow_token'
export const auth = {
  get: () => { try { return localStorage.getItem(K) } catch { return null } },
  set: t => { try { localStorage.setItem(K, t) } catch { /* storage unavailable */ } },
  clear: () => { try { localStorage.removeItem(K) } catch { /* storage unavailable */ } },
}

export async function api(path, method = 'GET', body) {
  const headers = { ...(body && { 'Content-Type': 'application/json' }), ...(auth.get() && { Authorization: 'Bearer ' + auth.get() }) }
  let res
  try {
    res = await fetch('/api' + path, { method, headers, body: body && JSON.stringify(body) })
  } catch { throw new Error('Cannot reach the server. Check that the backend is running.') }
  if (res.status === 204) return null
  const data = await res.json().catch(() => null)
  if (res.status === 401 && !path.startsWith('/auth/')) window.dispatchEvent(new Event('taskflow:logout'))
  if (!res.ok) {
    const d = data?.detail
    throw new Error(Array.isArray(d) ? d.map(e => `${e.loc.at(-1)}: ${e.msg}`).join('. ') : d || 'The server request failed. Check the backend terminal.')
  }
  return data
}
