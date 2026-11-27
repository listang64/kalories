import { useEffect, useState } from 'react'
import { onSnapshot } from 'firebase/firestore'
import type { Program } from '../lib/training/model'
import { programFromDoc, trainingsOf } from '../lib/training/store'

const RETRY_DELAY = 5000

interface TrainingsState {
  key: string
  loaded: boolean
  programs: Program[]
}

export function useTrainings(householdId: string, enabled: boolean): Omit<TrainingsState, 'key'> {
  const key = enabled ? householdId : ''
  const [state, setState] = useState<TrainingsState>({ key, loaded: false, programs: [] })

  useEffect(() => {
    if (!key) return
    let unsubscribe = () => {}
    let timer = 0
    const subscribe = () => {
      unsubscribe = onSnapshot(
        trainingsOf(key),
        (snapshot) => {
          const programs = snapshot.docs
            .map(programFromDoc)
            .filter((program): program is Program => program !== null)
            .sort((a, b) => a.title.localeCompare(b.title, 'fr', { sensitivity: 'base' }))
          setState({ key, loaded: true, programs })
        },
        () => {
          setState((current) => ({ key, loaded: true, programs: current.key === key ? current.programs : [] }))
          timer = window.setTimeout(subscribe, RETRY_DELAY)
        },
      )
    }
    subscribe()
    return () => {
      window.clearTimeout(timer)
      unsubscribe()
    }
  }, [key])

  return state.key === key ? state : { loaded: false, programs: [] }
}
