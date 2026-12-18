import type { SummaryFormat, SummaryLength, TranslationTone } from './types';

export interface PromptMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export const TARGET_LANGUAGES = [
  'Français',
  'English',
  'Español',
  'Deutsch',
  'Italiano',
  'Português',
  '日本語',
  'العربية',
] as const;

export function buildTranslateMessages(params: {
  text: string;
  targetLanguage: string;
  tone: TranslationTone;
  pageTitle?: string;
  customSystemPrompt?: string;
}): PromptMessage[] {
  const toneGuide =
    params.tone === 'faithful'
      ? 'Traduction fidèle à la structure et au vocabulaire technique.'
      : params.tone === 'simplified'
      ? 'Traduction claire, directe et accessible.'
      : 'Traduction fluide, naturelle et idiomatique.';

  const system = [
    `Traduis intégralement le contenu en ${params.targetLanguage}. ${toneGuide}`,
    'Conserve les paragraphes et listes Markdown sans préambule superflu.',
    params.customSystemPrompt?.trim() || '',
  ]
    .filter(Boolean)
    .join('\n');

  return [
    { role: 'system', content: system },
    {
      role: 'user',
      content: params.pageTitle ? `${params.pageTitle}\n\n${params.text}` : params.text,
    },
  ];
}

export function buildSummarizeMessages(params: {
  text: string;
  title: string;
  url: string;
  format: SummaryFormat;
  length: SummaryLength;
  outputLanguage: string;
  customSystemPrompt?: string;
}): PromptMessage[] {
  const formatGuide =
    params.format === 'bullets'
      ? 'Points clés hiérarchisés en puces Markdown.'
      : params.format === 'outline'
      ? 'Plan structuré avec titres et sous-points.'
      : 'Résumé exécutif suivi des 3 points essentiels.';

  const lengthGuide =
    params.length === 'concise'
      ? 'Environ 120 mots.'
      : params.length === 'detailed'
      ? 'Environ 400 mots.'
      : 'Environ 230 mots.';

  const system = [
    `Résume la page web en ${params.outputLanguage}. ${formatGuide} ${lengthGuide}`,
    'Appuie-toi uniquement sur le contenu fourni.',
    params.customSystemPrompt?.trim() || '',
  ]
    .filter(Boolean)
    .join('\n');

  return [
    { role: 'system', content: system },
    { role: 'user', content: `Source : ${params.title} (${params.url})\n\n${params.text}` },
  ];
}

export function buildQaMessages(params: {
  contextText: string;
  title: string;
  url: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  question: string;
  customSystemPrompt?: string;
}): PromptMessage[] {
  const system = [
    'Réponds aux questions en te basant sur le document actif ci-dessous, dans la langue de la question.',
    `Titre : ${params.title} (${params.url})\n\n${params.contextText.slice(0, 18000)}`,
    params.customSystemPrompt?.trim() || '',
  ]
    .filter(Boolean)
    .join('\n\n');

  return [
    { role: 'system', content: system },
    ...params.history.slice(-8),
    { role: 'user', content: params.question },
  ];
}
