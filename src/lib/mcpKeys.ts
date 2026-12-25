import { deleteApp, initializeApp } from 'firebase/app'
import { createUserWithEmailAndPassword, deleteUser, initializeAuth, inMemoryPersistence, signOut } from 'firebase/auth'
import { collection, deleteDoc, doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore'
import { app, auth, db } from '../config/firebase'

export interface McpGrant { id: string; label: string }
const randomHex = (length: number) => Array.from(crypto.getRandomValues(new Uint8Array(length)), b => b.toString(16).padStart(2, '0')).join('')

export function watchMcpGrants(uid: string, receive: (grants: McpGrant[]) => void, fail: () => void) {
  return onSnapshot(collection(db, 'users', uid, 'mcpKeys'), snapshot => {
    receive(snapshot.docs.map(d => ({ id: d.id, label: typeof d.data().label === 'string' ? d.data().label : 'Assistant' })))
  }, fail)
}

export async function createMcpKey(uid: string, label: string): Promise<string> {
  const cleanLabel = label.trim()
  if (auth.currentUser?.uid !== uid || !cleanLabel || cleanLabel.length > 60) throw new Error('Profil ou nom invalide')
  const login = randomHex(16)
  const password = randomHex(32)
  const email = `mcp-${login}@kalories.invalid`
  // A separate in-memory Auth instance must never replace the owner's session.
  const secondary = initializeApp(app.options, `mcp-${login}`)
  const isolated = initializeAuth(secondary, { persistence: inMemoryPersistence })
  let confirmed = false
  try {
    const { user } = await createUserWithEmailAndPassword(isolated, email, password)
    if (auth.currentUser?.uid !== uid) throw new Error('Profil changé')
    await setDoc(doc(db, 'users', uid, 'mcpKeys', user.uid), { label: cleanLabel, email, createdAt: serverTimestamp() })
    confirmed = true
    return `kal_mcp_${uid}.${login}.${password}`
  } finally {
    if (!confirmed && isolated.currentUser) await deleteUser(isolated.currentUser).catch(() => undefined)
    await signOut(isolated).catch(() => undefined)
    await deleteApp(secondary).catch(() => undefined)
  }
}

export function revokeMcpKey(uid: string, id: string) {
  if (auth.currentUser?.uid !== uid) return Promise.reject(new Error('Profil changé'))
  return deleteDoc(doc(db, 'users', uid, 'mcpKeys', id))
}
