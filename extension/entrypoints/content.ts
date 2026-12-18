export interface ExtractedPagePayload {
  title: string;
  url: string;
  domain: string;
  content: string;
  selection: string;
  wordCount: number;
}

function extractReadablePage(): ExtractedPagePayload {
  const selection = window.getSelection()?.toString().trim() ?? '';
  const root =
    document.querySelector('article') ??
    document.querySelector('main') ??
    document.body;

  const clone = root.cloneNode(true) as HTMLElement;
  clone
    .querySelectorAll('script, style, noscript, svg, nav, footer, header, aside, iframe')
    .forEach((el) => el.remove());

  const rawText = (clone.innerText || clone.textContent || '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  const content = rawText.slice(0, 24000);
  const wordCount = content ? content.split(/\s+/).length : 0;

  return {
    title: document.title || window.location.hostname,
    url: window.location.href,
    domain: window.location.hostname,
    content,
    selection,
    wordCount,
  };
}

export interface DomBlock {
  id: string;
  text: string;
}

function collectDomBlocks(): DomBlock[] {
  const root =
    document.querySelector('article') ??
    document.querySelector('main') ??
    document.body;

  const candidates = root.querySelectorAll('h1, h2, h3, h4, p, li, blockquote, figcaption');
  const blocks: DomBlock[] = [];
  let counter = 0;

  candidates.forEach((el) => {
    if (el.closest('nav, footer, header, aside, script, style, code, pre')) return;
    if (el.querySelector('p, h1, h2, h3, h4, blockquote')) return;
    const raw = (el.textContent ?? '').trim();
    if (raw.length < 3) return;

    const id = el.getAttribute('data-lectora-id') || `lectora-${counter++}`;
    el.setAttribute('data-lectora-id', id);
    if (!el.hasAttribute('data-lectora-original')) {
      el.setAttribute('data-lectora-original', raw);
    }
    blocks.push({ id, text: el.getAttribute('data-lectora-original') || raw });
  });

  return blocks.slice(0, 60);
}

function applyDomBlock(id: string, translatedText: string): boolean {
  const el = document.querySelector(`[data-lectora-id="${id}"]`);
  if (!el) return false;
  el.textContent = translatedText;
  return true;
}

function restoreDomOriginal(): number {
  let restored = 0;
  document.querySelectorAll('[data-lectora-original]').forEach((el) => {
    const orig = el.getAttribute('data-lectora-original');
    if (orig !== null) {
      el.textContent = orig;
      restored += 1;
    }
  });
  return restored;
}

export default defineContentScript({
  matches: ['<all_urls>'],
  main() {
    browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (message?.type === 'EXTRACT_PAGE_CONTEXT') {
        sendResponse(extractReadablePage());
      } else if (message?.type === 'COLLECT_DOM_BLOCKS') {
        sendResponse({ blocks: collectDomBlocks() });
      } else if (message?.type === 'APPLY_DOM_BLOCK') {
        sendResponse({ ok: applyDomBlock(message.id, message.text) });
      } else if (message?.type === 'RESTORE_DOM_ORIGINAL') {
        sendResponse({ restored: restoreDomOriginal() });
      }
      return false;
    });
  },
});
