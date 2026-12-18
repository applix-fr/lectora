# Lectora

Extension Chrome et Firefox pour **traduire, résumer et interroger vos pages web** avec **Ollama local** ou toute **API compatible OpenAI** (OpenAI, Groq, Mistral, OpenRouter, LM Studio, vLLM, endpoint personnalisé…).

Le dépôt contient deux applications :

| Dossier | Rôle | Stack |
| --- | --- | --- |
| `extension/` | L'extension navigateur réelle (Chrome MV3 / Firefox MV2) | WXT, React 19, TypeScript, Tailwind CSS v4 |
| `.` (racine) | Un studio de démonstration : simulateur navigateur, aperçu du panneau latéral et des options, inspecteur du code WXT et export `.zip` du projet | React 19, Vite, Express, TypeScript |

## Fonctionnalités

- **Traduction** d'une page entière ou d'une sélection, vers 8 langues prédéfinies (français, anglais, espagnol, allemand, italien, portugais, japonais, arabe), avec trois tons : fidèle, naturel ou simplifié.
  - **Panneau latéral** : le résultat traduit s'affiche à côté du document.
  - **Inline DOM** : le contenu de la page est traduit bloc par bloc directement dans la page (restauration de l'original possible).
- **Résumé** de la page en puces, en résumé exécutif ou en plan détaillé, à longueur concise, équilibrée ou détaillée.
- **Q&A** : questions/réponses sur le contenu de la page active, avec historique de conversation et citations du texte source.
- **Profils IA** (plusieurs configurations fournisseur/modèle) et **historique** des générations dans le panneau latéral.
- **Raccourcis clavier** : `Alt+L` (ouvrir le panneau), `Alt+T` (traduire la page en place), `Alt+S` (résumer la page).
- **Deux fournisseurs IA** :
  - **Ollama local** (`http://localhost:11434` par défaut) — aucune donnée ne quitte la machine.
  - **API compatible OpenAI** avec clé API, préréglages pour OpenAI, Groq, Mistral, OpenRouter et LM Studio.
- **Menu contextuel** : traduire la sélection, résumer un passage, poser une question sur un texte, résumer toute la page, ouvrir les options.
- **Page d'options** ouverte dans un onglet persistant (`open_in_tab`), pour ne pas perdre le formulaire en copiant une clé API.
- **Thème clair / sombre**.

## Architecture

```
.
├── index.html, server.ts, vite.config.ts   # Studio de démonstration (Express + Vite + React)
├── src/
│   ├── App.tsx                            # Navigation : Simulateur / Options / Code WXT
│   ├── components/                        # BrowserSimulator, SidePanelView, OptionsPageView, WxtCodeInspector
│   ├── services/                          # aiClient (streaming), prompts, storage (localStorage)
│   ├── data/samplePages.ts                 # Pages de démonstration
│   ├── types/lectora.ts                    # Types partagés
│   └── wxt/                               # Modèle du projet WXT (fichiers core/UI, icônes, types) + export ZIP
└── extension/
    ├── wxt.config.ts                      # Manifeste dynamique Chrome (sidePanel) / Firefox (sidebar_action)
    ├── entrypoints/
    │   ├── background.ts                  # Menus contextuels, raccourcis, ouverture du panneau latéral
    │   ├── sidepanel/                     # Panneau latéral (traduire / résumer / Q&A / historique)
    │   └── options/                       # Page d'options (fournisseur, clé API, modèle…)
    ├── utils/                             # aiClient, prompts, storage, types, pageDom (extraction et traduction du DOM via scripting)
    └── public/icon/                       # Icônes 16 / 32 / 48 / 128 px
```

Le studio de la racine expose aussi un proxy Express (`/api/ai/*`) utilisé par le simulateur pour joindre un fournisseur distant sans problème de CORS. L'extension, elle, appelle directement les fournisseurs et dispose des permissions d'hôte `https://*` / `http://*` pour lire et traduire n'importe quelle page.

## Démarrage rapide

### Prérequis

- Node.js 20+ (ou Bun)
- Facultatif : [Ollama](https://ollama.com) pour un usage 100 % local

### Studio de démonstration (racine)

```bash
bun install        # ou npm install ; installe aussi extension/ (workspace)
bun run dev        # ouvre http://localhost:3000
```

Autres scripts : `bun run build` (studio + extensions Chrome et Firefox), `bun run build:studio`, `bun run build:extension`, `bun run preview`, `bun run lint` (`tsc --noEmit`).

### Extension

```bash
cd extension

# Développement
bun run dev            # Chrome
bun run dev:firefox    # Firefox

# Build
bun run build          # .output/chrome-mv3
bun run build:firefox  # .output/firefox-mv2

# Empaquetage pour les stores
bun run zip
bun run zip:firefox
```

Charger l'extension non empaquetée : `chrome://extensions` → « Charger l'extension non empaquetée » sur `.output/chrome-mv3`, ou `about:debugging` pour Firefox.

## Autoriser Ollama depuis le navigateur

Ollama doit accepter les origines des extensions. Lancez-le ainsi :

```bash
OLLAMA_ORIGINS="chrome-extension://*,moz-extension://*,*" ollama serve
```

## Configuration

Tout se règle depuis la **page d'options** (fournisseur actif, URL de base, modèle, clé API, température, langue et mode de traduction par défaut, prompt système personnalisé, thème). Les réglages sont conservés localement : `localStorage` dans le studio, `browser.storage.local` dans l'extension.

Le panneau latéral teste la connexion et peut lister les modèles disponibles du fournisseur configuré.

## Stack technique

- **WXT** (extension Chrome / Firefox), React 19, TypeScript, Tailwind CSS v4, lucide-react
- **Vite** + **Express** pour le studio de démonstration
- **Ollama** ou toute API compatible OpenAI pour l'inférence
