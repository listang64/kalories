import { useState } from 'react'
import { formatLength, LIMITS, newStep, newStepId, totalSeconds, type ProgramInput, type StepKind } from '../../lib/training/model'
import { ConfirmDialog } from '../ConfirmDialog'
import { BigButton, Counter } from '../game/ui'
import { PlusIcon } from '../icons/PlusIcon'
import { DurationField } from './fields'
import { REST_RED, StepCard } from './StepCard'

interface Props {
  initial: ProgramInput
  existing: boolean
  onSave: (input: ProgramInput) => void
  onDelete: () => void
}

const ADD: { kind: StepKind; label: string }[] = [
  { kind: 'timer', label: 'Chrono' },
  { kind: 'reps', label: 'Répétitions' },
  { kind: 'rest', label: 'Récup' },
]

export function ProgramEditor({ initial, existing, onSave, onDelete }: Props) {
  const [draft, setDraft] = useState(initial)
  const [confirm, setConfirm] = useState(false)
  const [error, setError] = useState('')
  const steps = draft.steps
  const setSteps = (next: typeof steps) => setDraft({ ...draft, steps: next })
  const total = totalSeconds(draft)
  const reps = steps.some((step) => step.kind === 'reps')

  const save = () => {
    if (!draft.title.trim()) return setError('Donne un titre à ton programme.')
    if (!steps.some((step) => step.kind !== 'rest')) return setError('Ajoute au moins un exercice.')
    onSave(draft)
  }

  const move = (index: number, delta: number) => {
    const next = [...steps]
    const [item] = next.splice(index, 1)
    if (item) next.splice(index + delta, 0, item)
    setSteps(next)
  }

  return (
    <div className="flex flex-col gap-4 pb-2">
      <label className="block">
        <span className="label px-1">Titre du programme</span>
        <input
          value={draft.title}
          maxLength={LIMITS.title}
          placeholder="ex. Abdos express, Full body…"
          onChange={(e) => {
            setError('')
            setDraft({ ...draft, title: e.target.value })
          }}
          className="mt-1.5 h-12 w-full rounded-card border border-line bg-black/30 px-4 text-[17px] font-semibold outline-none placeholder:font-normal placeholder:text-text-2 focus:border-white/20"
        />
      </label>
      <ol className="flex flex-col gap-2.5">
        {steps.map((step, index) => (
          <StepCard
            key={step.id}
            step={step}
            index={index}
            count={steps.length}
            onChange={(next) => setSteps(steps.map((item) => (item.id === step.id ? next : item)))}
            onMove={(delta) => move(index, delta)}
            onDuplicate={() => steps.length < LIMITS.steps && setSteps([...steps.slice(0, index + 1), { ...step, id: newStepId() }, ...steps.slice(index + 1)])}
            onRemove={() => setSteps(steps.filter((item) => item.id !== step.id))}
          />
        ))}
      </ol>
      <div className="grid grid-cols-3 gap-2">
        {ADD.map(({ kind, label }) => (
          <button
            key={kind}
            type="button"
            disabled={steps.length >= LIMITS.steps}
            onClick={() => {
              setError('')
              setSteps([...steps, newStep(kind)])
            }}
            className="press flex h-12 items-center justify-center gap-1 rounded-xl border border-dashed text-[14px] font-medium disabled:opacity-30"
            style={{ borderColor: kind === 'rest' ? REST_RED : 'var(--color-accent)', color: kind === 'rest' ? REST_RED : 'var(--color-accent)' }}
          >
            <PlusIcon size={16} strokeWidth={2} />
            {label}
          </button>
        ))}
      </div>
      <section className="flex flex-col gap-3 rounded-card border border-line bg-surface-2 p-4">
        <Counter label="Nombre de tours" value={draft.rounds} min={1} max={LIMITS.rounds} onChange={(rounds) => setDraft({ ...draft, rounds })} />
        {draft.rounds > 1 && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[16px]">Récup entre les tours</span>
            <DurationField label="Récup entre les tours" value={draft.roundRest} min={0} onChange={(roundRest) => setDraft({ ...draft, roundRest: Math.min(LIMITS.roundRest, roundRest) })} />
          </div>
        )}
        <p className="text-[14px] text-text-2">
          Durée chronométrée : <span className="font-semibold text-text">{formatLength(total)}</span>
          {reps ? ' + les répétitions' : ''}
        </p>
      </section>
      {error && <p className="text-[15px] text-accent">{error}</p>}
      <BigButton onClick={save}>Enregistrer</BigButton>
      {existing && (
        <BigButton tone="danger" onClick={() => setConfirm(true)}>
          Supprimer le programme
        </BigButton>
      )}
      <ConfirmDialog
        open={confirm}
        title="Supprimer ce programme ?"
        message="Il disparaîtra pour tout le foyer."
        confirmLabel="Supprimer"
        cancelLabel="Annuler"
        onConfirm={() => {
          setConfirm(false)
          onDelete()
        }}
        onCancel={() => setConfirm(false)}
      />
    </div>
  )
}
