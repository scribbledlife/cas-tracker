'use client'

import { useEffect, useRef, useState, type ComponentProps } from 'react'

export function ConfirmButton({ ask, ...props }: { ask: string } & ComponentProps<'button'>) {
  return <button {...props} onClick={(e) => { if (!confirm(ask)) e.preventDefault() }} />
}

// Warns before leaving with unsaved text. Works because the app navigates with plain <a> links.
export function GuardedForm(props: ComponentProps<'form'>) {
  const dirty = useRef(false)
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (dirty.current) e.preventDefault() }
    addEventListener('beforeunload', warn)
    return () => removeEventListener('beforeunload', warn)
  }, [])
  return <form {...props} onChange={() => { dirty.current = true }} onSubmit={() => { dirty.current = false }} />
}

export function MinutesField({ initial }: { initial: number }) {
  const [value, setValue] = useState(String(initial))
  return (
    <div className="minutes">
      <label>Minutes <input type="number" name="minutes" required min={1} max={1440} value={value} onChange={(e) => setValue(e.target.value)} /></label>
      <div className="presets" role="group" aria-label="Duration presets">
        {[30, 60, 90, 120].map((m) => (
          <button key={m} type="button" aria-pressed={value === String(m)} onClick={() => setValue(String(m))}>{m}m</button>
        ))}
      </div>
    </div>
  )
}
