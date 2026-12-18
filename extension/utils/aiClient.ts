import type { AIProviderType, LectoraSettings } from './types';
import type { PromptMessage } from './prompts';

function openAiEndpoint(baseUrl: string, resource: 'models' | 'chat/completions'): string {
  const clean = baseUrl.trim().replace(/\/+$/, '');
  return /\/v\d+$/.test(clean) ? `${clean}/${resource}` : `${clean}/v1/${resource}`;
}

function ollamaEndpoint(baseUrl: string, resource: 'tags' | 'chat'): string {
  const clean = baseUrl.trim().replace(/\/+$/, '').replace(/\/v1$/, '');
  return `${clean}/api/${resource}`;
}

export async function fetchModels(params: {
  provider: AIProviderType;
  baseUrl: string;
  apiKey?: string;
}): Promise<string[]> {
  const url =
    params.provider === 'ollama'
      ? ollamaEndpoint(params.baseUrl, 'tags')
      : openAiEndpoint(params.baseUrl, 'models');

  const headers: Record<string, string> = { Accept: 'application/json' };
  if (params.apiKey?.trim()) headers.Authorization = `Bearer ${params.apiKey.trim()}`;

  const res = await fetch(url, { headers });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = (await res.json()) as {
    models?: Array<{ name?: string; model?: string }>;
    data?: Array<{ id?: string }>;
  };

  const items =
    params.provider === 'ollama'
      ? (data.models ?? []).map((m) => m.name || m.model || '').filter(Boolean)
      : (data.data ?? []).map((m) => m.id || '').filter(Boolean);

  return Array.from(new Set(items)).sort();
}

export async function streamCompletion(params: {
  settings: LectoraSettings;
  messages: PromptMessage[];
  signal: AbortSignal;
  onToken: (text: string) => void;
}): Promise<string> {
  const isOllama = params.settings.activeProvider === 'ollama';
  const baseUrl = isOllama ? params.settings.ollamaBaseUrl : params.settings.openAiBaseUrl;
  const model = isOllama ? params.settings.ollamaModel : params.settings.openAiModel;
  const endpoint = isOllama
    ? ollamaEndpoint(baseUrl, 'chat')
    : openAiEndpoint(baseUrl, 'chat/completions');

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (!isOllama && params.settings.openAiApiKey.trim()) {
    headers.Authorization = `Bearer ${params.settings.openAiApiKey.trim()}`;
  }

  const body = isOllama
    ? { model, messages: params.messages, stream: true, options: { temperature: params.settings.temperature } }
    : { model, messages: params.messages, stream: true, temperature: params.settings.temperature };

  const response = await fetch(endpoint, {
    method: 'POST',
    headers,
    signal: params.signal,
    body: JSON.stringify(body),
  });

  if (!response.ok || !response.body) {
    throw new Error(`Erreur fournisseur HTTP ${response.status}`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let accumulated = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const raw of lines) {
      const line = raw.trim();
      if (!line) continue;
      if (isOllama) {
        try {
          const parsed = JSON.parse(line) as { message?: { content?: string } };
          if (parsed.message?.content) {
            accumulated += parsed.message.content;
            params.onToken(accumulated);
          }
        } catch {
          // ignore partial JSON
        }
      } else if (line.startsWith('data:')) {
        const data = line.slice(5).trim();
        if (data === '[DONE]') continue;
        try {
          const parsed = JSON.parse(data) as { choices?: Array<{ delta?: { content?: string } }> };
          const delta = parsed.choices?.[0]?.delta?.content;
          if (delta) {
            accumulated += delta;
            params.onToken(accumulated);
          }
        } catch {
          // ignore partial SSE
        }
      }
    }
  }
  return accumulated;
}
