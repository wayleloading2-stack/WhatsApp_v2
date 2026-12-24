export async function request(url, options = {}) {
  const { data, token, file } = options
  const headers = {}
  let body
  if (token) headers.Authorization = 'Bearer ' + token
  if (file) {
    body = new FormData()
    body.append('file', file)
  } else if (data) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(data)
  }
  let response
  try {
    response = await fetch('/api' + url, { method: body ? 'POST' : 'GET', headers, body })
  } catch {
    throw new Error('Сервер недоступен. Проверьте соединение')
  }
  const result = await response.json().catch(() => null)
  if (!response.ok) throw new Error(result?.detail || 'Не удалось выполнить запрос')
  return result
}
