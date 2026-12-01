import { useState } from 'react'
import { useTrainings } from '../../hooks/useTrainings'
import type { Profile } from '../../lib/profiles'
import { sharedErrorMessage } from '../../lib/shared'
import { emptyProgram, type Program, type ProgramInput } from '../../lib/training/model'
import { unlockSound, unlockVoice } from '../../lib/training/sound'
import { createProgram, deleteProgram, newProgramId, updateProgram } from '../../lib/training/store'
import { useAppStore } from '../../store/appStore'
import { BottomSheet } from '../BottomSheet'
import { ProgramEditor } from './ProgramEditor'
import { ProgramList } from './ProgramList'
import { TrainingPlayer } from './TrainingPlayer'

type View = { name: 'list' } | { name: 'edit'; program: Program | null }

const fail = (error: unknown) => useAppStore.getState().showToast(sharedErrorMessage(error))

export function TrainingSheet({ me, open, onClose }: { me: Profile; open: boolean; onClose: () => void }) {
  const householdId = me.householdId ?? ''
  const { programs, loaded } = useTrainings(householdId, open)
  const [view, setView] = useState<View>({ name: 'list' })
  const [playing, setPlaying] = useState<Program | null>(null)
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) setView({ name: 'list' })
  }

  const save = (input: ProgramInput) => {
    if (view.name !== 'edit') return
    const task = view.program
      ? updateProgram(householdId, view.program.id, input)
      : createProgram(householdId, newProgramId(householdId), input, me.uid)
    task.catch(fail)
    setView({ name: 'list' })
  }

  const remove = () => {
    if (view.name === 'edit' && view.program) deleteProgram(householdId, view.program.id).catch(fail)
    setView({ name: 'list' })
  }

  const play = (program: Program) => {
    unlockSound()
    unlockVoice()
    setPlaying(program)
  }

  const title = view.name === 'list' ? 'Training' : view.program ? 'Modifier le programme' : 'Nouveau programme'

  return (
    <>
      <BottomSheet open={open} title={title} onClose={onClose} onBack={view.name === 'list' ? undefined : () => setView({ name: 'list' })}>
        {!householdId ? (
          <p className="py-10 text-center text-[15px] text-text-2">Rejoins ou crée un foyer dans les paramètres pour enregistrer des programmes.</p>
        ) : view.name === 'edit' ? (
          <ProgramEditor
            key={view.program?.id ?? 'new'}
            initial={view.program ?? emptyProgram()}
            existing={view.program !== null}
            onSave={save}
            onDelete={remove}
          />
        ) : (
          <ProgramList
            programs={programs}
            loaded={loaded}
            onCreate={() => setView({ name: 'edit', program: null })}
            onEdit={(program) => setView({ name: 'edit', program })}
            onPlay={play}
          />
        )}
      </BottomSheet>
      <TrainingPlayer program={playing} onClose={() => setPlaying(null)} />
    </>
  )
}
