export type AIProviderType = 'ollama' | 'openai-compatible';

export type ThemeMode = 'light' | 'dark';

export type SidePanelTab = 'translate' | 'summarize' | 'qa';

export type TranslationTone = 'faithful' | 'natural' | 'simplified';

export type TranslationMode = 'sidepanel' | 'inline-dom';

export type SummaryFormat = 'bullets' | 'executive' | 'outline';

export type SummaryLength = 'concise' | 'balanced' | 'detailed';

export type AppWorkspaceView = 'simulator' | 'options' | 'wxt';

export interface ProviderPreset {
  id: string;
  label: string;
  provider: AIProviderType;
  baseUrl: string;
  defaultModel: string;
  requiresKey: boolean;
  hint: string;
}

export interface LectoraSettings {
  activeProvider: AIProviderType;
  ollamaBaseUrl: string;
  ollamaModel: string;
  openAiBaseUrl: string;
  openAiApiKey: string;
  openAiModel: string;
  openAiPresetId: string;
  temperature: number;
  defaultTargetLanguage: string;
  defaultTranslationMode: TranslationMode;
  customSystemPrompt: string;
  theme: ThemeMode;
  useServerProxyInSimulator: boolean;
}

export interface PageContext {
  id: string;
  title: string;
  url: string;
  domain: string;
  author?: string;
  publishedAt?: string;
  content: string;
  selection: string;
  wordCount: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  scopeLabel?: string;
  createdAt: number;
}

export interface ContextMenuTrigger {
  action: SidePanelTab;
  scope: 'selection' | 'page';
  selectionText?: string;
  timestamp: number;
}
