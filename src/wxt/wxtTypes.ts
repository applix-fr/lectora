export interface WxtFileEntry {
  path: string;
  language: 'ts' | 'tsx' | 'json' | 'html' | 'css' | 'md';
  description: string;
  content: string;
}
