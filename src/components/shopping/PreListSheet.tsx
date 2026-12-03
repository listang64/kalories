import { useState } from 'react'
import { createPortal } from 'react-dom'
import { usePreList } from '../../hooks/usePreList'
import type { Profile } from '../../lib/profiles'
import { sharedErrorMessage } from '../../lib/shared'
import { addShoppingItems, type ShoppingItem } from '../../lib/shopping'
import { useAppStore } from '../../store/appStore'
import { BottomSheet } from '../BottomSheet'
import { Segmented } from '../Segmented'
import { PreListEdit } from './PreListEdit'
import { PreListUse } from './PreListUse'

type Mode = 'use' | 'edit'

export function PreListButton({ me, current }: { me: Profile; current: ShoppingItem[] }) {
  const [open, setOpen] = useState(false)
  const [session, setSession] = useState(0)
  const [mode, setMode] = useState<Mode>('use')
  const { items } = usePreList()
  const showToast = useAppStore((s) => s.showToast)

  const show = () => {
    setSession(session + 1)
    setMode('use')
    setOpen(true)
  }

  const add = (entries: { name: string; quantity: string }[]) => {
    addShoppingItems(entries, me.uid).catch((error: unknown) => showToast(sharedErrorMessage(error)))
    showToast(`${entries.length} article${entries.length > 1 ? 's' : ''} ajouté${entries.length > 1 ? 's' : ''} à la liste`)
    setOpen(false)
  }

  return (
    <>
      <button type="button" onClick={show} className="press h-10 rounded-full border border-accent px-4 text-[17px] font-semibold text-accent">
        Pré-liste
      </button>
      {createPortal(
        <BottomSheet open={open} title="Pré-liste" onClose={() => setOpen(false)}>
          <div className="flex h-full flex-col">
            <div className="mb-4 shrink-0">
              <Segmented<Mode>
                label="Pré-liste"
                value={mode}
                options={[
                  { value: 'use', label: 'Cette semaine' },
                  { value: 'edit', label: 'Modifier' },
                ]}
                onChange={setMode}
              />
            </div>
            <div className="min-h-0 flex-1">
              {mode === 'use' ? (
                <PreListUse key={session} items={items} current={current} onAdd={add} onEdit={() => setMode('edit')} />
              ) : (
                <PreListEdit items={items} current={current} />
              )}
            </div>
          </div>
        </BottomSheet>,
        document.body,
      )}
    </>
  )
}
