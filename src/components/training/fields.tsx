import { useState } from 'react'

const BOX =
  'h-10 rounded-xl border border-line bg-black/30 px-2 text-center text-[17px] font-semibold tabular-nums outline-none focus:border-white/25'

function NumberBox({ label, value, max, onCommit, className }: { label: string; value: number; max: number; onCommit: (value: number) => void; className: string }) {
  const [draft, setDraft] = useState<string | null>(null)
  const commit = () => {
    if (draft !== null && draft !== '') onCommit(Math.min(max, Number(draft)))
    setDraft(null)
  }
  return (
    <input
      aria-label={label}
      inputMode="numeric"
      pattern="[0-9]*"
      enterKeyHint="done"
      value={draft ?? String(value)}
      onFocus={(e) => {
        setDraft(String(value))
        requestAnimationFrame(() => e.target.select())
      }}
      onChange={(e) => setDraft(e.target.value.replace(/\D/g, '').slice(0, String(max).length))}
      onBlur={commit}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      className={`${BOX} ${className}`}
    />
  )
}

export function DurationField({ label, value, min = 1, onChange }: { label: string; value: number; min?: number; onChange: (seconds: number) => void }) {
  const minutes = Math.floor(value / 60)
  const seconds = value % 60
  const set = (m: number, s: number) => onChange(Math.max(min, Math.min(5999, m * 60 + s)))
  return (
    <span className="flex items-center gap-1.5 text-[14px] text-text-2">
      <NumberBox label={`${label} : minutes`} value={minutes} max={99} onCommit={(m) => set(m, seconds)} className="w-12" />
      min
      <NumberBox label={`${label} : secondes`} value={seconds} max={59} onCommit={(s) => set(minutes, s)} className="w-12" />
      s
    </span>
  )
}

export function RepsField({ label, value, onChange }: { label: string; value: number; onChange: (reps: number) => void }) {
  return (
    <span className="flex items-center gap-1.5 text-[14px] text-text-2">
      <NumberBox label={label} value={value} max={999} onCommit={(reps) => onChange(Math.max(1, reps))} className="w-16" />
      répétitions
    </span>
  )
}
