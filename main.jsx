import { useState, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import './style.css'
import { request } from './api'
import Chat from './Chat'

function Login({ onLogin }) {
  const [rooms, setRooms] = useState([])
  const [name, setName] = useState('')
  const [room, setRoom] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function loadRooms() {
    setError('')
    try {
      const result = await request('/rooms')
      setRooms(result)
      setRoom(result[0]?.id || '')
    } catch (error) {
      setError(error.message)
    }
  }

  useEffect(() => { loadRooms() }, [])

  async function submit(event) {
    event.preventDefault()
    if (!room) return loadRooms()
    if (!name.trim()) return setError('Введите имя')
    setBusy(true)
    try {
      const key = 'relay:' + name.trim()
      const token = localStorage.getItem(key)
      const user = await request('/login', { data: { name, token } })
      localStorage.setItem(key, user.token)
      sessionStorage.setItem('room', room)
      sessionStorage.setItem('user', JSON.stringify(user))
      onLogin(user)
    } catch (error) {
      setError(error.message)
      setBusy(false)
    }
  }

  return <main className="login">
    <form onSubmit={submit}>
      <h1>WhatsApp 2.0</h1>
      <label htmlFor="username">Имя</label>
      <input id="username" value={name} maxLength={24} autoComplete="nickname"
        onChange={event => setName(event.target.value)} />
      <label htmlFor="room">Комната</label>
      <select id="room" value={room} onChange={e => setRoom(e.target.value)}>
        {!room && <option>{error ? 'Комнаты недоступны' : 'Загрузка…'}</option>}
        {rooms.map(r => <option value={r.id} key={r.id}>{r.name}</option>)}
      </select>
      {error && <p role="alert">{error}</p>}
      <button className="primary" disabled={busy || (!room && !error)}>
        {busy ? 'Входим…' : !room && error ? 'Повторить подключение' : 'Войти в чат'}
      </button>
    </form>
  </main>
}

function App() {
  const [user, setUser] = useState(() => JSON.parse(sessionStorage.getItem('user')))

  function logout() {
    sessionStorage.removeItem('user')
    sessionStorage.removeItem('room')
    setUser(null)
  }

  return user ? <Chat user={user} logout={logout} /> : <Login onLogin={setUser} />
}

createRoot(document.getElementById('root')).render(<App />)
