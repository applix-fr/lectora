import type { PromptMessage } from './prompts';
import type { AIProviderType, LectoraSettings } from './types';

function trimTrailingSlash(url: string): string {
  return url.replace(/\/+$/, '');
}

export interface ConnectionTestResult {
  ok: boolean;
  models: string[];
  message: string;
}

export async function testAndFetchModels(params: {
  provider: AIProviderType;
  baseUrl: string;
  apiKey?: string;
}): Promise<ConnectionTestResult> {
  const base = trimTrailingSlash(params.baseUrl);
  if (params.provider === 'ollama') {
    const res = await fetch(`${base}/api/tags`);
    if (!res.ok) throw new Error(`Ollama a répondu HTTP ${res.status}`);
    const data = (await res.json()) as { models?: Array<{ name: string }> };
    const models = (data.models ?? []).map((m) => m.name).filter(Boolean);
    return {
      ok: true,
      models,
      message: models.length
        ? `${models.length} modèle(s) Ollama détecté(s).`
        : 'Ollama connecté (aucun modèle téléchargé).',
    };
  }

  const headers: Record<string, string> = {};
  if (params.apiKey?.trim()) headers.Authorization = `Bearer ${params.apiKey.trim()}`;
  const res = await fetch(`${base}/models`, { headers });
  if (!res.ok) throw new Error(`L’API a répondu HTTP ${res.status}`);
  const data = (await res.json()) as { data?: Array<{ id: string }> };
  const models = (data.data ?? []).map((m) => m.id).filter(Boolean);
  return {
    ok: true,
    models,
    message: models.length
      ? `Connexion réussie (${models.length} modèles disponibles).`
      : 'Endpoint joignable.',
  };
}

export async function streamChatCompletion(params: {
  settings: LectoraSettings;
  messages: PromptMessage[];
  onToken: (fullText: string) => void;
  signal?: AbortSignal;
}): Promise<string> {
  const { settings, messages, onToken, signal } = params;
  const activeProfile =
    settings.profiles.find((p) => p.id === settings.activeProfileId) ?? settings.profiles[0];
  const provider = activeProfile?.provider ?? settings.activeProvider;

  if (provider === 'ollama') {
    const base = trimTrailingSlash(activeProfile?.baseUrl || settings.ollamaBaseUrl);
    const model = activeProfile?.model || settings.ollamaModel;
    const response = await fetch(`${base}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        messages,
        stream: true,
        options: { temperature: settings.temperature },
      }),
      signal,
    });
    if (!response.ok || !response.body) {
      throw new Error(`Erreur Ollama (${response.status}). Vérifiez OLLAMA_ORIGINS et le modèle.`);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let accumulated = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        if (!line.trim()) continue;
        try {
          const parsed = JSON.parse(line) as { message?: { content?: string }; error?: string };
          if (parsed.error) throw new Error(parsed.error);
          if (parsed.message?.content) {
            accumulated += parsed.message.content;
            onToken(accumulated);
          }
        } catch (err) {
          if (err instanceof Error && err.message) throw err;
        }
      }
    }
    return accumulated;
  }

  const base = trimTrailingSlash(activeProfile?.baseUrl || settings.openAiBaseUrl);
  const apiKey = (activeProfile?.apiKey ?? settings.openAiApiKey).trim();
  const model = activeProfile?.model || settings.openAiModel;

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

  const response = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model,
      messages,
      temperature: settings.temperature,
      stream: true,
    }),
    signal,
  });

  if (!response.ok || !response.body) {
    const errText = await response.text().catch(() => '');
    throw new Error(errText || `Erreur API (${response.status}).`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let accumulated = '';

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === '[DONE]') continue;
      try {
        const parsed = JSON.parse(payload) as {
          choices?: Array<{ delta?: { content?: string }; message?: { content?: string } }>;
          error?: { message?: string };
        };
        if (parsed.error?.message) throw new Error(parsed.error.message);
        const delta = parsed.choices?.[0]?.delta?.content ?? parsed.choices?.[0]?.message?.content ?? '';
        if (delta) {
          accumulated += delta;
          onToken(accumulated);
        }
      } catch (err) {
        if (err instanceof Error && err.message) throw err;
      }
    }
  }
  return accumulated;
}
