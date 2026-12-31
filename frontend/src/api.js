export async function api(path, method = 'GET', body) {
  const userId = sessionStorage.getItem('taskflow-user-id')
  const profileRole = sessionStorage.getItem('taskflow-profile-role')
  let res
  try {
    res = await fetch('/api' + path, {
      method,
      headers: {
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(userId ? { 'X-User-ID': userId } : {}),
        ...(profileRole ? { 'X-Profile-Role': profileRole } : {})
      },
      body: body && JSON.stringify(body)
    })
  } catch { throw new Error('Cannot reach the server. Check that the backend is running.') }
  if (res.status === 204) return null
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    const d = data?.detail
    throw new Error(Array.isArray(d) ? d.map(e => `${e.loc.at(-1)}: ${e.msg}`).join('. ') : d || 'The server request failed. Check the backend terminal.')
  }
  return data
}
