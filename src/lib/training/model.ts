import type { DocumentData } from 'firebase/firestore'

export type StepKind = 'timer' | 'reps' | 'rest'

export interface Step {
  id: string
  kind: StepKind
  title: string
  seconds: number
  reps: number
}

export interface ProgramInput {
  title: string
  steps: Step[]
  rounds: number
  roundRest: number
}

export interface Program extends ProgramInput {
  id: string
  createdBy: string
}

export interface PlayStep extends Step {
  round: number
}

export const LIMITS = { title: 60, stepTitle: 50, steps: 60, seconds: 5999, reps: 999, rounds: 20, roundRest: 900 }

export const KIND_LABELS: Record<StepKind, string> = { timer: 'Chrono', reps: 'Répétitions', rest: 'Récupération' }

export const newStepId = () => `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

export function newStep(kind: StepKind): Step {
  return { id: newStepId(), kind, title: kind === 'rest' ? 'Récupération' : '', seconds: kind === 'rest' ? 30 : 45, reps: 10 }
}

export const emptyProgram = (): ProgramInput => ({ title: '', steps: [newStep('timer'), newStep('rest')], rounds: 1, roundRest: 0 })

const text = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) : '')

function whole(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback
}

function parseStep(value: unknown): Step | null {
  if (!value || typeof value !== 'object') return null
  const raw = value as Record<string, unknown>
  const kind: StepKind = raw.kind === 'reps' || raw.kind === 'rest' ? raw.kind : 'timer'
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id.slice(0, 24) : newStepId(),
    kind,
    title: text(raw.title, LIMITS.stepTitle),
    seconds: whole(raw.seconds, 1, LIMITS.seconds, 30),
    reps: whole(raw.reps, 1, LIMITS.reps, 10),
  }
}

export function parseProgram(data: DocumentData | undefined): ProgramInput | null {
  if (!data) return null
  const steps = Array.isArray(data.steps) ? data.steps.map(parseStep).filter((step): step is Step => step !== null) : []
  return {
    title: text(data.title, LIMITS.title) || 'Programme',
    steps: steps.slice(0, LIMITS.steps),
    rounds: whole(data.rounds, 1, LIMITS.rounds, 1),
    roundRest: whole(data.roundRest, 0, LIMITS.roundRest, 0),
  }
}

export function programRecord(input: ProgramInput): ProgramInput {
  return {
    title: input.title.trim().slice(0, LIMITS.title) || 'Programme',
    steps: input.steps.slice(0, LIMITS.steps).map((step) => ({ ...step, title: step.title.trim().slice(0, LIMITS.stepTitle) })),
    rounds: whole(input.rounds, 1, LIMITS.rounds, 1),
    roundRest: whole(input.roundRest, 0, LIMITS.roundRest, 0),
  }
}

export function sequence(program: ProgramInput): PlayStep[] {
  const out: PlayStep[] = []
  for (let round = 1; round <= program.rounds; round += 1) {
    program.steps.forEach((step) => out.push({ ...step, round }))
    if (round < program.rounds && program.roundRest > 0)
      out.push({ id: `tour-${round}`, kind: 'rest', title: 'Récupération entre les tours', seconds: program.roundRest, reps: 1, round })
  }
  return out
}

export const stepLabel = (step: Step) => step.title || (step.kind === 'rest' ? 'Récupération' : 'Exercice')

export function totalSeconds(program: ProgramInput): number {
  return sequence(program).reduce((sum, step) => sum + (step.kind === 'reps' ? 0 : step.seconds), 0)
}

export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds))
  const m = Math.floor(s / 60)
  return m ? `${m}:${String(s % 60).padStart(2, '0')}` : String(s)
}

export function formatLength(seconds: number): string {
  const s = Math.round(seconds)
  const m = Math.floor(s / 60)
  const rest = s % 60
  if (!m) return `${rest} s`
  return rest ? `${m} min ${String(rest).padStart(2, '0')}` : `${m} min`
}
