import { useEffect, useRef, useState } from 'react'
import type { PlayStep } from '../lib/training/model'
import { ding, tick } from '../lib/training/sound'

const READY = 3
const FRAME = 100

interface Run {
  index: number
  endAt: number | null
  left: number | null
  paused: boolean
  done: boolean
  active: number
  since: number
}

function enter(steps: PlayStep[], index: number, now: number, base: Run): Run {
  const step = steps[index]
  if (index >= 0 && !step) return { ...base, index, done: true, endAt: null, left: null, paused: false }
  const length = index < 0 ? READY : step && step.kind !== 'reps' ? step.seconds : null
  return { ...base, index, done: false, endAt: length === null ? null : now + length * 1000, left: null }
}

export function useTrainingRun(steps: PlayStep[]) {
  const [run, setRun] = useState<Run>(() => enter(steps, -1, performance.now(), { index: -1, endAt: null, left: null, paused: false, done: false, active: 0, since: performance.now() }))
  const [now, setNow] = useState(() => performance.now())
  const lastTick = useRef<string>('')

  const go = (index: number) => {
    const at = performance.now()
    ding()
    setRun((current) => {
      const next = enter(steps, index, at, current)
      if (next.done) return { ...next, active: current.paused ? current.active : current.active + at - current.since }
      return current.paused && next.endAt !== null ? { ...next, paused: true, left: next.endAt - at, endAt: null } : { ...next, paused: current.paused }
    })
  }

  useEffect(() => {
    const timer = window.setInterval(() => setNow(performance.now()), FRAME)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    if (run.paused || run.done || run.endAt === null) return
    const remaining = run.endAt - now
    const second = Math.ceil(remaining / 1000)
    const key = `${run.index}:${second}`
    if (remaining > 0 && second <= (run.index < 0 ? READY : 5) && second >= 1 && lastTick.current !== key) {
      lastTick.current = key
      tick()
    }
    if (remaining <= 0) go(run.index + 1)
  })

  const remaining = run.paused ? (run.left ?? 0) : run.endAt === null ? null : Math.max(0, run.endAt - now)
  const elapsed = run.active + (run.paused || run.done ? 0 : now - run.since)

  const pause = () =>
    setRun((current) => {
      const at = performance.now()
      if (current.paused || current.done) return current
      return { ...current, paused: true, left: current.endAt === null ? null : current.endAt - at, endAt: null, active: current.active + at - current.since }
    })

  const resume = () =>
    setRun((current) => {
      const at = performance.now()
      if (!current.paused) return current
      return { ...current, paused: false, endAt: current.left === null ? null : at + current.left, left: null, since: at }
    })

  const restart = () => {
    lastTick.current = ''
    const at = performance.now()
    setRun(enter(steps, -1, at, { index: -1, endAt: null, left: null, paused: false, done: false, active: 0, since: at }))
  }

  return {
    index: run.index,
    step: steps[run.index],
    remaining,
    paused: run.paused,
    done: run.done,
    elapsed,
    pause,
    resume,
    restart,
    next: () => go(run.index + 1),
    previous: () => go(Math.max(0, run.index - 1)),
  }
}
