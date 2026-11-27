import { collection, deleteDoc, doc, serverTimestamp, setDoc, updateDoc, type QueryDocumentSnapshot } from 'firebase/firestore'
import { db } from '../../config/firebase'
import { parseProgram, programRecord, type Program, type ProgramInput } from './model'

export const trainingsOf = (householdId: string) => collection(db, 'households', householdId, 'trainings')

export function programFromDoc(snapshot: QueryDocumentSnapshot): Program | null {
  const data = snapshot.data()
  const input = parseProgram(data)
  return input ? { ...input, id: snapshot.id, createdBy: typeof data.createdBy === 'string' ? data.createdBy : '' } : null
}

export const newProgramId = (householdId: string) => doc(trainingsOf(householdId)).id

export function createProgram(householdId: string, id: string, input: ProgramInput, uid: string): Promise<void> {
  return setDoc(doc(trainingsOf(householdId), id), {
    ...programRecord(input),
    createdBy: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })
}

export function updateProgram(householdId: string, id: string, input: ProgramInput): Promise<void> {
  return updateDoc(doc(trainingsOf(householdId), id), { ...programRecord(input), updatedAt: serverTimestamp() })
}

export function deleteProgram(householdId: string, id: string): Promise<void> {
  return deleteDoc(doc(trainingsOf(householdId), id))
}
