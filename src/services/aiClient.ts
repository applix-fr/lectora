import type { AIProviderType, LectoraSettings } from '../types/lectora';
import type { PromptMessage } from './prompts';

export interface ActiveProviderDetails {
  provider: AIProviderType;
  baseUrl: string;
  apiKey: string;
  model: string;
}

export function getActiveProviderDetails(settings: LectoraSettings): ActiveProviderDetails {
  if (settings.activeProvider === 'ollama') {
    return {
      provider: 'ollama',
      baseUrl: settings.ollamaBaseUrl.trim() || 'http://localhost:11434',
      apiKey: '',
      model: settings.ollamaModel.trim() || 'llama3.2',
    };
  }
  return {
    provider: 'openai-compatible',
    baseUrl: settings.openAiBaseUrl.trim() || 'https://api.openai.com/v1',
    apiKey: settings.openAiApiKey.trim(),
    model: settings.openAiModel.trim() || 'gpt-4o-mini',
  };
}

function isLocalEndpoint(url: string): boolean {
  try {
    const parsed = new URL(url.trim());
    return (
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1' ||
      parsed.hostname === '0.0.0.0' ||
      parsed.hostname.endsWith('.local')
    );
  } catch {
    return false;
  }
}

function normalizeOpenAiUrl(baseUrl: string, pathSuffix: 'models' | 'chat/completions'): string {
  const clean = baseUrl.trim().replace(/\/+$/, '');
  if (/\/v\d+$/.test(clean)) {
    return `${clean}/${pathSuffix}`;
  }
  return `${clean}/v1/${pathSuffix}`;
}

function normalizeOllamaUrl(baseUrl: string, pathSuffix: 'tags' | 'chat'): string {
  const clean = baseUrl.trim().replace(/\/+$/, '').replace(/\/v1$/, '');
  return `${clean}/api/${pathSuffix}`;
}

export async function fetchAvailableModels(params: {
  provider: AIProviderType;
  baseUrl: string;
  apiKey?: string;
  useServerProxy: boolean;
}): Promise<string[]> {
  const local = isLocalEndpoint(params.baseUrl);
  const shouldUseProxy = params.useServerProxy && !local;

  if (shouldUseProxy) {
    const response = await fetch('/api/ai/models', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        provider: params.provider,
        baseUrl: params.baseUrl,
        apiKey: params.apiKey,
      }),
    });
    const payload = (await response.json().catch(() => ({}))) as {
      models?: string[];
      error?: string;
    };
    if (!response.ok) {
      throw new Error(payload.error || `Erreur HTTP ${response.status}`);
    }
    return payload.models ?? [];
  }

  const endpoint =
    params.provider === 'ollama'
      ? normalizeOllamaUrl(params.baseUrl, 'tags')
      : normalizeOpenAiUrl(params.baseUrl, 'models');

  const headers: Record<string, string> = { Accept: 'application/json' };
  if (params.apiKey?.trim()) {
    headers.Authorization = `Bearer ${params.apiKey.trim()}`;
  }

  try {
    const response = await fetch(endpoint, { method: 'GET', headers });
    if (!response.ok) {
      const text = await response.text().catch(() => '');
      throw new Error(`Erreur HTTP ${response.status}${text ? ` : ${text.slice(0, 180)}` : ''}`);
    }
    const data = (await response.json()) as {
      models?: Array<{ name?: string; model?: string }>;
      data?: Array<{ id?: string }>;
    };
    const list =
      params.provider === 'ollama'
        ? (data.models ?? []).map((m) => m.name || m.model || '').filter(Boolean)
        : (data.data ?? []).map((m) => m.id || '').filter(Boolean);
    return Array.from(new Set(list)).sort();
  } catch (err) {
    if (local && err instanceof TypeError) {
      throw new Error(
        `Connexion directe à ${params.baseUrl} impossible depuis le navigateur (CORS ou serveur Ollama arrêté). Lancez Ollama avec OLLAMA_ORIGINS="*" ou vérifiez qu’il tourne sur le port 11434.`
      );
    }
    throw err;
  }
}

