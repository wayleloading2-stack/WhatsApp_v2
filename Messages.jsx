import { useLayoutEffect, useRef, useState } from 'react'
import { Modal } from './ui'

function day(date) {
  const d = new Date(date)
  if (d.toDateString() === new Date().toDateString()) return 'Сегодня'
  return d.toLocaleDateString('ru', { day: 'numeric', month: 'long', year: 'numeric' })
}

function time(date) {
  return new Date(date).toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' })
}

export function Attachment({ file, compact }) {
  const [preview, setPreview] = useState(false)
  const url = '/api/files/' + file.id
  const image = file.mime_type.startsWith('image/')
  const size = file.size < 1024 ? file.size + ' Б' : file.size < 1048576 ? Math.ceil(file.size / 1024) + ' КБ' :
    (file.size / 1048576).toFixed(1) + ' МБ'

  return <div className={'attachment' + (compact ? ' compact' : '')}>
    {image && !compact &&
      <button className="thumb" onClick={() => setPreview(true)} aria-label={'Открыть ' + file.name}>
        <img src={url + '?preview=true'} alt={file.name} />
      </button>}
    <a className="download" href={url} download={file.name} title={'Скачать ' + file.name}>
      {file.name}
    </a> <small>{size}</small>
    {preview && <Modal title={file.name} close={() => setPreview(false)}>
      <img className="preview" src={url + '?preview=true'} alt={file.name} />
      <a href={url} download={file.name}>Скачать</a>
    </Modal>}
  </div>
}

export default function Messages({ chat, user, edit }) {
  const [deleting, setDeleting] = useState(null)
  const [loading, setLoading] = useState(false)
  const [showDown, setShowDown] = useState(false)
  const feed = useRef(null)
  const previousHeight = useRef(0)
  const { messages } = chat
  const last = messages.at(-1)

  function scrollDown() {
    feed.current.scrollTop = feed.current.scrollHeight
  }

  useLayoutEffect(() => {
    if (!showDown || last?.user.id === user.id) scrollDown()
  }, [last?.id])

  useLayoutEffect(() => {
    if (previousHeight.current) {
      feed.current.scrollTop += feed.current.scrollHeight - previousHeight.current
      previousHeight.current = 0
    }
  }, [messages[0]?.id])

  async function load() {
    setLoading(true)
    previousHeight.current = feed.current.scrollHeight
    await chat.loadOlder()
    setLoading(false)
  }

  return <div className="conversation">
    <div className="feed" ref={feed} onScroll={event => {
      const box = event.target
      setShowDown(box.scrollHeight - box.clientHeight - box.scrollTop > 110)
    }}>
      {chat.hasMore && <button className="older" disabled={loading} onClick={load}>
        {loading ? 'Загрузка…' : 'Загрузить предыдущие'}
      </button>}
      {!messages.length && <p className="empty">Пока нет сообщений</p>}
      {messages.map((m, index) => {
        const mine = m.user.id === user.id
        const previous = messages[index - 1]
        const newDay = !previous || day(previous.created_at) !== day(m.created_at)
        return <div key={m.id}>
          {newDay && <div className="date">{day(m.created_at)}</div>}
          <div className={mine ? 'message mine' : 'message'}>
            <div className="sender">
              <strong>{m.user.name}</strong>
              <time dateTime={m.created_at}>{time(m.created_at)}</time>
              {m.edited && <small>изменено</small>}
              {mine && <div className="actions">
                {!m.file && <button aria-label="Редактировать" onClick={() => edit(m)}>Изменить</button>}
                <button onClick={() => setDeleting(m.id)}>Удалить</button>
              </div>}
            </div>
            <div className="bubble">
              {m.file ? <Attachment file={m.file} /> : <span>{m.text}</span>}
            </div>
          </div>
        </div>
      })}
    </div>
    {showDown && <button className="down" onClick={scrollDown}>К новым сообщениям ↓</button>}
    {deleting && <Modal title="Удалить сообщение?" close={() => setDeleting(null)}>
      <p>Оно исчезнет у всех участников комнаты.</p>
      <button className="primary" onClick={() => {
        chat.send({ type: 'delete', id: deleting })
        setDeleting(null)
      }}>Удалить у всех</button>
    </Modal>}
  </div>
}
