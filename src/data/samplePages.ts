import type { PageContext } from '../types/lectora';

export const SAMPLE_PAGES: PageContext[] = [
  {
    id: 'local-first-ai',
    title: 'Why Local-First AI Assistants Are Changing How We Read the Web',
    url: 'https://journal.archipelago.dev/articles/local-first-browser-ai',
    domain: 'journal.archipelago.dev',
    author: 'Claire Moreau',
    publishedAt: '14 décembre 2026',
    selection: '',
    wordCount: 342,
    content: `For the past decade, reading on the web has meant bouncing between dozens of tabs, copy-pasting paragraphs into external web apps, and sending private research notes to third-party servers. A quiet shift is now underway: lightweight local models running through engines like Ollama allow readers to translate, distill, and interrogate technical articles without leaving their browser.

Unlike bloated full-page overlays that obscure typography, modern browser side panels sit beside the document. On Chrome via the Side Panel API and on Firefox via Sidebar Action, the assistant stays anchored while you scroll, compare sections, or highlight dense passages.

Three design principles separate useful reading assistants from noisy gimmicks:

1. Context precision over brute-force scraping. Instead of dumping navigation bars, cookie banners, and footers into the prompt, a clean content script isolates the main article body and preserves paragraph boundaries. When a user selects a single paragraph, that focused excerpt takes priority.

2. Bring-your-own-intelligence flexibility. Some tasks—like translating a sensitive internal RFC or summarizing an NDA—demand a strictly local model running on your own machine. Other tasks benefit from fast remote OpenAI-compatible endpoints when battery life or multilingual accuracy matters most. Supporting both behind a single interface removes vendor lock-in.

3. Persistent configuration ergonomics. Anyone who has pasted a long API key into a traditional browser popup knows the frustration: switching to a password manager immediately closes the popup and wipes the form. Moving provider credentials into a dedicated full-tab options page eliminates friction and respects how people actually manage keys.`,
  },
  {
    id: 'european-rail-architecture',
    title: 'Réinventer les trains de nuit européens : bilan d’architecture et défis d’interopérabilité',
    url: 'https://revue-mobilites.eu/dossiers/trains-de-nuit-interoperabilite',
    domain: 'revue-mobilites.eu',
    author: 'Henrik Lindqvist & Camille Deschamps',
    publishedAt: '9 décembre 2026',
    selection: '',
    wordCount: 286,
    content: `La relance des liaisons ferroviaires nocturnes à travers l’Europe ne se résume pas à repeindre d’anciennes voitures-lits. Derrière l’engouement des voyageurs pour les alternatives bas-carbone au court-courrier aérien se cache un casse-tête technique considérable : chaque réseau national impose encore des tensions d’alimentation, des systèmes de signalisation et des normes de freinage distinctes.

Pour franchir trois frontières en une seule nuit, une locomotive doit embarquer plusieurs chaînes de traction et des calculateurs compatibles avec le standard européen ERTMS tout en conservant les équipements hérités sur les tronçons non modernisés. Ce surcoût d’homologation pèse directement sur la rentabilité des nouveaux opérateurs indépendants.

Les nouveaux matériels commandés pour 2027 misent sur l’acoustique et la modularité : cabines individuelles isolées à moins de 48 décibels, espaces vélos intégrés en voiture de tête, et réservation dynamique permettant de transformer un compartiment de jour en espace de travail calme dès le matin. Les premières lignes pilotes entre Paris, Zurich, Vienne et Milan affichent un taux de remplissage moyen de 84 % sur l’année écoulée, preuve que la demande dépasse largement l’offre actuelle lorsque la fiabilité horaire est au rendez-vous.`,
  },
  {
    id: 'wxt-mv3-guide',
    title: 'Building Cross-Browser Extensions in 2026: From Manifest V3 to Firefox WebExtensions',
    url: 'https://engineering.webcraft.io/posts/wxt-cross-browser-patterns',
    domain: 'engineering.webcraft.io',
    author: 'Kenji Takahashi',
    publishedAt: '3 décembre 2026',
    selection: '',
    wordCount: 254,
    content: `Maintaining separate extension codebases for Chromium browsers and Mozilla Firefox used to require fragile webpack configs and duplicated manifest JSON files. WXT solves this by treating entrypoints as file-based routes and generating tailored manifests at build time.

The most common divergence appears in persistent sidebars. Chrome exposes chrome.sidePanel alongside the side_panel manifest key, whereas Firefox relies on browser.sidebarAction and the sidebar_action manifest key—plus an explicit browser_specific_settings.gecko identifier for add-on signing and storage persistence.

By wrapping runtime branches behind build-time flags such as import.meta.env.FIREFOX, background service workers can open the right native panel from a context menu click without shipping dead polyfills. Combined with a full-tab options page configured via open_in_tab: true, users gain a reliable place to manage local endpoints and API credentials across both browser ecosystems.`,
  },
];
