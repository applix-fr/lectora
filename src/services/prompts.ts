import type {
  SummaryFormat,
  SummaryLength,
  TranslationTone,
} from '../types/lectora';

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
  const toneInstruction =
    params.tone === 'faithful'
      ? 'Privilégie une traduction fidèle et précise, proche de la structure et de la terminologie d’origine.'
      : params.tone === 'simplified'
      ? 'Traduis dans un style clair, direct et accessible, en évitant le jargon inutile.'
      : 'Produis une traduction fluide, idiomatique et naturelle dans la langue cible.';

  const systemParts = [
    `Tu es un traducteur éditorial expert. Traduis intégralement le contenu fourni vers la langue : ${params.targetLanguage}.`,
    toneInstruction,
    'Conserve la structure en paragraphes, listes et titres avec une mise en forme Markdown propre. Ne rajoute aucun commentaire introductif ni conclusion superflue.',
  ];

  if (params.customSystemPrompt?.trim()) {
    systemParts.push(`Instructions supplémentaires de l’utilisateur : ${params.customSystemPrompt.trim()}`);
  }

  return [
    { role: 'system', content: systemParts.join('\n') },
    {
      role: 'user',
      content: params.pageTitle
        ? `Titre de la page : ${params.pageTitle}\n\nTexte à traduire :\n${params.text}`
        : params.text,
    },
  ];
}

export interface DomBatchBlock {
  index: number;
  text: string;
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
  if (current.length > 0) {
    batches.push(current);
  }
  return batches;
}

export function buildBatchDomTranslateMessages(params: {
  blocks: DomBatchBlock[];
  targetLanguage: string;
  tone: TranslationTone;
  customSystemPrompt?: string;
}): PromptMessage[] {
  const toneInstruction =
    params.tone === 'faithful'
      ? 'Traduction fidèle et précise.'
      : params.tone === 'simplified'
      ? 'Traduction claire, simple et directe.'
      : 'Traduction fluide et naturelle.';

  const systemParts = [
    `Traduis chaque bloc délimité par [[[B0]]], [[[B1]]], etc. vers la langue : ${params.targetLanguage}. ${toneInstruction}`,
    'RÈGLE STRICTE : conserve exactement les marqueurs [[[B0]]], [[[B1]]], etc. dans le même ordre, sans aucun texte avant ou après, et sans fusionner deux blocs.',
  ];

  if (params.customSystemPrompt?.trim()) {
    systemParts.push(`Instructions supplémentaires : ${params.customSystemPrompt.trim()}`);
  }

  const userPayload = params.blocks
    .map((b, idx) => `[[[B${idx}]]]\n${b.text}`)
    .join('\n\n');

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
    if (text) {
      results[current.index] = text;
    }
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
  const formatInstruction =
    params.format === 'bullets'
      ? 'Présente la synthèse sous forme de points clés hiérarchisés et faciles à scanner (puces Markdown).'
      : params.format === 'outline'
      ? 'Structure la synthèse sous forme d’un plan détaillé avec titres de sections et sous-points.'
      : 'Rédige un résumé exécutif en prose claire suivi des 3 enseignements majeurs.';

  const lengthInstruction =
    params.length === 'concise'
      ? 'Sois très synthétique (environ 100 à 150 mots).'
      : params.length === 'detailed'
      ? 'Produis une synthèse approfondie couvrant nuances, chiffres et arguments (environ 350 à 500 mots).'
      : 'Vise une longueur équilibrée (environ 200 à 280 mots).';

  const systemParts = [
    `Tu es un assistant de lecture éditorial. Résume la page web fournie en ${params.outputLanguage}.`,
    formatInstruction,
    lengthInstruction,
    'Appuie-toi exclusivement sur le texte fourni sans inventer d’informations absentes de la source.',
  ];

  if (params.customSystemPrompt?.trim()) {
    systemParts.push(`Instructions supplémentaires de l’utilisateur : ${params.customSystemPrompt.trim()}`);
  }

  return [
    { role: 'system', content: systemParts.join('\n') },
    {
      role: 'user',
      content: `Source : ${params.title} (${params.url})\n\nContenu :\n${params.text}`,
    },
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
    'Tu es un assistant de compréhension de lecture. Réponds aux questions de l’utilisateur en te fondant prioritairement sur le contenu de la page web ci-dessous.',
    'Réponds dans la même langue que la question posée. Cite les éléments précis du texte lorsqu’ils sont présents, et indique honnêtement si une information ne figure pas dans la page.',
    `--- PAGE ACTIVE ---\nTitre : ${params.title}\nURL : ${params.url}\n\n${params.contextText.slice(0, 18000)}\n--- FIN DE PAGE ---`,
  ];

  if (params.customSystemPrompt?.trim()) {
    systemParts.push(`Instructions supplémentaires de l’utilisateur : ${params.customSystemPrompt.trim()}`);
  }

  const messages: PromptMessage[] = [{ role: 'system', content: systemParts.join('\n\n') }];
  for (const item of params.history.slice(-8)) {
    messages.push({ role: item.role, content: item.content });
  }
  messages.push({ role: 'user', content: params.question });
  return messages;
}
