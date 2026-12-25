import { useEffect, useState } from 'react'
import { doc, onSnapshot } from 'firebase/firestore'
import { db } from '../../config/firebase'

interface Energy { totalKcal?: number; activeKcal?: number; restingKcal?: number; steps?: number; source?: string }
export function DailyEnergy({ uid, date, intake }: { uid: string; date: string; intake: number }) {
  const [data, setData] = useState<{key:string; energy:Energy | null}>({key:'',energy:null})
  const key = `${uid}:${date}`
  useEffect(() => onSnapshot(doc(db, 'users', uid, 'dailyEnergy', date), snap => {
    setData({ key, energy: snap.exists() ? snap.data() as Energy : null })
  }, () => setData({ key, energy: null })), [uid, date, key])
  const energy = data.key === key ? data.energy : null
  if (!energy) return null
  const lines = [
    ['Dépense totale', energy.totalKcal, 'kcal'],
    ['Calories actives', energy.activeKcal, 'kcal'],
    ['Calories au repos', energy.restingKcal, 'kcal'],
    ['Pas', energy.steps, ''],
    ['Bilan (apports − dépense)', typeof energy.totalKcal === 'number' ? intake - energy.totalKcal : undefined, 'kcal'],
  ] as const
  return <section className="mb-5 rounded-2xl bg-white/5 p-4 text-sm">
    <h3 className="mb-2 font-semibold">Dépense énergétique</h3>
    {lines.map(([label, value, unit]) => typeof value === 'number' && <div key={label} className="flex justify-between gap-3 py-1"><span className="text-text-2">{label}</span><span className="tabular-nums">{Math.round(value).toLocaleString('fr-FR')} {unit}</span></div>)}
    {energy.source && <p className="mt-2 text-xs text-text-2">Source : {energy.source}</p>}
  </section>
}