export async function streamChatCompletion(params: {
  settings: LectoraSettings;
  messages: PromptMessage[];
  signal: AbortSignal;
  onToken: (accumulatedText: string) => void;
}): Promise<string> {
  const details = getActiveProviderDetails(params.settings);

  if (details.provider === 'openai-compatible' && !details.apiKey && !isLocalEndpoint(details.baseUrl)) {
    throw new Error('Clé API manquante. Ouvrez l’onglet Options pour saisir votre clé API.');
  }

  const local = isLocalEndpoint(details.baseUrl);
  const shouldUseProxy = params.settings.useServerProxyInSimulator && !local;

  let response: Response;
  if (shouldUseProxy) {
    response = await fetch('/api/ai/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: params.signal,
      body: JSON.stringify({
        provider: details.provider,
        baseUrl: details.baseUrl,
        apiKey: details.apiKey,
        model: details.model,
        messages: params.messages,
        temperature: params.settings.temperature,
      }),
    });
  } else {
    const endpoint =
      details.provider === 'ollama'
        ? normalizeOllamaUrl(details.baseUrl, 'chat')
        : normalizeOpenAiUrl(details.baseUrl, 'chat/completions');

    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (details.apiKey) {
      headers.Authorization = `Bearer ${details.apiKey}`;
    }

    const body =
      details.provider === 'ollama'
        ? {
            model: details.model,
            messages: params.messages,
            stream: true,
            options: { temperature: params.settings.temperature },
          }
        : {
            model: details.model,
            messages: params.messages,
            stream: true,
            temperature: params.settings.temperature,
          };

    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers,
        signal: params.signal,
        body: JSON.stringify(body),
      });
    } catch (err) {
      if (local && err instanceof TypeError) {
        throw new Error(
          `Impossible de joindre Ollama (${details.baseUrl}). Vérifiez qu’Ollama est lancé localement avec OLLAMA_ORIGINS="*".`
        );
      }
      throw err;
    }
  }

  if (!response.ok || !response.body) {
    const payloadText = await response.text().catch(() => '');
    let parsedError = payloadText;
    try {
      const json = JSON.parse(payloadText) as { error?: string | { message?: string } };
      if (typeof json.error === 'string') parsedError = json.error;
      else if (json.error?.message) parsedError = json.error.message;
    } catch {
      // keep raw text
    }
    throw new Error(parsedError || `Erreur fournisseur HTTP ${response.status}`);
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

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;

      if (details.provider === 'ollama') {
        try {
          const parsed = JSON.parse(line) as {
            message?: { content?: string };
            error?: string;
          };
          if (parsed.error) throw new Error(parsed.error);
          if (parsed.message?.content) {
            accumulated += parsed.message.content;
            params.onToken(accumulated);
          }
        } catch (err) {
          if (err instanceof Error && err.message && !line.startsWith('{')) continue;
          if (err instanceof Error && !(err instanceof SyntaxError)) throw err;
        }
      } else {
        if (!line.startsWith('data:')) continue;
        const dataStr = line.slice(5).trim();
        if (dataStr === '[DONE]') continue;
        try {
          const parsed = JSON.parse(dataStr) as {
            choices?: Array<{ delta?: { content?: string } }>;
            error?: { message?: string };
          };
          if (parsed.error?.message) throw new Error(parsed.error.message);
          const delta = parsed.choices?.[0]?.delta?.content;
          if (delta) {
            accumulated += delta;
            params.onToken(accumulated);
          }
        } catch (err) {
          if (err instanceof Error && !(err instanceof SyntaxError)) throw err;
        }
      }
    }
  }

  if (buffer.trim()) {
    const line = buffer.trim();
    if (details.provider === 'ollama') {
      try {
        const parsed = JSON.parse(line) as { message?: { content?: string } };
        if (parsed.message?.content) {
          accumulated += parsed.message.content;
          params.onToken(accumulated);
        }
      } catch {
        // ignore trailing partial chunk
      }
    } else if (line.startsWith('data:') && line.slice(5).trim() !== '[DONE]') {
      try {
        const parsed = JSON.parse(line.slice(5).trim()) as {
          choices?: Array<{ delta?: { content?: string } }>;
        };
        const delta = parsed.choices?.[0]?.delta?.content;
        if (delta) {
          accumulated += delta;
          params.onToken(accumulated);
        }
      } catch {
        // ignore trailing partial chunk
      }
    }
  }

  return accumulated;
}
