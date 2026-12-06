import type { MarkdownDocument } from './types.js';

function slugify(text: string): string {
  return text.toLowerCase().replace(/`/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function inlineLinks(line: string): Array<{ text: string; href: string }> {
  const links = [];
  const opening = /\[([^\]]+)]\(/g;
  for (let match = opening.exec(line); match; match = opening.exec(line)) {
    let depth = 1;
    let cursor = opening.lastIndex;
    let quote = '';
    for (; cursor < line.length && depth > 0; cursor += 1) {
      const character = line[cursor] ?? '';
      if ((character === '"' || character === "'") && line[cursor - 1] !== '\\') {
        quote = quote === character ? '' : quote || character;
      } else if (!quote && character === '(') {
        depth += 1;
      } else if (!quote && character === ')') {
        depth -= 1;
      }
    }
    if (depth !== 0) continue;
    const body = line.slice(opening.lastIndex, cursor - 1).trim();
    const title = body.match(/\s+(?:"[^"]*"|'[^']*')\s*$/);
    const rawHref = body.slice(0, title?.index ?? body.length).trim();
    const href = rawHref.startsWith('<') && rawHref.endsWith('>')
      ? rawHref.slice(1, -1)
      : rawHref;
    if (href) links.push({ text: match[1] ?? '', href });
    opening.lastIndex = cursor;
  }
  return links;
}

export function parseMarkdown(path: string, content: string): MarkdownDocument {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const headings = [];
  const codeFences = [];
  const checklistItems = [];
  const links = [];
  const variables = new Map<string, number[]>();
  const todos = [];
  let fenceIndent = 0;
  let fence: { language: string; marker: '`' | '~'; length: number; startLine: number; body: string[] } | undefined;

  for (let index = 0; index < lines.length; index += 1) {
    const lineNo = index + 1;
    const line = lines[index] ?? '';
    const fenceMatch = line.match(/^( *)(`{3,}|~{3,})(.*)$/);
    const indent = fenceMatch?.[1]?.length ?? 0;
    const delimiter = fenceMatch?.[2] ?? '';
    const info = fenceMatch?.[3]?.trim() ?? '';
    if (fence) {
      const closingMatch = line.match(/^( *)(`+|~+)[ \t]*$/);
      const closingDelimiter = closingMatch?.[2] ?? '';
      if (closingMatch && (closingMatch[1]?.length ?? 0) <= fenceIndent && closingDelimiter.startsWith(fence.marker) && closingDelimiter.length >= fence.length) {
        codeFences.push({ language: fence.language, content: fence.body.join('\n'), startLine: fence.startLine, endLine: lineNo });
        fence = undefined;
        continue;
      }
      fence.body.push(line);
      continue;
    }
    if (fenceMatch && indent <= 3) {
      if (delimiter.startsWith('`') && info.includes('`')) continue;
      fence = {
        language: info.split(/\s+/, 1)[0] ?? '',
        marker: delimiter[0] as '`' | '~',
        length: delimiter.length,
        startLine: lineNo,
        body: []
      };
      fenceIndent = indent;
      continue;
    }

    const heading = line.match(/^(#{1,6})\s+(.+?)\s*#*\s*$/);
    if (heading) {
      const text = heading[2] ?? '';
      headings.push({ level: (heading[1] ?? '').length, text, slug: slugify(text), line: lineNo });
    }

    const checklist = line.match(/^\s*[-*]\s+\[([ xX])]\s+(.+)$/);
    if (checklist) checklistItems.push({ checked: (checklist[1] ?? '').toLowerCase() === 'x', text: checklist[2] ?? '', line: lineNo });

    for (const link of inlineLinks(line)) {
      links.push({ ...link, line: lineNo });
    }

    for (const match of line.matchAll(/\{\{\s*([A-Z][A-Z0-9_]*)\s*}}|\$\{\s*([A-Z][A-Z0-9_]*)\s*}/g)) {
      const name = match[1] ?? match[2];
      if (!name) continue;
      variables.set(name, [...(variables.get(name) ?? []), lineNo]);
    }

    if (/\b(TODO|TBD|FIXME)\b/i.test(line)) todos.push({ text: line.trim(), line: lineNo });
  }

  if (fence) codeFences.push({ language: fence.language, content: fence.body.join('\n'), startLine: fence.startLine, endLine: lines.length });

  return { path, content, lines, headings, codeFences, checklistItems, links, variables, todos };
}

export function hasHeading(doc: MarkdownDocument, candidates: string[]): boolean {
  const wanted = new Set(candidates.map(slugify));
  return doc.headings.some((heading) => wanted.has(heading.slug));
}

export function firstHeadingLine(doc: MarkdownDocument, candidates: string[]): number {
  const wanted = new Set(candidates.map(slugify));
  return doc.headings.find((heading) => wanted.has(heading.slug))?.line ?? 1;
}

export function sectionText(doc: MarkdownDocument, candidate: string): string | undefined {
  const slug = slugify(candidate);
  const headingIndex = doc.headings.findIndex((heading) => heading.slug === slug);
  const heading = doc.headings[headingIndex];
  if (!heading) return undefined;
  const next = doc.headings.slice(headingIndex + 1).find((item) => item.level <= heading.level);
  return doc.lines.slice(heading.line, (next?.line ?? doc.lines.length + 1) - 1).join('\n').trim();
}
