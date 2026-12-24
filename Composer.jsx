import { useEffect, useRef, useState } from 'react'
import { request } from './api'

export default function Composer({ chat, user, editing, cancel }) {
  const [text, setText] = useState(editing?.text || '')
  const [busy, setBusy] = useState(false)
  const input = useRef(null)
  const picker = useRef(null)
  const lastTyped = useRef(0)

  useEffect(() => {
    if (editing) input.current.focus()
  }, [editing])

  function change(event) {
    setText(event.target.value)
    if (!editing && Date.now() - lastTyped.current > 1000) {
      chat.send({ type: 'typing' })
      lastTyped.current = Date.now()
    }
  }

  function submit(e) {
    e.preventDefault()
    if (!text.trim() || busy || !chat.connected) return
    const action = editing ? { type: 'edit', id: editing.id, text } : { type: 'message', text }
    if (chat.send(action)) {
      setText('')
      cancel()
      input.current.focus()
    }
  }

  async function upload(event) {
    const file = event.target.files[0]
    event.target.value = ''
    if (!file) return
    if (file.size > 10 * 1024 * 1024) return chat.setError('Размер файла превышает 10 МБ')
    setBusy(true)
    try {
      await request('/rooms/' + chat.room.id + '/files', { token: user.token, file })
    } catch (error) {
      chat.setError(error.message)
    } finally {
      setBusy(false)
    }
  }

  return <footer>
    {editing && <div className="editing">
      Изменение сообщения
      <button onClick={cancel} aria-label="Отменить правку">Отменить</button>
    </div>}
    <form className="composer" onSubmit={submit}>
      <input type="file" ref={picker} hidden accept=".jpg,.jpeg,.png,.webp,.pdf,.txt" onChange={upload} />
      <button type="button" onClick={() => picker.current.click()}
        aria-label="Прикрепить файл" title="JPG, PNG, WebP, PDF или TXT до 10 МБ"
        disabled={editing || busy || !chat.connected}>Файл</button>
      <textarea ref={input} rows={1} placeholder={busy ? 'Загрузка файла…' : 'Напишите сообщение…'}
        aria-label="Сообщение" maxLength={2000} value={text} onChange={change}
        onKeyDown={e => {
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) submit(e)
          if (e.key === 'Escape') cancel()
        }} />
      <button className="primary" disabled={busy || !chat.connected || !text.trim()}
        aria-label={editing ? 'Сохранить' : 'Отправить'}>
        {editing ? 'Сохранить' : 'Отправить'}
      </button>
    </form>
  </footer>
}
