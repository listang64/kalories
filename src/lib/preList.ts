import { deleteField, setDoc, updateDoc, type DocumentSnapshot } from 'firebase/firestore'
import { currentSharedDoc } from './household'
import { newId } from './shared'
import { sameItem, type ShoppingEntry } from './shopping'

export interface PreItem {
  id: string
  name: string
  quantity: string
  order: number
}

const MAX_NAME = 80
const MAX_QUANTITY = 40
const MAX_ITEMS = 150

export function preItemsFromDoc(snapshot: DocumentSnapshot): PreItem[] {
  const items: unknown = snapshot.get('items')
  if (typeof items !== 'object' || items === null) return []
  return Object.entries(items)
    .flatMap(([id, value]) => {
      if (typeof value !== 'object' || value === null) return []
      const data = value as Record<string, unknown>
      if (typeof data.name !== 'string' || !data.name) return []
      return [{
        id,
        name: data.name,
        quantity: typeof data.quantity === 'string' ? data.quantity : '',
        order: typeof data.order === 'number' ? data.order : 0,
      }]
    })
    .sort((a, b) => a.order - b.order)
}

export async function addPreItems(entries: ShoppingEntry[], existing: PreItem[]): Promise<number> {
  const fresh = entries
    .filter(({ name }, i) => !existing.some((item) => sameItem(item.name, name)) && entries.findIndex((other) => sameItem(other.name, name)) === i)
    .slice(0, Math.max(0, MAX_ITEMS - existing.length))
  if (fresh.length === 0) return 0
  const start = Date.now()
  const items = Object.fromEntries(
    fresh.map(({ name, quantity }, i) => [
      newId(i),
      { name: name.trim().slice(0, MAX_NAME), quantity: quantity.trim().slice(0, MAX_QUANTITY), order: start + i },
    ]),
  )
  await setDoc(currentSharedDoc('preliste'), { items }, { merge: true })
  return fresh.length
}

export async function updatePreItem(id: string, name: string, quantity: string): Promise<void> {
  await updateDoc(currentSharedDoc('preliste'), {
    [`items.${id}.name`]: name.trim().slice(0, MAX_NAME),
    [`items.${id}.quantity`]: quantity.trim().slice(0, MAX_QUANTITY),
  })
}

export async function deletePreItem(id: string): Promise<void> {
  await updateDoc(currentSharedDoc('preliste'), { [`items.${id}`]: deleteField() })
}
