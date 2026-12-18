export type AIProviderType = 'ollama' | 'openai-compatible';
export type ThemeMode = 'light' | 'dark';
export type SidePanelTab = 'translate' | 'summarize' | 'qa';
export type TranslationTone = 'faithful' | 'natural' | 'simplified';
export type TranslationMode = 'sidepanel' | 'inline-dom';
export type SummaryFormat = 'bullets' | 'executive' | 'outline';
export type SummaryLength = 'concise' | 'balanced' | 'detailed';

export interface LectoraSettings {
  activeProvider: AIProviderType;
  ollamaBaseUrl: string;
  ollamaModel: string;
  openAiBaseUrl: string;
  openAiApiKey: string;
  openAiModel: string;
  temperature: number;
  defaultTargetLanguage: string;
  defaultTranslationMode: TranslationMode;
  customSystemPrompt: string;
  theme: ThemeMode;
}

export interface PageContext {
  title: string;
  url: string;
  domain: string;
  content: string;
  selection: string;
  wordCount: number;
}
