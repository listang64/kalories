import { useState } from 'react'
import { addPreItems, deletePreItem, updatePreItem, type PreItem } from '../../lib/preList'
import { sharedErrorMessage } from '../../lib/shared'
import { splitNames, type ShoppingItem } from '../../lib/shopping'
import { useAppStore } from '../../store/appStore'
import { TrashIcon } from '../icons/TrashIcon'
import { ItemForm } from './ItemForm'

const fail = (error: unknown) => useAppStore.getState().showToast(sharedErrorMessage(error))
const INPUT = 'h-10 min-w-0 rounded-xl border border-line bg-black/30 px-2.5 text-[15px] outline-none placeholder:text-text-2 focus:border-white/25'

function Row({ item }: { item: PreItem }) {
  const [name, setName] = useState(item.name)
  const [quantity, setQuantity] = useState(item.quantity)
  const commit = () => {
    if (!name.trim()) return setName(item.name)
    if (name.trim() !== item.name || quantity.trim() !== item.quantity) updatePreItem(item.id, name, quantity).catch(fail)
  }
  return (
    <li className="mb-2 flex items-center gap-2 rounded-card border border-line bg-surface-2 p-2">
      <input aria-label="Article" value={name} onChange={(e) => setName(e.target.value.slice(0, 80))} onBlur={commit} className={`${INPUT} flex-1`} />
      <input
        aria-label={`Quantité habituelle ${item.name}`}
        value={quantity}
        placeholder="Qté"
        onChange={(e) => setQuantity(e.target.value.slice(0, 40))}
        onBlur={commit}
        className={`${INPUT} w-20 text-center`}
      />
      <button
        type="button"
        aria-label={`Retirer ${item.name} de la pré-liste`}
        onClick={() => deletePreItem(item.id).catch(fail)}
        className="press grid size-10 shrink-0 place-items-center rounded-full bg-white/8 text-text-2"
      >
        <TrashIcon size={17} />
      </button>
    </li>
  )
}

export function PreListEdit({ items, current }: { items: PreItem[]; current: ShoppingItem[] }) {
  const showToast = useAppStore((s) => s.showToast)
  const add = (text: string, quantity: string) => {
    const names = splitNames(text)
    addPreItems(names.map((name) => ({ name, quantity: names.length === 1 ? quantity : '' })), items).catch(fail)
  }
  const importCurrent = async () => {
    const added = await addPreItems(current.map(({ name, quantity }) => ({ name, quantity })), items).catch((error: unknown) => {
      fail(error)
      return -1
    })
    if (added >= 0) showToast(added ? `${added} article${added > 1 ? 's' : ''} ajouté${added > 1 ? 's' : ''} à la pré-liste` : 'Tout est déjà dans la pré-liste')
  }

  return (
    <div className="flex h-full flex-col">
      <ItemForm placeholder="Article habituel (lait, pain…)" onAdd={add} />
      {current.length > 0 && (
        <button type="button" onClick={() => void importCurrent()} className="mt-3 min-h-10 shrink-0 self-start px-1 text-left text-[15px] text-accent">
          + Reprendre les articles de ma liste actuelle
        </button>
      )}
      <p className="label mt-3 shrink-0 px-1">
        {items.length} article{items.length > 1 ? 's' : ''} habituel{items.length > 1 ? 's' : ''}
      </p>
      <ul className="-mx-5 mt-2 min-h-0 flex-1 overflow-y-auto px-5 pb-3">
        {items.map((item) => (
          <Row key={`${item.id}-${item.name}-${item.quantity}`} item={item} />
        ))}
      </ul>
    </div>
  )
}
