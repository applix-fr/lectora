# Lectora — Extension Chrome & Firefox (WXT)

Extension construite avec [WXT](https://github.com/wxt-dev/wxt) pour traduire, résumer et interroger vos pages web avec **Ollama local** ou toute **API compatible OpenAI**.

## Démarrage rapide

```bash
npm install
```

### Développement et build Chrome
```bash
npm run dev       # Lance Chrome avec l’extension chargée
npm run build     # Génère .output/chrome-mv3
npm run zip       # Empaquette le .zip pour Chrome Web Store
```

### Développement et build Firefox
```bash
npm run dev:firefox   # Lance Firefox avec sidebar_action
npm run build:firefox # Génère .output/firefox-mv2
npm run zip:firefox   # Empaquette le .zip pour Firefox Add-ons
```

## Autoriser Ollama local depuis Chrome et Firefox

Démarrez Ollama avec la variable d’environnement suivante :
```bash
OLLAMA_ORIGINS="chrome-extension://*,moz-extension://*,*" ollama serve
```

## Page d’options persistante

Les paramètres et clés API s’ouvrent dans un onglet navigateur dédié (`open_in_tab: true`) afin d’éviter la fermeture du formulaire lorsque vous copiez une clé depuis une autre fenêtre.
