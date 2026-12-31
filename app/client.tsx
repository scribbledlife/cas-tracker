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

// The real input covers the whole box, so click, keyboard and drag-and-drop all still work.
export function FileField({ accept, label, disabled }: { accept: string; label: string; disabled?: boolean }) {
  const [name, setName] = useState('')
  return (
    <label>{label}
      <span className="picker">
        <span className="btn" aria-hidden="true">Choose file</span>
        <span className="picker-name">{name || 'No file selected'}</span>
        <input type="file" name="file" required accept={accept} disabled={disabled} onChange={(e) => {
          const file = e.target.files?.[0]
          setName(file?.name ?? '')
          const category = e.target.form!.elements.namedItem('category') as HTMLSelectElement
          if (file?.type.startsWith('image/') && !category.value) category.value = 'photo'
        }} />
      </span>
    </label>
  )
}

// The unused field is disabled, so the browser neither checks it nor sends it.
export function SourceField({ accept }: { accept: string }) {
  const [link, setLink] = useState(false)
  return (
    <>
      <div className="actions" role="group" aria-label="Evidence source">
        <button type="button" aria-pressed={!link} onClick={() => setLink(false)}>File</button>
        <button type="button" aria-pressed={link} onClick={() => setLink(true)}>Link</button>
      </div>
      <div hidden={link}><FileField label="File (max 100 MB)" accept={accept} disabled={link} /></div>
      <label hidden={!link}>Link <input type="url" name="url" required disabled={!link} placeholder="https://" /></label>
    </>
  )
}

export function MinutesField() {
  const [value, setValue] = useState('')
  return (
    <div className="minutes">
      <label>Minutes <input type="number" name="minutes" required min={1} max={1440} value={value} onChange={(e) => setValue(e.target.value)} /></label>
      <div className="presets" role="group" aria-label="Duration presets">
        {[30, 60, 90, 120].map((m) => (
          <button key={m} type="button" aria-label={`Add ${m} minutes`} onClick={() => setValue((v) => String(Math.min(1440, (Number(v) || 0) + m)))}>+{m}m</button>
        ))}
      </div>
    </div>
  )
}

// Keys 1-8 jump to a week. Ignored while typing or with a modifier held.
export function WeekKeys({ weeks, base, tab }: { weeks: number; base: string; tab: string }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target instanceof Element ? e.target : null
      if (e.metaKey || e.ctrlKey || e.altKey || el?.closest('input, textarea, select, [contenteditable]')) return
      const n = Number(e.key)
      if (!Number.isInteger(n) || n < 1 || n > weeks) return
      location.assign(`${base}?week=${n}${tab}`)
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [weeks, base, tab])
  return null
}
