import { useEffect, useRef, useState } from 'react'
import { request } from './api'

export default function useChat(user, logout) {
  const [rooms, setRooms] = useState([])
  const [roomId, setRoomId] = useState(null)
  const [members, setMembers] = useState([])
  const [messages, setMessages] = useState([])
  const [hasMore, setHasMore] = useState(false)
  const [typing, setTyping] = useState(null)
  const [connected, setConnected] = useState(false)
  const [error, setError] = useState('')
  const [fileVersion, setFileVersion] = useState(0)
  const socket = useRef(null)

  function send(data) {
    if (socket.current?.readyState !== WebSocket.OPEN) {
      setError('Нет соединения с сервером')
      return false
    }
    socket.current.send(JSON.stringify(data))
    return true
  }

  useEffect(() => {
    let retry, typingTimer
    let stopped = false

    function connect() {
      const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
      const ws = new WebSocket(protocol + '//' + location.host + '/ws')
      socket.current = ws
      let first = true

      ws.onopen = () => send({ token: user.token })
      ws.onmessage = event => {
        const data = JSON.parse(event.data)
        const message = data.message
        const eventRoom = data.room_id || message?.room_id
        if (eventRoom && data.type !== 'joined' && eventRoom !== Number(sessionStorage.getItem('room'))) return
        switch (data.type) {
          case 'rooms': {
            setRooms(data.rooms)
            if (first) {
              first = false
              const saved = sessionStorage.getItem('room')
              const room = data.rooms.find(r => r.id === Number(saved)) || data.rooms[0]
              if (saved !== '0' && room) send({ type: 'join', room_id: room.id })
              else setConnected(true)
            }
            break
          }
          case 'joined':
            sessionStorage.setItem('room', data.room_id)
            setRoomId(data.room_id)
            setMessages(data.messages)
            setFileVersion(v => v + 1)
            setHasMore(data.has_more)
            setTyping(null)
            setMembers([])
            setConnected(true)
            setError('')
            break
          case 'left':
            sessionStorage.setItem('room', '0')
            setRoomId(null)
            setMessages([])
            setMembers([])
            break
          case 'members':
            setMembers(data.members)
            break
          case 'message':
            setMessages(list => [...list, message])
            if (message.file) setFileVersion(v => v + 1)
            setTyping(id => id === message.user.id ? null : id)
            break
          case 'edit':
            setMessages(list => list.map(m => m.id === message.id ? message : m))
            break
          case 'delete':
            setMessages(list => list.filter(m => m.id !== data.id))
            setFileVersion(v => v + 1)
            break
          case 'typing':
            if (data.user_id !== user.id) {
              setTyping(data.user_id)
              clearTimeout(typingTimer)
              typingTimer = setTimeout(() => setTyping(null), 2300)
            }
            break
          case 'error':
            setError(data.detail)
        }
      }
      ws.onclose = event => {
        if (stopped) return
        if (event.code === 4401) return logout()
        setConnected(false)
        retry = setTimeout(connect, 2000)
      }
    }

    connect()
    return () => {
      stopped = true
      clearTimeout(retry)
      clearTimeout(typingTimer)
      socket.current.close()
    }
  }, [user])

  async function loadOlder() {
    try {
      const data = await request('/rooms/' + roomId + '/messages?before=' + messages[0].id)
      if (Number(sessionStorage.getItem('room')) !== roomId) return
      setMessages(list => [...data.messages, ...list])
      setHasMore(data.has_more)
    } catch (error) {
      setError(error.message)
    }
  }

  const room = rooms.find(r => r.id === roomId)
  const writer = members.find(m => m.id === typing && m.online)
  return { rooms, room, members, messages, fileVersion, hasMore, loadOlder, writer, connected, send, error, setError }
}
