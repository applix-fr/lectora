import React from 'react';

function renderInline(text: string): React.ReactNode[] {
  const tokens: React.ReactNode[] = [];
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(text.slice(lastIndex, match.index));
    }
    const raw = match[0];
    if (raw.startsWith('**') && raw.endsWith('**')) {
      tokens.push(
        <strong key={keyIdx++} className="font-semibold text-zinc-950 dark:text-zinc-50">
          {raw.slice(2, -2)}
        </strong>
      );
    } else if (raw.startsWith('`') && raw.endsWith('`')) {
      tokens.push(
        <code
          key={keyIdx++}
          className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[0.85em] text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200"
        >
          {raw.slice(1, -1)}
        </code>
      );
    } else if (raw.startsWith('*') && raw.endsWith('*')) {
      tokens.push(
        <em key={keyIdx++} className="italic">
          {raw.slice(1, -1)}
        </em>
      );
    }
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    tokens.push(text.slice(lastIndex));
  }
  return tokens;
}

export function SimpleMarkdown({ content }: { content: string }) {
  const lines = content.split('\n');
  const blocks: React.ReactNode[] = [];
  let listItems: string[] = [];
  let orderedList = false;
  let blockKey = 0;

  const flushList = () => {
    if (listItems.length === 0) return;
    if (orderedList) {
      blocks.push(
        <ol key={blockKey++} className="my-2.5 list-decimal space-y-1.5 pl-5 text-[14px] leading-relaxed text-zinc-700 dark:text-zinc-300">
          {listItems.map((item, idx) => (
            <li key={idx}>{renderInline(item)}</li>
          ))}
        </ol>
      );
    } else {
      blocks.push(
        <ul key={blockKey++} className="my-2.5 list-disc space-y-1.5 pl-5 text-[14px] leading-relaxed text-zinc-700 dark:text-zinc-300">
          {listItems.map((item, idx) => (
            <li key={idx}>{renderInline(item)}</li>
          ))}
        </ul>
      );
    }
    listItems = [];
  };

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();
    const trimmed = line.trim();

    if (!trimmed) {
      flushList();
      continue;
    }

    const bulletMatch = trimmed.match(/^[-*•]\s+(.*)$/);
    const orderedMatch = trimmed.match(/^\d+\.\s+(.*)$/);

    if (bulletMatch) {
      if (listItems.length > 0 && orderedList) flushList();
      orderedList = false;
      listItems.push(bulletMatch[1]);
      continue;
    }

    if (orderedMatch) {
      if (listItems.length > 0 && !orderedList) flushList();
      orderedList = true;
      listItems.push(orderedMatch[1]);
      continue;
    }

    flushList();

    if (trimmed.startsWith('### ')) {
      blocks.push(
        <h4 key={blockKey++} className="mt-4 mb-1.5 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
          {renderInline(trimmed.slice(4))}
        </h4>
      );
    } else if (trimmed.startsWith('## ')) {
      blocks.push(
        <h3 key={blockKey++} className="mt-4 mb-1.5 font-editorial text-base font-semibold text-zinc-950 dark:text-zinc-50">
          {renderInline(trimmed.slice(3))}
        </h3>
      );
    } else if (trimmed.startsWith('# ')) {
      blocks.push(
        <h2 key={blockKey++} className="mt-4 mb-2 font-editorial text-lg font-semibold text-zinc-950 dark:text-zinc-50">
          {renderInline(trimmed.slice(2))}
        </h2>
      );
    } else {
      blocks.push(
        <p key={blockKey++} className="my-2 text-[14px] leading-[1.65] text-zinc-700 dark:text-zinc-300">
          {renderInline(trimmed)}
        </p>
      );
    }
  }

  flushList();

  return <div className="space-y-0.5">{blocks}</div>;
}
