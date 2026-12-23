import { useEffect, useState } from 'react'
import { createMcpKey, revokeMcpKey, watchMcpGrants, type McpGrant } from '../../lib/mcpKeys'
import { useAppStore } from '../../store/appStore'
import { SettingsGroup, SettingsRow } from './SettingsGroup'

export function McpSettings({ uid }: { uid: string }) {
  const [grants, setGrants] = useState<McpGrant[]>([])
  const [loaded, setLoaded] = useState(false)
  const [label, setLabel] = useState('Muse')
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [confirm, setConfirm] = useState<string | null>(null)
  const toast = useAppStore(s => s.showToast)
  useEffect(() => watchMcpGrants(uid, g => { setGrants(g); setLoaded(true) }, () => setError('Impossible de charger les accès MCP.')), [uid])
  const create = async () => {
    setBusy(true); setError('')
    try { setKey(await createMcpKey(uid, label)); toast('Clé créée') }
    catch { setError('Création impossible. Vérifie ta connexion et réessaie.') }
    finally { setBusy(false) }
  }
  const revoke = async (id: string) => {
    setBusy(true); setError('')
    try { await revokeMcpKey(uid, id); setKey(''); setConfirm(null); toast('Accès révoqué') }
    catch { setError('Révocation impossible. Réessaie.') }
    finally { setBusy(false) }
  }
  const copy = async (value: string, message: string) => {
    try { await navigator.clipboard.writeText(value); toast(message) }
    catch { toast('Copie indisponible sur cet appareil') }
  }
  return (
    <SettingsGroup title="Assistant IA · MCP" footer="L’assistant peut lire et ajouter tes repas et enregistrer ta dépense énergétique. Il ne peut pas accéder au profil de l’autre, supprimer tes repas ni modifier tes réglages. Révoque chaque clé depuis cette rubrique.">
      {grants.map(grant => (
        <SettingsRow key={grant.id}>
          <span className="min-w-0 flex-1 truncate text-base">{grant.label}</span>
          {confirm === grant.id ? <>
            <button type="button" className="text-sm text-text-2" onClick={() => setConfirm(null)} disabled={busy}>Annuler</button>
            <button type="button" className="text-sm text-red-400" onClick={() => void revoke(grant.id)} disabled={busy}>Confirmer</button>
          </> : <button type="button" className="text-sm text-red-400" onClick={() => setConfirm(grant.id)} disabled={busy}>Révoquer</button>}
        </SettingsRow>
      ))}
      <SettingsRow>
        <input aria-label="Nom de l’assistant" value={label} onChange={e => setLabel(e.target.value)} maxLength={60}
          className="min-w-0 flex-1 bg-transparent text-base outline-none" placeholder="Nom de l’assistant" disabled={busy} />
        <button type="button" disabled={!loaded || busy || !label.trim() || !!key} className="text-sm text-accent disabled:opacity-40" onClick={() => void create()}>
          {busy ? 'En cours…' : 'Créer une clé'}
        </button>
      </SettingsRow>
      <SettingsRow>
        <span className="min-w-0 flex-1 text-sm text-text-2">Adresse du serveur MCP</span>
        <button type="button" className="text-sm text-accent" onClick={() => void copy('https://kalories-mcp.widelorikeet5.chatgpt.site/api/mcp', 'Adresse MCP copiée')}>Copier l’URL</button>
      </SettingsRow>
      {key && <div className="space-y-2 px-4 py-3">
        <p className="text-sm text-text-2">Copie cette clé maintenant et saisis-la uniquement dans le formulaire sécurisé de ton assistant. Elle n’est pas récupérable ensuite.</p>
        <textarea readOnly aria-label="Clé MCP à copier" value={key} rows={3} className="w-full resize-none break-all rounded-lg bg-black/30 p-2 font-mono text-sm" />
        <div className="flex items-center justify-between">
          <button type="button" className="text-accent" onClick={() => void copy(key, 'Clé copiée')}>Copier la clé</button>
          <button type="button" className="text-text-2" onClick={() => setKey('')}>Fermer</button>
        </div>
      </div>}
      {error && <p role="alert" className="px-4 pb-3 text-sm text-red-400">{error}</p>}
    </SettingsGroup>
  )
}
