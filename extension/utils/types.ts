export type AIProviderType = 'ollama' | 'openai-compatible';
export type ThemeMode = 'light' | 'dark';
export type SidePanelTab = 'translate' | 'summarize' | 'qa' | 'history';
export type TranslationTone = 'faithful' | 'natural' | 'simplified';
export type TranslationMode = 'sidepanel' | 'inline-dom';
export type SummaryFormat = 'bullets' | 'executive' | 'outline';
export type SummaryLength = 'concise' | 'balanced' | 'detailed';

export interface ProviderPreset {
  id: string;
  label: string;
  provider: AIProviderType;
  baseUrl: string;
  defaultModel: string;
  requiresKey: boolean;
  hint: string;
}

export interface AIProfile {
  id: string;
  name: string;
  provider: AIProviderType;
  baseUrl: string;
  apiKey: string;
  model: string;
  presetId?: string;
}

export interface LectoraSettings {
  activeProvider: AIProviderType;
  activeProfileId: string;
  profiles: AIProfile[];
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
}

export interface ExtractedPage {
  title: string;
  url: string;
  domain: string;
  selection: string;
  content: string;
  wordCount: number;
}

export interface DomBlockItem {
  index: number;
  text: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  scopeLabel?: string;
  createdAt: number;
}

export interface HistoryEntry {
  id: string;
  kind: 'translate' | 'summarize';
  title: string;
  url: string;
  language: string;
  model: string;
  content: string;
  createdAt: number;
}

export interface ContextTriggerPayload {
  action: 'translate' | 'summarize' | 'qa';
  scope: 'selection' | 'page';
  selectionText?: string;
  forceInlineDom?: boolean;
  timestamp: number;
}
