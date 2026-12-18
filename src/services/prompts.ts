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
