import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function normalizeBaseUrl(rawUrl: string): URL {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  const parsed = new URL(trimmed);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Seuls les protocoles HTTP et HTTPS sont autorisés.');
  }
  return parsed;
}

function buildOpenAIEndpoint(baseUrl: string, resource: 'models' | 'chat/completions'): string {
  const clean = baseUrl.trim().replace(/\/+$/, '');
  if (clean.endsWith('/v1')) {
    return `${clean}/${resource}`;
  }
  if (/\/v\d+$/.test(clean)) {
    return `${clean}/${resource}`;
  }
  return `${clean}/v1/${resource}`;
}

function buildOllamaEndpoint(baseUrl: string, resource: 'tags' | 'chat'): string {
  const clean = baseUrl.trim().replace(/\/+$/, '').replace(/\/v1$/, '');
  return `${clean}/api/${resource}`;
}

function extractReadableTextFromHtml(html: string, url: string): { title: string; content: string } {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const rawTitle = titleMatch ? titleMatch[1].replace(/\s+/g, ' ').trim() : url;

  const cleaned = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
    .replace(/<footer[\s\S]*?<\/footer>/gi, ' ')
    .replace(/<header[\s\S]*?<\/header>/gi, ' ')
    .replace(/<(p|div|h1|h2|h3|h4|li|blockquote|article|section|br)[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return {
    title: rawTitle || url,
    content: cleaned.slice(0, 24000),
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.post('/api/ai/models', async (req, res) => {
    try {
      const { provider, baseUrl, apiKey } = req.body as {
        provider?: 'ollama' | 'openai-compatible';
        baseUrl?: string;
        apiKey?: string;
      };

      if (!provider || !baseUrl) {
        res.status(400).json({ error: 'Fournisseur et URL de base requis.' });
        return;
      }

      normalizeBaseUrl(baseUrl);
      const endpoint =
        provider === 'ollama'
          ? buildOllamaEndpoint(baseUrl, 'tags')
          : buildOpenAIEndpoint(baseUrl, 'models');

      const headers: Record<string, string> = {
        Accept: 'application/json',
      };
      if (apiKey && apiKey.trim()) {
        headers.Authorization = `Bearer ${apiKey.trim()}`;
      }

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);

      const upstream = await fetch(endpoint, {
        method: 'GET',
        headers,
        signal: controller.signal,
      }).finally(() => clearTimeout(timeout));

      if (!upstream.ok) {
        const errText = await upstream.text().catch(() => '');
        res.status(upstream.status).json({
          error: `Erreur HTTP ${upstream.status} depuis ${endpoint}${errText ? ` : ${errText.slice(0, 200)}` : ''}`,
        });
        return;
      }

      const data = (await upstream.json()) as {
        models?: Array<{ name?: string; model?: string }>;
        data?: Array<{ id?: string }>;
      };

      const models =
        provider === 'ollama'
          ? (data.models ?? []).map((m) => m.name || m.model || '').filter(Boolean)
          : (data.data ?? []).map((m) => m.id || '').filter(Boolean);

      res.json({ models: Array.from(new Set(models)).sort() });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Impossible de joindre le fournisseur IA.';
      res.status(502).json({ error: message });
    }
  });

  app.post('/api/ai/chat', async (req, res) => {
    const controller = new AbortController();
    req.on('close', () => {
      if (!res.writableEnded) {
        controller.abort();
      }
    });

    try {
      const { provider, baseUrl, apiKey, model, messages, temperature } = req.body as {
        provider?: 'ollama' | 'openai-compatible';
        baseUrl?: string;
        apiKey?: string;
        model?: string;
        messages?: Array<{ role: string; content: string }>;
        temperature?: number;
      };

      if (!provider || !baseUrl || !model || !Array.isArray(messages)) {
        res.status(400).json({ error: 'Paramètres de requête incomplets.' });
        return;
      }

      normalizeBaseUrl(baseUrl);
      const endpoint =
        provider === 'ollama'
          ? buildOllamaEndpoint(baseUrl, 'chat')
          : buildOpenAIEndpoint(baseUrl, 'chat/completions');

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (apiKey && apiKey.trim()) {
        headers.Authorization = `Bearer ${apiKey.trim()}`;
      }

      const payload =
        provider === 'ollama'
          ? {
              model,
              messages,
              stream: true,
              options: {
                temperature: typeof temperature === 'number' ? temperature : 0.3,
              },
            }
          : {
              model,
              messages,
              stream: true,
              temperature: typeof temperature === 'number' ? temperature : 0.3,
            };

      const upstream = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      if (!upstream.ok || !upstream.body) {
        const errText = await upstream.text().catch(() => '');
        res.status(upstream.status || 502).json({
          error: `Erreur fournisseur (${upstream.status})${errText ? ` : ${errText.slice(0, 300)}` : ''}`,
        });
        return;
      }

      res.setHeader(
        'Content-Type',
        provider === 'ollama' ? 'application/x-ndjson; charset=utf-8' : 'text/event-stream; charset=utf-8'
      );
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');

      const reader = upstream.body.getReader();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          res.write(Buffer.from(value));
        }
      }
      res.end();
    } catch (error) {
      if (controller.signal.aborted) {
        res.end();
        return;
      }
      const message = error instanceof Error ? error.message : 'Erreur lors du relais streaming.';
      if (!res.headersSent) {
        res.status(502).json({ error: message });
      } else {
        res.end();
      }
    }
  });

  app.post('/api/fetch-page', async (req, res) => {
    try {
      const { url } = req.body as { url?: string };
      if (!url) {
        res.status(400).json({ error: 'URL requise.' });
        return;
      }
      const parsed = normalizeBaseUrl(url);
      if (
        parsed.hostname === 'localhost' ||
        parsed.hostname === '127.0.0.1' ||
        parsed.hostname === '0.0.0.0'
      ) {
        res.status(400).json({ error: 'Les adresses locales ne peuvent pas être extraites via cet outil.' });
        return;
      }

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const response = await fetch(parsed.toString(), {
        headers: {
          'User-Agent': 'Lectora-Reader/1.0',
          Accept: 'text/html,application/xhtml+xml,text/plain',
        },
        signal: controller.signal,
      }).finally(() => clearTimeout(timeout));

      if (!response.ok) {
        res.status(response.status).json({ error: `Impossible de charger la page (HTTP ${response.status}).` });
        return;
      }

      const contentType = response.headers.get('content-type') || '';
      const raw = await response.text();
      if (contentType.includes('text/plain')) {
        res.json({ title: parsed.hostname, content: raw.slice(0, 24000), url: parsed.toString() });
        return;
      }

      const extracted = extractReadableTextFromHtml(raw, parsed.toString());
      res.json({
        title: extracted.title,
        content: extracted.content,
        url: parsed.toString(),
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Erreur lors du chargement de la page.';
      res.status(502).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Lectora server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
