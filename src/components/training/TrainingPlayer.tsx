import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { useElementSize } from '../../hooks/useElementSize'
import { useTrainingRun } from '../../hooks/useTrainingRun'
import { useWakeLock } from '../../hooks/useWakeLock'
import { formatClock, formatLength, KIND_LABELS, sequence, stepLabel, type Program } from '../../lib/training/model'
import { setVoiceEnabled, speak, voiceEnabled } from '../../lib/training/sound'
import { ConfirmDialog } from '../ConfirmDialog'
import { BigButton } from '../game/ui'
import { ChevronIcon } from '../icons/ChevronIcon'
import { CloseIcon } from '../icons/CloseIcon'
import { DotRing } from './DotRing'
import { REST_RED } from './StepCard'

const ORANGE = '#FF7A1A'
const ROUND = 'press grid size-14 place-items-center rounded-full bg-white/10 text-text disabled:opacity-30'

function PauseIcon({ paused }: { paused: boolean }) {
  return (
    <svg width="30" height="30" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      {paused ? <path d="M8 5.5v13l10.5-6.5z" /> : <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" />}
    </svg>
  )
}

function SpeakerIcon({ muted }: { muted: boolean }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M11 5 6 9H2v6h4l5 4z" />
      {muted ? <path d="m22 9-6 6M16 9l6 6" /> : <path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14" />}
    </svg>
  )
}

function Player({ program, onClose }: { program: Program; onClose: () => void }) {
  const steps = useMemo(() => sequence(program), [program])
  const run = useTrainingRun(steps)
  const [stage, size] = useElementSize<HTMLDivElement>()
  const [stopping, setStopping] = useState(false)
  const [voice, setVoice] = useState(voiceEnabled)
  useWakeLock(true)

  const step = run.step
  const ready = run.index < 0
  const rest = step?.kind === 'rest'
  const color = ready ? '#F5F5F7' : rest ? REST_RED : ORANGE
  const length = ready ? 3 : step && step.kind !== 'reps' ? step.seconds : 0
  const filled = run.remaining === null ? 1 : length ? 1 - run.remaining / 1000 / length : 1
  const upcoming = steps[run.index + 1]
  const nextMove = steps.slice(run.index + 1).find((item) => item.kind !== 'rest')
  const ring = Math.max(160, Math.min(size.width, size.height) - 8)
  const later = steps.slice(Math.max(0, run.index + 1)).reduce((sum, item) => sum + (item.kind === 'reps' ? 0 : item.seconds), 0)
  const left = (ready || (step && step.kind !== 'reps') ? (run.remaining ?? 0) / 1000 : 0) + later
  const spoken = run.done ? 'Bravo, séance terminée' : ready || !step ? '' : rest ? (nextMove ? `À venir : ${stepLabel(nextMove)}` : 'Récupération') : stepLabel(step)

  useEffect(() => {
    if (!voice || !spoken) return
    const timer = window.setTimeout(() => speak(spoken), 450)
    return () => window.clearTimeout(timer)
  }, [run.index, run.done, spoken, voice])

  const toggleVoice = () => {
    setVoiceEnabled(!voice)
    setVoice(!voice)
  }

  return (
    <div className="flex h-full flex-col px-5 pt-[calc(var(--safe-top)+10px)] pb-[calc(var(--safe-bottom)+16px)]">
      <div className="flex items-center gap-3">
        <button type="button" aria-label="Arrêter la séance" onClick={() => setStopping(true)} className="press grid size-11 place-items-center rounded-full bg-white/10">
          <CloseIcon size={20} />
        </button>
        <button
          type="button"
          aria-label={voice ? 'Couper la voix' : 'Activer la voix'}
          aria-pressed={voice}
          onClick={toggleVoice}
          className={`press grid size-11 place-items-center rounded-full ${voice ? 'bg-white/10 text-text' : 'bg-white/5 text-text-2'}`}
        >
          <SpeakerIcon muted={!voice} />
        </button>
        <p className="min-w-0 flex-1 truncate text-right text-[14px] text-text-2 tabular-nums">
          {ready ? program.title : `${program.rounds > 1 ? `Tour ${step?.round ?? 1}/${program.rounds} · ` : ''}Étape ${run.index + 1}/${steps.length}`}
        </p>
      </div>
      <div className="mt-3 text-center">
        <p className="text-[20px] font-semibold tabular-nums text-text">
          <span className="text-[14px] font-normal text-text-2">Temps restant </span>
          {left >= 60 ? formatClock(left) : `${Math.ceil(left)} s`}
        </p>
        <p className="mt-2 text-[13px] font-semibold tracking-[0.12em] uppercase" style={{ color }}>
          {ready ? 'Prépare-toi' : step ? KIND_LABELS[step.kind] : ''}
        </p>
        <h2 className="mt-1 line-clamp-2 text-[clamp(24px,8vw,34px)] leading-tight font-semibold">{ready ? 'Prêt ?' : step ? stepLabel(step) : ''}</h2>
      </div>
      <div ref={stage} className="my-3 grid min-h-0 flex-1 place-items-center">
        {size.width > 0 && (
          <DotRing key={run.index} size={ring} filled={filled} color={color}>
            {step?.kind === 'reps' && !ready ? (
              <div className="flex flex-col items-center">
                <span className="text-[clamp(56px,22vw,96px)] leading-none font-semibold tabular-nums" style={{ color }}>
                  ×{step.reps}
                </span>
                <span className="mt-1 text-[15px] text-text-2">répétitions</span>
              </div>
            ) : (
              <span className="text-[clamp(64px,26vw,120px)] leading-none font-semibold tabular-nums" style={{ color }}>
                {formatClock((run.remaining ?? 0) / 1000)}
              </span>
            )}
          </DotRing>
        )}
      </div>
      {rest && !ready && nextMove ? (
        <div className="rounded-card border border-line bg-white/5 px-4 py-3 text-center">
          <p className="text-[12px] font-semibold tracking-[0.12em] text-text-2 uppercase">Prochain mouvement</p>
          <p className="mt-0.5 truncate text-[24px] leading-tight font-semibold">{stepLabel(nextMove)}</p>
          <p className="text-[15px] text-text-2 tabular-nums">{nextMove.kind === 'reps' ? `×${nextMove.reps} répétitions` : formatLength(nextMove.seconds)}</p>
        </div>
      ) : (
        <p className="h-6 truncate text-center text-[15px] text-text-2">
          {upcoming ? `Ensuite : ${stepLabel(upcoming)} · ${upcoming.kind === 'reps' ? `×${upcoming.reps}` : formatLength(upcoming.seconds)}` : 'Dernière étape'}
        </p>
      )}
      {step?.kind === 'reps' && !ready ? (
        <div className="mt-3">
          <BigButton onClick={run.next}>C’est fait, suivant</BigButton>
        </div>
      ) : null}
      <div className="mt-4 flex items-center justify-center gap-6">
        <button type="button" aria-label="Étape précédente" disabled={run.index <= 0} onClick={run.previous} className={ROUND}>
          <ChevronIcon size={26} direction="left" />
        </button>
        <button
          type="button"
          aria-label={run.paused ? 'Reprendre' : 'Pause'}
          onClick={run.paused ? run.resume : run.pause}
          className="press grid size-20 place-items-center rounded-full text-black"
          style={{ background: color, boxShadow: `0 0 30px ${color}66` }}
        >
          <PauseIcon paused={run.paused} />
        </button>
        <button type="button" aria-label="Étape suivante" onClick={run.next} className={ROUND}>
          <ChevronIcon size={26} direction="right" />
        </button>
      </div>
      {run.done && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-black px-8 text-center">
          <span className="text-[64px] leading-none">🏆</span>
          <h2 className="text-[32px] font-semibold">Bravo !</h2>
          <p className="text-[16px] text-text-2">
            {program.title} terminé en <span className="font-semibold text-text">{formatLength(run.elapsed / 1000)}</span>
          </p>
          <div className="mt-6 flex w-full flex-col gap-2.5">
            <BigButton onClick={run.restart}>Recommencer</BigButton>
            <BigButton tone="soft" onClick={onClose}>
              Fermer
            </BigButton>
          </div>
        </div>
      )}
      <ConfirmDialog
        open={stopping}
        title="Arrêter la séance ?"
        message="Tu pourras la relancer depuis la liste."
        confirmLabel="Arrêter"
        cancelLabel="Continuer"
        onConfirm={onClose}
        onCancel={() => setStopping(false)}
      />
    </div>
  )
}

export function TrainingPlayer({ program, onClose }: { program: Program | null; onClose: () => void }) {
  if (!program) return null
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={`Séance ${program.title}`} className="fixed inset-0 z-50 bg-black select-none">
      <Player program={program} onClose={onClose} />
    </div>,
    document.body,
  )
}
