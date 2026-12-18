# Politique de confidentialité — Lectora

Dernière mise à jour : 2026

## 1. Aucune collecte ni télémétrie
Lectora ne collecte, ne vend et ne transmet aucune donnée analytique, historique de navigation ou télémétrie à des serveurs tiers gérés par l’auteur de l’extension.

## 2. Stockage local uniquement
Vos profils IA, préférences (langue cible, thème, mode de traduction), clés API et l’historique local sont enregistrés exclusivement dans votre navigateur via `browser.storage.local`.

## 3. Traitement du contenu des pages
Le texte d’une page web ou d’une sélection n’est lu qu’à la demande explicite de l’utilisateur (clic sur le panneau latéral, menu contextuel ou raccourci clavier), via les permissions `activeTab` et `scripting`.
Il est envoyé directement à l’endpoint IA que vous avez configuré :
- **Ollama local** (`http://localhost:11434`) : 100 % hors-ligne sur votre machine ;
- **API compatible OpenAI** (OpenAI, Groq, Mistral, OpenRouter, etc.) : uniquement vers le fournisseur explicitement sélectionné et autorisé par l’utilisateur.

## 4. Permissions demandées
- `storage` : mémoriser vos profils, préférences et historique local ;
- `activeTab` & `scripting` : extraire la page active ou traduire son DOM uniquement lorsque vous déclenchez une action ;
- `contextMenus` : proposer les actions rapides au clic droit ;
- `sidePanel` (Chrome) : afficher l’interface latérale persistante.
