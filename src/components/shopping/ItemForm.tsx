import { useRef, useState, type FormEvent } from 'react'
import { PlusIcon } from '../icons/PlusIcon'

interface Props {
  placeholder: string
  onAdd: (name: string, quantity: string) => void
}

const FIELD = 'min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-text-2'

export function ItemForm({ placeholder, onAdd }: Props) {
  const [name, setName] = useState('')
  const [quantity, setQuantity] = useState('')
  const nameRef = useRef<HTMLInputElement>(null)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!name.trim()) return nameRef.current?.focus()
    onAdd(name, quantity)
    setName('')
    setQuantity('')
    nameRef.current?.focus()
  }

  return (
    <form onSubmit={submit} className="shrink-0 overflow-hidden rounded-card border border-line bg-surface-2">
      <div className="flex h-12 items-center px-4">
        <input
          ref={nameRef}
          aria-label="Nouvel article"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={placeholder}
          enterKeyHint="next"
          autoCapitalize="sentences"
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || !name.trim()) return
            e.preventDefault()
            e.currentTarget.form?.querySelector<HTMLInputElement>('input[name="quantity"]')?.focus()
          }}
          className={FIELD}
        />
      </div>
      <div className="flex items-center gap-2 border-t border-line py-1.5 pr-1.5 pl-4">
        <span className="shrink-0 text-[14px] text-text-2">Quantité</span>
        <input
          name="quantity"
          aria-label="Quantité"
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
          placeholder="facultatif (2, 1 kg…)"
          enterKeyHint="send"
          className={FIELD}
        />
        <button
          type="submit"
          aria-label="Ajouter"
          disabled={!name.trim()}
          className="press grid size-10 shrink-0 place-items-center rounded-full bg-accent text-black disabled:opacity-35"
        >
          <PlusIcon size={20} strokeWidth={2} />
        </button>
      </div>
    </form>
  )
}
