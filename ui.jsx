import { useEffect, useRef } from 'react'

export function Modal({ title, close, children }) {
  const dialog = useRef(null)
  useEffect(() => {
    dialog.current.showModal()
  }, [])
  return <dialog ref={dialog} onCancel={close} aria-label={title}
    onClick={e => { if (e.target === dialog.current) close() }}>
    <div className="dialog-content">
      <div className="row">
        <h2>{title}</h2>
        <button aria-label="Закрыть" onClick={close}>Закрыть</button>
      </div>
      {children}
    </div>
  </dialog>
}
