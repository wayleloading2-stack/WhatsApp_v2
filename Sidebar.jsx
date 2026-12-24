import { useState } from 'react'
import { request } from './api'
import { Modal } from './ui'

function RoomForm({ user, join, close }) {
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function create(event) {
    event.preventDefault()
    if (!name.trim()) return setError('Введите название')
    setBusy(true)
    try {
      const room = await request('/rooms', { data: { name }, token: user.token })
      join(room.id)
      close()
    } catch (error) {
      setError(error.message)
      setBusy(false)
    }
  }

  return <Modal title="Новая комната" close={close}>
    <form onSubmit={create}>
      <label htmlFor="room-name">Название</label>
      <input id="room-name" autoFocus maxLength={36}
        value={name} onChange={event => setName(event.target.value)} />
      <p className="muted">Комната будет доступна всем участникам чата.</p>
      {error && <p role="alert">{error}</p>}
      <button className="primary" disabled={busy}>{busy ? 'Создаём…' : 'Создать комнату'}</button>
    </form>
  </Modal>
}

export default function Sidebar({ user, chat, logout, close }) {
  const [query, setQuery] = useState('')
  const [creating, setCreating] = useState(false)
  const rooms = chat.rooms.filter(r => r.name.toLowerCase().includes(query.trim().toLowerCase()))

  function join(id) {
    if (chat.room?.id !== id) chat.send({ type: 'join', room_id: id })
    close()
  }

  return <aside className="sidebar">
    <strong className="project-name">WhatsApp 2.0</strong>
    <div className="row">
      <h2>Комнаты</h2>
      <button className="mobile" aria-label="Закрыть меню" onClick={close}>Закрыть</button>
    </div>
    <div className="search">
      <input type="search" aria-label="Поиск комнат" placeholder="Поиск комнат"
        value={query} onChange={e => setQuery(e.target.value)} />
    </div>
    <nav>
      {rooms.map(room =>
        <button key={room.id} className="room" aria-current={room.id === chat.room?.id}
          disabled={!chat.connected} onClick={() => join(room.id)}>
          <span className="ellipsis">{room.name}</span>
          {room.online > 0 && <span className="counter" title="Сейчас онлайн">
            {room.online}
          </span>}
        </button>
      )}
      {!rooms.length && <p className="muted">{chat.connected ? 'Комнаты не найдены' : 'Загружаем…'}</p>}
      <button className="add" disabled={!chat.connected} onClick={() => setCreating(true)}>
        Создать комнату
      </button>
    </nav>
    <div className="row profile">
      <span className="ellipsis">{user.name}</span>
      <button aria-label="Выйти из аккаунта" onClick={logout}>Выйти</button>
    </div>
    {creating && <RoomForm user={user} join={id => { setQuery(''); join(id) }} close={() => setCreating(false)} />}
  </aside>
}
