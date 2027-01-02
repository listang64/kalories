import { useEffect, useState } from 'react'
import { createMcpKey, revokeMcpKey, watchMcpGrants, type McpGrant } from '../../lib/mcpKeys'
import { useAppStore } from '../../store/appStore'
import { SettingsGroup, SettingsRow } from './SettingsGroup'

const MCP_URL = "https://kalories-mcp.listang8864.workers.dev/api/mcp"
const MUSE_PROMPT = "Configure (ou actualise) le connecteur personnalisé Kalories de type MCP Streamable HTTP. Si ta clé Kalories active est déjà dans ton coffre-fort, conserve-la pour pouvoir corriger les repas que tu as déjà créés.\nURL : https://kalories-mcp.listang8864.workers.dev/api/mcp\nAuthentification : clé API dans l’en-tête HTTP Authorization: Bearer <clé>. Demande-moi la clé dans ton formulaire sécurisé. Ne l’affiche pas et ne la colle jamais dans un message. Essaie d’abord get_day sans modifier mes données.\n\nTon rôle : tenir automatiquement mon journal alimentaire dans Kalories, sur le profil lié à la clé, dès que je te dis ce que j’ai réellement mangé. Ne saisis pas les repas prévus ou hypothétiques.\n\n• get_day : consulte les repas, calories, protéines, glucides, lipides, dépenses et bilan d’une date. Par défaut aujourd’hui (Europe/Paris) ; pour hier ou une autre date, envoie date au format AAAA-MM-JJ.\n• add_meal : indique date, type (breakfast = petit-déjeuner, lunch = déjeuner, dinner = dîner, snack = en-cas), note facultative et request_id unique stable (réutilise le même identifiant et contenu si tu dois retenter). Dans items, une entrée par aliment avec name (nom, préciser cru/cuit si utile), grams (poids consommé en grammes), kcal100 (kcal pour 100 g), carbs100 (glucides en g/100 g), fat100 (lipides en g/100 g), protein100 (protéines en g/100 g), fiber100 (fibres alimentaires en g/100 g, 0 si aucune), confidence (haute, moyenne ou basse). Utilise en priorité les valeurs d’étiquette ou une estimation nutritionnelle raisonnable. Ne confonds pas les valeurs pour 100 g et celles de la portion. Si le poids ou les valeurs sont estimés, indique-le dans confidence et éventuellement note ; demande une précision si la portion est impossible à estimer. Maximum 12 aliments par appel. Vérifie que le repas n’est pas déjà saisi avant de l’ajouter. Ne crée jamais de doublon.\n• update_meal : corrige un repas créé par ta clé (modifiable=true dans get_day). Envoie meal_id avec l’identifiant exact, puis uniquement date, type, note ou items à corriger. Si tu modifies les aliments, items doit contenir la liste complète actualisée ; les totaux sont recalculés.\n• delete_meal : supprime un repas créé par ta clé uniquement si je demande clairement une suppression ou correction. Envoie son meal_id exact ; ne supprime jamais de repas manuel ni d’une autre clé. Relis get_day après la correction.\n• set_daily_energy : renseigne date et source (par exemple Apple Santé, montre, estimation déclarée), et uniquement les valeurs connues parmi totalKcal (dépense totale en kcal), activeKcal (calories actives), restingKcal (calories au repos) et steps (nombre entier de pas). Ce sont des valeurs absolues de la journée, pas des incréments. Ne rajoute pas les calories actives ou au repos à une dépense totale qui les inclut déjà. N’invente pas les données manquantes et conserve les autres valeurs existantes.\n• get_shopping_list : lis la liste de courses du foyer avec include_checked:true avant CHAQUE ajout. Détecte aussi les variantes, pluriels, synonymes, marques et unités ; si le produit est déjà présent, même coché, ne crée rien et ne change pas sa quantité. Si c’est ambigu, demande une précision.\n• add_shopping_items : ajoute uniquement les produits absents (name, quantity, unit, category, note) avec un request_id unique stable. Ne répète aucun produit dans la demande ; le serveur ignore les produits déjà présents (deja_present) sans additionner les quantités. Ne contourne pas cette protection en changeant le nom ou l’unité.\n• update_shopping_item / delete_shopping_item : corrige explicitement la quantité totale, coche ou décoche (checked) ou supprime un article par son id exact, uniquement à ma demande. Si je veux racheter un produit coché, décoche sa ligne plutôt que la dupliquer. clear_checked_items retire les articles cochés uniquement sur demande explicite. Après toute modification Courses, relis get_shopping_list et confirme les produits ajoutés, ignorés, modifiés ou supprimés.\n\nAprès chaque enregistrement, vérifie le retour de l’outil et, si nécessaire, relis get_day. Dis-moi brièvement ce qui a été ajouté, corrigé ou supprimé, les calories et le bilan de la journée si disponibles. Si une requête échoue, indique-le honnêtement ; ne prétends pas que les données ont été saisies."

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
    <SettingsGroup title="Assistant IA · MCP" footer="L’assistant peut lire et ajouter tes repas et enregistrer ta dépense énergétique. Il peut modifier et supprimer uniquement les repas créés avec sa propre clé. Il peut aussi lire et compléter la liste de courses de ton foyer (celle que vous voyez dans l’app). Tes repas manuels, le profil de l’autre, les autres données du foyer et tes réglages restent protégés. Révoque chaque clé depuis cette rubrique.">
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
        <button type="button" className="text-sm text-accent" onClick={() => void copy(MCP_URL, 'Adresse MCP copiée')}>Copier l’URL</button>
      </SettingsRow>
      <SettingsRow>
        <span className="min-w-0 flex-1 text-sm text-text-2">Instructions de connexion et de saisie</span>
        <button type="button" className="text-sm text-accent" onClick={() => void copy(MUSE_PROMPT, 'Prompt Muse copié')}>Copier le prompt Muse</button>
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
