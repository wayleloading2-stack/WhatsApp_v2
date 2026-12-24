import { useState, useEffect } from 'react'
import { Modal } from './ui'
import { request } from './api'
import Sidebar from './Sidebar'
import Messages, { Attachment } from './Messages'
import Composer from './Composer'
import useChat from './useChat'
import './chat.css'

function Details({ chat, user, close }) {
  const members = [...chat.members].sort((a, b) => b.online - a.online)
  const [files, setFiles] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    setError('')
    request('/rooms/' + chat.room.id + '/files')
      .then(result => { if (active) setFiles(result) })
      .catch(error => { if (active) setError(error.message) })
    return () => { active = false }
  }, [chat.room.id, chat.fileVersion])

  return <aside className="details">
    <div className="row">
      <h2>Участники <span>{members.length}</span></h2>
      <button onClick={close} aria-label="Скрыть участников">×</button>
    </div>
    {members.map(m => <div className="member" key={m.id}>
      <span className={m.online ? 'online' : 'offline'} title={m.online ? 'В сети' : 'Не в сети'} />
      <span className="ellipsis">{m.name}{user.id === m.id && ' (вы)'}</span>
    </div>)}
    <h2 className="files-title">Файлы <span>{files?.length}</span></h2>
    {error ? <p role="alert">{error}</p> : !files ? <p className="muted">Загрузка…</p> :
      files.length === 0 ? <p className="muted">Файлов пока нет</p> :
      files.map(file => <Attachment key={file.id} file={file} compact />)}
  </aside>
}

function SearchDialog({ room, close }) {
  const [text, setText] = useState('')
  const [results, setResults] = useState(null)
  const [more, setMore] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function search(older) {
    const params = new URLSearchParams({ q: text.trim() })
    if (older) params.set('before', results.at(-1).id)
    setBusy(true)
    setError('')
    try {
      const data = await request('/rooms/' + room.id + '/messages?' + params)
      setResults([...(older ? results : []), ...data.messages.reverse()])
      setMore(data.has_more)
    } catch (error) {
      setError(error.message)
    } finally {
      setBusy(false)
    }
  }

  return <Modal title={'Поиск в «' + room.name + '»'} close={close}>
    <form className="find" onSubmit={e => { e.preventDefault(); search(false) }}>
      <input placeholder="Текст сообщения" autoFocus maxLength={100} disabled={busy}
        value={text} onChange={e => { setText(e.target.value); setResults(null); setMore(false) }} />
      <button className="primary" disabled={!text.trim() || busy}>Найти</button>
    </form>
    {error && <p role="alert">{error}</p>}
    {busy && <p className="muted">Ищем…</p>}
    {results?.length === 0 && <p className="muted">Ничего не найдено</p>}
    {results?.map(m => <article key={m.id}>
      <strong>{m.user.name}</strong> <time>{new Date(m.created_at).toLocaleString('ru')}</time>
      <p>{m.text}</p>
    </article>)}
    {more && <button className="older" disabled={busy} onClick={() => search(true)}>Показать ещё</button>}
  </Modal>
}

function Conversation({ chat, user, showMenu, toggleDetails, details }) {
  const [editing, setEditing] = useState(null)
  const [search, setSearch] = useState(false)
  return <>
    <header>
      <button className="mobile" aria-label="Открыть меню" onClick={showMenu}>Комнаты</button>
      <div className="heading">
        <h1 className="ellipsis">{chat.room.name}</h1>
        <small aria-live="polite">
          {!chat.connected ? 'Восстанавливаем соединение…' : chat.writer ?
            chat.writer.name + ' печатает…' : chat.room.online + ' онлайн'}
        </small>
      </div>
      <div className="tools">
        <button aria-label="Поиск по сообщениям" title="Поиск по сообщениям"
          onClick={() => setSearch(true)}>Поиск</button>
        <button aria-label="Участники и вложения"
          aria-pressed={details} onClick={toggleDetails}>Участники и файлы</button>
        <button aria-label="Выйти из комнаты"
          onClick={() => chat.send({ type: 'leave' })}>Покинуть комнату</button>
      </div>
    </header>
    <Messages chat={chat} user={user} edit={setEditing} />
    <Composer key={editing?.id || 0} chat={chat} user={user} editing={editing}
      cancel={() => setEditing(null)} />
    {search && <SearchDialog room={chat.room} close={() => setSearch(false)} />}
  </>
}

export default function Chat({ user, logout }) {
  const chat = useChat(user, logout)
  const [menu, setMenu] = useState(false)
  const [details, setDetails] = useState(window.innerWidth >= 1080)

  useEffect(() => {
    const wide = window.matchMedia('(min-width: 1080px)')
    function resize() {
      setMenu(false)
      setDetails(wide.matches)
    }
    wide.addEventListener('change', resize)
    return () => wide.removeEventListener('change', resize)
  }, [])

  return <main className={'chat' + (menu ? ' menu-open' : '')}>
    {(menu || (details && chat.room)) && <button aria-label="Закрыть панель"
      className={'overlay' + (menu ? ' left' : '')}
      onClick={() => menu ? setMenu(false) : setDetails(false)} />}
    <Sidebar user={user} chat={chat} logout={logout} close={() => setMenu(false)} />
    <section className="main">
      {chat.room ? <Conversation key={chat.room.id} chat={chat} user={user} showMenu={() => setMenu(true)}
        details={details} toggleDetails={() => setDetails(!details)} /> :
        <div className="empty">
          <h2>{chat.connected ? 'Выберите комнату' : 'Подключение…'}</h2>
          <button className="primary mobile" onClick={() => setMenu(true)}>Список комнат</button>
        </div>}
    </section>
    {details && chat.room && <Details key={chat.room.id} chat={chat} user={user} close={() => setDetails(false)} />}
    {chat.error && <div className="toast" role="alert">
      {chat.error}
      <button onClick={() => chat.setError('')} aria-label="Закрыть ошибку">Закрыть</button>
    </div>}
  </main>
}
