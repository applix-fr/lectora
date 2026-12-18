import type { DomBlockItem, SummaryFormat, SummaryLength, TranslationTone } from './types';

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
  const toneHint =
    params.tone === 'faithful'
      ? 'Traduction fidèle, précise et proche de la structure source.'
      : params.tone === 'simplified'
      ? 'Style clair, direct et accessible sans jargon.'
      : 'Traduction fluide, idiomatique et naturelle.';

  const systemParts = [
    `Tu es un traducteur éditorial expert. Traduis intégralement le texte vers : ${params.targetLanguage}.`,
    toneHint,
    'Conserve la structure en paragraphes et listes Markdown. N’ajoute aucun préambule.',
  ];

  if (params.customSystemPrompt?.trim()) {
    systemParts.push(`Instructions utilisateur : ${params.customSystemPrompt.trim()}`);
  }

  return [
    { role: 'system', content: systemParts.join('\n') },
    {
      role: 'user',
      content: params.pageTitle
        ? `Titre : ${params.pageTitle}\n\n${params.text}`
        : params.text,
    },
  ];
}

export function createDomBatches<T extends { text: string }>(
  items: T[],
  maxChars = 1800,
  maxBlocks = 6
): T[][] {
  const batches: T[][] = [];
  let current: T[] = [];
  let charCount = 0;

  for (const item of items) {
    const len = item.text.length;
    if (current.length > 0 && (current.length >= maxBlocks || charCount + len > maxChars)) {
      batches.push(current);
      current = [];
      charCount = 0;
    }
    current.push(item);
    charCount += len;
  }
  if (current.length > 0) batches.push(current);
  return batches;
}

export function buildBatchDomTranslateMessages(params: {
  blocks: DomBlockItem[];
  targetLanguage: string;
  tone: TranslationTone;
  customSystemPrompt?: string;
}): PromptMessage[] {
  const toneHint =
    params.tone === 'faithful'
      ? 'Traduction fidèle et précise.'
      : params.tone === 'simplified'
      ? 'Traduction claire, simple et directe.'
      : 'Traduction fluide et naturelle.';

  const systemParts = [
    `Traduis chaque bloc délimité par [[[B0]]], [[[B1]]], etc. vers : ${params.targetLanguage}. ${toneHint}`,
    'RÈGLE STRICTE : conserve exactement les marqueurs [[[B0]]], [[[B1]]], etc. dans le même ordre, sans texte avant ni après, et sans fusionner les blocs.',
  ];

  if (params.customSystemPrompt?.trim()) {
    systemParts.push(`Instructions utilisateur : ${params.customSystemPrompt.trim()}`);
  }

  const userPayload = params.blocks.map((b, idx) => `[[[B${idx}]]]\n${b.text}`).join('\n\n');

  return [
    { role: 'system', content: systemParts.join('\n') },
    { role: 'user', content: userPayload },
  ];
}

export function parseBatchDomResponse(rawText: string, expectedCount: number): Array<string | null> {
  const results: Array<string | null> = Array.from({ length: expectedCount }, () => null);
  const regex = /\[\[\[B(\d+)\]\]\]/g;
  const matches: Array<{ index: number; start: number; contentStart: number }> = [];

  let m: RegExpExecArray | null;
  while ((m = regex.exec(rawText)) !== null) {
    matches.push({
      index: Number.parseInt(m[1], 10),
      start: m.index,
      contentStart: m.index + m[0].length,
    });
  }

  for (let i = 0; i < matches.length; i++) {
    const current = matches[i];
    if (current.index < 0 || current.index >= expectedCount) continue;
    const end = i + 1 < matches.length ? matches[i + 1].start : rawText.length;
    const text = rawText.slice(current.contentStart, end).trim();
    if (text) results[current.index] = text;
  }

  return results;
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
  const formatHint =
    params.format === 'bullets'
      ? 'Points clés hiérarchisés en Markdown.'
      : params.format === 'outline'
      ? 'Plan structuré avec titres et sous-points.'
      : 'Résumé exécutif en prose suivi de 3 enseignements majeurs.';

  const lengthHint =
    params.length === 'concise'
      ? 'Très synthétique (100 à 150 mots).'
      : params.length === 'detailed'
      ? 'Approfondi (350 à 500 mots).'
      : 'Longueur équilibrée (200 à 280 mots).';

  const systemParts = [
    `Tu es un assistant de lecture éditorial. Résume la page web en ${params.outputLanguage}.`,
    formatHint,
    lengthHint,
    'Base-toi uniquement sur le texte fourni.',
  ];

  if (params.customSystemPrompt?.trim()) {
    systemParts.push(`Instructions utilisateur : ${params.customSystemPrompt.trim()}`);
  }

  return [
    { role: 'system', content: systemParts.join('\n') },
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
  const systemParts = [
    'Réponds aux questions de l’utilisateur à partir du contenu de la page web ci-dessous, dans la même langue que la question.',
    `--- PAGE ---\nTitre : ${params.title}\nURL : ${params.url}\n\n${params.contextText.slice(0, 18000)}\n--- FIN ---`,
  ];

  if (params.customSystemPrompt?.trim()) {
    systemParts.push(`Instructions utilisateur : ${params.customSystemPrompt.trim()}`);
  }

  const messages: PromptMessage[] = [{ role: 'system', content: systemParts.join('\n\n') }];
  for (const h of params.history.slice(-8)) {
    messages.push({ role: h.role, content: h.content });
  }
  messages.push({ role: 'user', content: params.question });
  return messages;
}
