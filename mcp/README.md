# Kalories – MCP privé par clé

Serveur HTTPS stateless JSON-RPC / Streamable HTTP. La passerelle est accessible à distance, mais chaque requête MCP exige une clé personnelle. Aucun compte de service Firebase, mot de passe utilisateur, ni donnée réelle dans le code ou les journaux.

## Configuration de Muse

1. Si Muse possède déjà une clé active, conserve-la et remplace seulement l’URL du connecteur. Cela préserve les droits de modification des repas créés avec cette clé. Sinon, dans Kalories, Paramètres → Assistant IA · MCP, crée une clé au nom de Muse.
2. Copie immédiatement la clé, qui n'est affichée qu'une fois. Ne l'envoie pas dans un chat public ni dans le dépôt.
3. Demande à Muse de créer un connecteur personnalisé **Kalories** en utilisant Streamable HTTP et l'adresse `https://kalories-mcp.listang8864.workers.dev/api/mcp`. Authentification par clé API dans l'en-tête HTTP `Authorization: Bearer <clé>`. Saisis la clé quand Muse ouvre son formulaire sécurisé.
4. Essaye d'abord `get_day` sans modifier de données. Tu peux ensuite demander d'ajouter un repas consommé ou de reporter les mesures Apple Santé que tu fournis. Le connecteur ne récupère pas directement les données Apple Santé.

Les outils:
- `get_day`: repas, calories et macronutriments, dépenses éventuellement renseignées, différence apports − dépenses.
- `add_meal`: ajoute un repas avec aliments, poids, valeurs par 100 g, confiance et identifiant d'opération stable. Les réessais avec le même identifiant et contenu ne créent pas un doublon. Jusqu’à 12 ingrédients par appel : pour respecter la limite de calcul des règles Firestore sans affaiblir leur validation, les grandes listes sont enregistrées atomiquement en lots de 3 maximum, dans le même type de repas. Le champ `meal_ids` contient les identifiants exacts de toutes les entrées créées ; utiliser `get_day` avant une modification et corriger chaque entrée par son ID. Ne pas réessayer un enregistrement déjà confirmé avec une nouvelle référence. Chaque aliment peut porter `fiber100` (fibres en g pour 100 g) ; les totaux (`add_meal`, `get_day`) incluent `fiber`.
- `update_meal`: corrige une entrée créée par la même clé, via son `meal_id` retourné par `get_day` (`modifiable: true`). Champs omis conservés ; `items` remplace la liste entière et recalcule les totaux.
- `delete_meal`: supprime uniquement une entrée créée par la même clé via son identifiant exact.
- `get_shopping_list`: liste de courses du foyer du profil lié, la même que dans l'app (id, nom, quantité, unité, coché, rayon, note, source, date de création). `include_checked:false` masque les articles cochés.
- `add_shopping_items`: ajoute 1 à 50 produits avec un `request_id` stable. Un réessai identique ne crée rien de plus. Un produit déjà présent (casse, accents et pluriels usuels normalisés), coché ou non, quelle que soit sa quantité ou son unité, est ignoré sans modification (statut `deja_present`). Pour modifier une quantité, utiliser explicitement `update_shopping_item`. Les synonymes ou variantes de marque nécessitent une vérification sémantique par l’assistant.
- `update_shopping_item` / `delete_shopping_item`: corrige (nom, quantité, unité, rayon, note, coché) ou supprime un article par son id exact ; erreur claire s'il est introuvable.
- `clear_checked_items`: retire tous les articles cochés.
- `set_daily_energy`: enregistre les kcal totales, actives, au repos et/ou le nombre de pas, avec source. Ce sont des valeurs absolues; les mesures absentes sont conservées.

L'identité Firebase d'une clé est distincte du compte propriétaire. Les règles autorisent seulement le profil ayant créé la clé : lecture de ses repas, création de nouveaux repas, lecture/écriture des mesures journalières. La clé peut aussi lire le profil propriétaire (pour connaître son foyer) et lire/modifier le seul document `households/{foyer}/shared/courses` de ce foyer : la liste de courses commune, celle que l'app affiche. Aucun accès aux repas du partenaire, aux autres données du foyer (prêts, films, pré-liste, recettes), à un autre foyer, aux réglages ou favoris, ni suppression ou modification des repas manuels ou créés par une autre clé. Les anciens repas créés par cette clé restent modifiables. La clé peut être immédiatement révoquée dans Kalories, y compris si un jeton Firebase n'a pas encore expiré. Les identités techniques révoquées restent sans droits dans Firebase Auth; elles peuvent être supprimées administrativement si nécessaire.

## Développement

`node --test mcp/server.test.mjs mcp/shopping.test.mjs` (simulation des services Firebase, pas de données réelles).

Avec les vraies règles : `KALORIES_EMULATOR_TEST=1 npx firebase-tools@14 emulators:exec --config firebase.mcp-test.json --project demo-kalories "node --test mcp/firestore.test.mjs"`.

### Liste de courses : modèle commun app + MCP

Document `households/{foyer}/shared/courses`, champ `items` (map id → article) : `name`, `quantity` (texte, par ex. « 2 kg » ; l'outil MCP convertit nombre + unité), `addedBy`, `order`, `aisle` (`produce`, `fresh`, `grocery`, `nonfood`, `cleaning`, `other`), `checked`, et pour les ajouts MCP `source: "mcp"`, `note`, `createdAt`, `updatedAt`, `mcpOps` (opérations déjà appliquées, pour l'idempotence). Les articles créés par MCP ont l'id `mcp_<identité de la clé>_<request_id>_<n>`.

Le Worker source `mcp/server.mjs` peut aussi être déployé via Cloudflare Workers à partir de `mcp/wrangler.jsonc`. La passerelle Cloudflare utilise le dossier `mcp`, commande `npx wrangler deploy`, branche `main`. Les clés et les identités Firebase existantes restent valides ; aucune migration de données ou de règles n’est nécessaire. GitHub Pages continue d’héberger l’application.
