import type { DomBlockItem, ExtractedPage } from './types';

export async function getActiveTabId(): Promise<number> {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) {
    throw new Error('Aucun onglet web actif détecté.');
  }
  return tab.id;
}

export async function extractActiveTabPage(): Promise<ExtractedPage> {
  const tabId = await getActiveTabId();
  const results = await browser.scripting.executeScript({
    target: { tabId },
    func: (): ExtractedPage => {
      const selection = window.getSelection()?.toString().trim() ?? '';
      const root =
        document.querySelector('article') ||
        document.querySelector('main') ||
        document.body;
      const clone = root.cloneNode(true) as HTMLElement;
      clone
        .querySelectorAll('script, style, nav, footer, aside, noscript, svg')
        .forEach((el) => el.remove());

      const rawText = (clone.innerText || clone.textContent || '')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
      const content = rawText.slice(0, 24000);
      const wordCount = content ? content.split(/\s+/).length : 0;

      return {
        title: document.title || location.hostname,
        url: location.href,
        domain: location.hostname,
        selection,
        content,
        wordCount,
      };
    },
  });

  const payload = results[0]?.result;
  if (!payload) {
    throw new Error('Impossible d’extraire le contenu de cet onglet (page protégée).');
  }
  return payload;
}

export async function collectActiveTabDomBlocks(tabId: number): Promise<DomBlockItem[]> {
  const results = await browser.scripting.executeScript({
    target: { tabId },
    func: (): DomBlockItem[] => {
      const root =
        document.querySelector('article') ||
        document.querySelector('main') ||
        document.body;

      const candidates = Array.from(
        root.querySelectorAll<HTMLElement>(
          'h1, h2, h3, h4, p, li, blockquote, td, th, figcaption, caption, dt, dd'
        )
      );

      const blocks: DomBlockItem[] = [];
      for (const el of candidates) {
        if (el.closest('nav, footer, aside, script, style, code, pre, noscript, [data-lectora-skip]')) {
          continue;
        }
        const hasChildBlock = el.querySelector(
          'p, h1, h2, h3, h4, li, blockquote, ul, ol, pre, table'
        );
        if (hasChildBlock) continue;

        const original = el.dataset.lectoraOrigText ?? (el.innerText || '').trim();
        if (original.length < 3) continue;

        if (!el.dataset.lectoraOrigText) {
          el.dataset.lectoraOrigText = el.textContent ?? original;
        }
        const index = blocks.length;
        el.dataset.lectoraId = String(index);
        blocks.push({ index, text: original });

        if (blocks.length >= 140) break;
      }
      return blocks;
    },
  });

  return results[0]?.result ?? [];
}

export async function applyActiveTabDomBlocks(
  tabId: number,
  updates: Array<{ index: number; text: string }>
): Promise<void> {
  await browser.scripting.executeScript({
    target: { tabId },
    args: [updates],
    func: (items: Array<{ index: number; text: string }>) => {
      for (const item of items) {
        const el = document.querySelector<HTMLElement>(`[data-lectora-id="${item.index}"]`);
        if (el && item.text.trim()) {
          el.textContent = item.text.trim();
        }
      }
    },
  });
}

export async function restoreActiveTabDomOriginal(tabId: number): Promise<number> {
  const results = await browser.scripting.executeScript({
    target: { tabId },
    func: (): number => {
      const nodes = document.querySelectorAll<HTMLElement>('[data-lectora-orig-text]');
      let restored = 0;
      nodes.forEach((el) => {
        if (el.dataset.lectoraOrigText !== undefined) {
          el.textContent = el.dataset.lectoraOrigText;
          delete el.dataset.lectoraOrigText;
          delete el.dataset.lectoraId;
          restored += 1;
        }
      });
      return restored;
    },
  });
  return results[0]?.result ?? 0;
}
