import type { ReactNode } from 'react'
import { KIND_LABELS, LIMITS, type Step, type StepKind } from '../../lib/training/model'
import { ArrowUpIcon } from '../icons/ArrowUpIcon'
import { TrashIcon } from '../icons/TrashIcon'
import { Segmented } from '../Segmented'
import { DurationField, RepsField } from './fields'

export const REST_RED = '#FF4D4D'

interface Props {
  step: Step
  index: number
  count: number
  onChange: (step: Step) => void
  onMove: (delta: number) => void
  onDuplicate: () => void
  onRemove: () => void
}

function Action({ label, onClick, disabled = false, children }: { label: string; onClick: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="press grid size-9 place-items-center rounded-full bg-white/8 text-text-2 disabled:opacity-30"
    >
      {children}
    </button>
  )
}

export function StepCard({ step, index, count, onChange, onMove, onDuplicate, onRemove }: Props) {
  const rest = step.kind === 'rest'
  return (
    <li className="rounded-card border border-line bg-surface-2 p-3" style={{ borderLeft: `4px solid ${rest ? REST_RED : 'var(--color-accent)'}` }}>
      <div className="flex items-center gap-2">
        <span className="text-[13px] font-semibold text-text-2 tabular-nums">{index + 1}</span>
        <div className="min-w-0 flex-1">
          <Segmented<StepKind>
            label={`Type de l’étape ${index + 1}`}
            value={step.kind}
            options={(['timer', 'reps', 'rest'] as const).map((kind) => ({ value: kind, label: kind === 'rest' ? 'Récup' : KIND_LABELS[kind] }))}
            onChange={(kind) => onChange({ ...step, kind, title: kind === 'rest' && !step.title ? 'Récupération' : step.title })}
          />
        </div>
      </div>
      <input
        aria-label={`Titre de l’étape ${index + 1}`}
        value={step.title}
        maxLength={LIMITS.stepTitle}
        placeholder={rest ? 'Récupération' : 'ex. Pompes, gainage, squats…'}
        onChange={(e) => onChange({ ...step, title: e.target.value })}
        className="mt-2.5 h-11 w-full rounded-xl border border-line bg-black/30 px-3 text-[16px] outline-none placeholder:text-text-2 focus:border-white/25"
      />
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
        {step.kind === 'reps' ? (
          <RepsField label={`Répétitions de l’étape ${index + 1}`} value={step.reps} onChange={(reps) => onChange({ ...step, reps })} />
        ) : (
          <DurationField label={`Durée de l’étape ${index + 1}`} value={step.seconds} onChange={(seconds) => onChange({ ...step, seconds })} />
        )}
        <span className="flex items-center gap-1.5">
          <Action label="Monter l’étape" disabled={index === 0} onClick={() => onMove(-1)}>
            <ArrowUpIcon size={16} />
          </Action>
          <Action label="Descendre l’étape" disabled={index === count - 1} onClick={() => onMove(1)}>
            <span className="rotate-180">
              <ArrowUpIcon size={16} />
            </span>
          </Action>
          <Action label="Dupliquer l’étape" onClick={onDuplicate}>
            <span className="text-[13px] font-bold">×2</span>
          </Action>
          <Action label="Supprimer l’étape" onClick={onRemove}>
            <TrashIcon size={16} />
          </Action>
        </span>
      </div>
    </li>
  )
}
