# Lectora — Extension WXT (Chrome & Firefox)

Extension de lecture IA propulsée par **WXT** pour traduire (dans le panneau latéral ou directement dans le HTML de la page, en français par défaut), résumer et interroger vos pages web avec **Ollama local** ou toute **API compatible OpenAI**.

## Raccourcis clavier intégrés
- `Alt + L` : Ouvrir le panneau latéral Lectora
- `Alt + T` : Traduire directement le HTML de la page active
- `Alt + S` : Résumer la page active

## Commandes de développement & d’empaquetage

```bash
npm install
npm run dev           # Lance Chrome avec rechargement à chaud WXT
npm run dev:firefox   # Lance Firefox avec rechargement à chaud WXT
npm run build         # Compile l’extension Chrome dans .output/chrome-mv3
npm run build:firefox # Compile l’extension Firefox dans .output/firefox-mv2
npm run zip           # Empaquette le .zip prêt pour le Chrome Web Store
npm run zip:firefox   # Empaquette le .zip prêt pour Firefox Add-ons
```

## Autoriser Ollama local depuis Chrome et Firefox

Démarrez Ollama avec la variable d’environnement suivante :
```bash
OLLAMA_ORIGINS="chrome-extension://*,moz-extension://*,*" ollama serve
```

## Publication Chrome Web Store
1. Exécutez `npm run zip` pour générer l’archive dans `.output/`.
2. Connectez-vous au [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole).
3. Téléversez l’archive `.zip`, joignez le contenu de `PRIVACY.md` et déclarez l’usage minimal (`activeTab`, `scripting`, `storage`, `contextMenus`, `sidePanel`).
