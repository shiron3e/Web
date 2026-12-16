import { MAX_PDF_PAGES, type PdfPage } from './study';

/** Reconstruct paragraphs from the hard line breaks of a printed page. */
export function cleanPage(value: string): string {
  const lines = value.normalize('NFC').replace(/[\u0000-\u0008\u000b-\u001f\u200b\ufeff]/gu, '').replace(/\u00ad\n/gu, '-\n').replace(/\u00ad/gu, '')
    .split('\n').map(line => line.replace(/\s+/gu, ' ').trim());
  const pageNum = /^(?:стр(?:аница)?\.?\s*)?[—–-]?\s*\d{1,4}(?:\s*(?:\/|из)\s*\d+)?\s*[—–-]?$/iu;
  const first = lines.findIndex(line => !!line);
  let last = lines.length - 1;
  while (last >= 0 && !lines[last]) last--;
  if (first !== -1 && pageNum.test(lines[first])) lines[first] = '';
  if (last !== -1 && pageNum.test(lines[last])) lines[last] = '';
  const blocks: string[] = [];
  let prev = '';
  for (const line of lines) {
    if (!line) { prev = ''; continue; }
    const item = /^(?:[•●▪–—-]|\d{1,3}[.)])\s/u.test(line);
    const heading = /^\p{Lu}[\p{Lu}\s\d-]{3,}$/u.test(line);
    const hyphen = /\p{L}[-‐]$/u.test(prev) && /^\p{Ll}/u.test(line);
    const continuation = /^\p{Ll}/u.test(line) || (prev.length >= 48 && !/[.!?:;»]$/u.test(prev));
    if (hyphen) blocks[blocks.length - 1] = blocks.at(-1)!.slice(0, -1) + line;
    else if (prev && continuation && !item && !heading && !/[:;]$/u.test(prev)) blocks[blocks.length - 1] += ` ${line}`;
    else blocks.push(line);
    prev = line;
  }
  return blocks.join('\n').trim();
}

/** Only offsets are stored, never a second copy of the document. */
export function assemblePages(extracted: { number: number; text: string }[]) {
  const pages: PdfPage[] = [];
  let text = '';
  for (const page of extracted) {
    const content = page.text.trim();
    if (!content) continue;
    if (text) text += '\n\n';
    pages.push({ number: page.number, start: text.length });
    text += content;
  }
  return { text, pages };
}

export function validPageMap(text: string, pages: unknown): pages is PdfPage[] {
  if (!Array.isArray(pages) || !pages.length || pages.length > MAX_PDF_PAGES) return false;
  return pages.every((page, i) => page && Number.isSafeInteger(page.number) && page.number > 0 &&
    Number.isInteger(page.start) && page.start < text.length && (i === 0 ? page.start === 0 :
      page.number > pages[i - 1].number && page.start > pages[i - 1].start + 2 && text.slice(page.start - 2, page.start) === '\n\n'));
}

/** Allow corrections to OCR text without losing the original page numbers.
 * When an edit removes page boundaries, prefer dropping the references to guessing. */
export function adjustPages(pages: PdfPage[] | undefined, before: string, after: string) {
  if (!pages?.length || !after) return undefined;
  if (before === after) return pages;
  let left = 0;
  while (left < Math.min(before.length, after.length) && before[left] === after[left]) left++;
  let end = before.length;
  const difference = after.length - before.length;
  while (end > left && end + difference > left && before[end - 1] === after[end + difference - 1]) end--;
  if (pages.some(p => p.start > left && p.start < end)) return undefined;
  const adjusted = pages.map(p => p.start > left ? { ...p, start: p.start + difference } : p);
  return validPageMap(after, adjusted) ? adjusted : undefined;
}

export function citationPage(text: string, pages: PdfPage[] | undefined, quote: string) {
  if (!pages?.length || !quote) return undefined;
  const start = text.indexOf(quote);
  if (start === -1) return undefined;
  const page = pages.find((p, i) => start >= p.start && start + quote.length <= (pages[i + 1]?.start ?? text.length));
  return page?.number;
}
