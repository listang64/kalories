import { formatLength, totalSeconds, type Program } from '../../lib/training/model'
import { PlusIcon } from '../icons/PlusIcon'

interface Props {
  programs: Program[]
  loaded: boolean
  onCreate: () => void
  onEdit: (program: Program) => void
  onPlay: (program: Program) => void
}

function summary(program: Program): string {
  const exercises = program.steps.filter((step) => step.kind !== 'rest').length
  const parts = [`${exercises} exercice${exercises > 1 ? 's' : ''}`]
  if (program.rounds > 1) parts.push(`${program.rounds} tours`)
  const total = totalSeconds(program)
  if (total) parts.push(`${program.steps.some((step) => step.kind === 'reps') ? '≥ ' : ''}${formatLength(total)}`)
  return parts.join(' · ')
}

export function ProgramList({ programs, loaded, onCreate, onEdit, onPlay }: Props) {
  return (
    <div className="flex flex-col gap-3 pb-2">
      <button
        type="button"
        onClick={onCreate}
        className="press flex h-14 items-center justify-center gap-2 rounded-full bg-accent text-[17px] font-semibold text-black shadow-accent"
      >
        <PlusIcon size={20} strokeWidth={2} />
        Nouveau programme
      </button>
      {loaded && programs.length === 0 && (
        <p className="px-4 py-10 text-center text-[15px] leading-snug text-text-2">
          Aucun programme pour l’instant. Crée le premier : chrono, répétitions et récupérations.
        </p>
      )}
      <ul className="flex flex-col gap-2.5">
        {programs.map((program) => (
          <li key={program.id} className="flex items-center gap-2 rounded-card border border-line bg-surface-2">
            <button type="button" onClick={() => onEdit(program)} className="press min-w-0 flex-1 py-3.5 pl-4 text-left">
              <span className="block truncate text-[17px] font-semibold">{program.title}</span>
              <span className="block truncate text-[13px] text-text-2">{summary(program)}</span>
            </button>
            <button
              type="button"
              aria-label={`Lancer ${program.title}`}
              onClick={() => onPlay(program)}
              className="press mr-3 grid size-12 shrink-0 place-items-center rounded-full bg-accent text-black"
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M8 5.5v13l10.5-6.5z" />
              </svg>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
