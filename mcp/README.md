# Kalories – MCP privé par clé

Serveur HTTPS stateless JSON-RPC / Streamable HTTP. La passerelle est accessible à distance, mais chaque requête MCP exige une clé personnelle. Aucun compte de service Firebase, mot de passe utilisateur, ni donnée réelle dans le code ou les journaux.

## Configuration de Muse

1. Dans Kalories, Paramètres → Assistant IA · MCP, crée une clé au nom de Muse.
2. Copie immédiatement la clé, qui n'est affichée qu'une fois. Ne l'envoie pas dans un chat public ni dans le dépôt.
3. Demande à Muse de créer un connecteur personnalisé **Kalories** en utilisant Streamable HTTP et l'adresse `https://kalories-mcp.widelorikeet5.chatgpt.site/api/mcp`. Authentification par clé API dans l'en-tête HTTP `Authorization: Bearer <clé>`. Saisis la clé quand Muse ouvre son formulaire sécurisé.
4. Essaye d'abord `get_day` sans modifier de données. Tu peux ensuite demander d'ajouter un repas consommé ou de reporter les mesures Apple Santé que tu fournis. Le connecteur ne récupère pas directement les données Apple Santé.

Les outils:
- `get_day`: repas, calories et macronutriments, dépenses éventuellement renseignées, différence apports − dépenses.
- `add_meal`: ajoute un repas avec aliments, poids, valeurs par 100 g, confiance et identifiant d'opération stable. Les réessais avec le même identifiant et contenu ne créent pas un doublon.
- `update_meal`: corrige une entrée créée par la même clé, via son `meal_id` retourné par `get_day` (`modifiable: true`). Champs omis conservés ; `items` remplace la liste entière et recalcule les totaux.
- `delete_meal`: supprime uniquement une entrée créée par la même clé via son identifiant exact.
- `set_daily_energy`: enregistre les kcal totales, actives, au repos et/ou le nombre de pas, avec source. Ce sont des valeurs absolues; les mesures absentes sont conservées.

L'identité Firebase d'une clé est distincte du compte propriétaire. Les règles autorisent seulement le profil ayant créé la clé : lecture de ses repas, création de nouveaux repas, lecture/écriture des mesures journalières. Aucun accès aux repas du partenaire, aux données du foyer, réglages ou favoris, ni suppression ou modification des repas manuels ou créés par une autre clé. Les anciens repas créés par cette clé restent modifiables. La clé peut être immédiatement révoquée dans Kalories, y compris si un jeton Firebase n'a pas encore expiré. Les identités techniques révoquées restent sans droits dans Firebase Auth; elles peuvent être supprimées administrativement si nécessaire.

## Développement

`node --test mcp/server.test.mjs` (simulation des services Firebase, pas de données réelles).

Le Worker source `mcp/server.mjs` peut aussi être déployé via Cloudflare Workers à partir de `mcp/wrangler.jsonc`. La passerelle Sites utilise une copie identique du même module. Le site GitHub Pages et le déploiement des règles restent inchangés.
