import { useState } from 'react'
import type { PreItem } from '../../lib/preList'
import { sameItem, type ShoppingItem } from '../../lib/shopping'
import { CheckIcon } from '../icons/CheckIcon'

interface Props {
  items: PreItem[]
  current: ShoppingItem[]
  onAdd: (entries: { name: string; quantity: string }[]) => void
  onEdit: () => void
}

interface Choice {
  on: boolean
  quantity: string
}

export function PreListUse({ items, current, onAdd, onEdit }: Props) {
  const inList = (item: PreItem) => current.some((entry) => !entry.checked && sameItem(entry.name, item.name))
  const [choices, setChoices] = useState<Record<string, Choice>>({})
  const choice = (item: PreItem): Choice => choices[item.id] ?? { on: !inList(item), quantity: item.quantity }
  const set = (item: PreItem, patch: Partial<Choice>) => setChoices((all) => ({ ...all, [item.id]: { ...choice(item), ...patch } }))
  const picked = items.filter((item) => choice(item).on)
  const all = picked.length === items.length

  if (items.length === 0)
    return (
      <div className="flex flex-col items-center gap-3 pt-10 text-center">
        <p className="text-[17px] font-semibold">Ta pré-liste est vide</p>
        <p className="max-w-72 text-[15px] text-text-2">Ajoute les articles que tu achètes presque chaque semaine, une fois pour toutes.</p>
        <button type="button" onClick={onEdit} className="press mt-2 h-12 rounded-full bg-accent px-6 text-[16px] font-semibold text-black">
          Remplir ma pré-liste
        </button>
      </div>
    )

  return (
    <div className="flex h-full flex-col">
      <div className="flex shrink-0 items-center justify-between px-1">
        <p className="label">
          {picked.length} / {items.length} cette semaine
        </p>
        <button
          type="button"
          onClick={() => setChoices(Object.fromEntries(items.map((item) => [item.id, { ...choice(item), on: !all }])))}
          className="h-8 text-[14px] text-accent"
        >
          {all ? 'Tout décocher' : 'Tout cocher'}
        </button>
      </div>
      <ul className="-mx-5 mt-2 min-h-0 flex-1 overflow-y-auto px-5 pb-3">
        {items.map((item) => {
          const { on, quantity } = choice(item)
          return (
            <li key={item.id} className={`mb-2 flex items-center gap-3 rounded-card border px-3 py-2 ${on ? 'border-accent/40 bg-surface-2' : 'border-line bg-transparent opacity-60'}`}>
              <button
                type="button"
                role="checkbox"
                aria-checked={on}
                aria-label={item.name}
                onClick={() => set(item, { on: !on })}
                className="press flex min-h-11 min-w-0 flex-1 items-center gap-3 text-left"
              >
                <span className={`grid size-6 shrink-0 place-items-center rounded-md border-2 ${on ? 'border-accent bg-accent text-black' : 'border-white/25'}`}>
                  {on && <CheckIcon size={16} strokeWidth={3} />}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[16px]">{item.name}</span>
                  {inList(item) && <span className="block text-[12px] text-text-2">déjà dans la liste</span>}
                </span>
              </button>
              <input
                aria-label={`Quantité ${item.name}`}
                value={quantity}
                placeholder="Qté"
                disabled={!on}
                onChange={(e) => set(item, { quantity: e.target.value.slice(0, 40) })}
                className="h-10 w-24 shrink-0 rounded-xl border border-line bg-black/30 px-2.5 text-center text-[15px] outline-none placeholder:text-text-2 focus:border-white/25 disabled:opacity-40"
              />
            </li>
          )
        })}
      </ul>
      <button
        type="button"
        disabled={picked.length === 0}
        onClick={() => onAdd(picked.map((item) => ({ name: item.name, quantity: choice(item).quantity.trim() })))}
        className="press mt-2 h-14 shrink-0 rounded-full bg-accent text-[17px] font-semibold text-black shadow-accent disabled:opacity-35"
      >
        Ajouter {picked.length} article{picked.length > 1 ? 's' : ''} à ma liste
      </button>
    </div>
  )
}
