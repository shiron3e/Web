import { MAX_PDF_MB, MAX_PDF_PAGES } from './study';

export type PdfRange = { first: number; last: number };
export type PdfPart = { file: File; count: number; range: PdfRange };
export type PdfContinuation = PdfPart & { noteId: string };
export const MB = 1024 * 1024;
// A flat page tree can require fetching a small header beside every scan just
// to count pages. Keep those reads small. PDF.js groups contiguous image reads.
export const PDF_CHUNK = 4096;
const indexCache = new WeakMap<Blob, Map<number, Uint8Array>>();
const CACHE_BLOCKS = 4 * MB / PDF_CHUNK;
export const PDF_READ_BUDGET = 64 * MB;

export function validatePdfSize(size: number) {
  if (size > MAX_PDF_MB * MB) throw new Error(`Этот PDF больше ${MAX_PDF_MB} МБ. Сохрани нужную главу отдельным файлом.`);
  if (!size) throw new Error('В этом PDF нет данных. Выбери другой файл.');
}

export function chooseBeforeReading(size: number, count: number) {
  return count > MAX_PDF_PAGES || (count > 1 && size >= 30 * MB);
}

export function suggestPart(count: number, after = 0, length = 10): PdfRange {
  return { first: after + 1, last: Math.min(count, after + Math.min(length, MAX_PDF_PAGES)) };
}

export function rangeLabel({ first, last }: PdfRange) {
  return first === last ? String(first) : `${first}–${last}`;
}

export function partTitle(name: string, part: PdfRange, total: number) {
  const suffix = part.first === 1 && part.last === total ? '' : ` · стр. ${rangeLabel(part)}`;
  return `${name.slice(0, 90 - suffix.length).trimEnd()}${suffix}`;
}

// PDF.js asks for aligned chunks and can coalesce neighbouring reads. Its range
// reader accepts one response per request; a damaged cross-reference table may
// trigger a whole-file recovery request, which is unsafe on a large scan.
export async function readBlock(file: Blob, begin: number, end: number) {
  if (begin < 0 || end > file.size || begin >= end) throw new Error('Не удалось найти страницу в PDF.');
  if (end - begin > 2 * PDF_READ_BUDGET) {
    throw new Error('Этот PDF нельзя прочитать по частям. Попробуй пересохранить его или экспортировать нужную главу.');
  }
  // Reuse a bounded set of small reads across page selections. PDF.js transfers
  // the returned buffer to its worker, so never pass it our only cached copy.
  let blocks = indexCache.get(file);
  const cacheable = file.size >= 30 * MB && end - begin === PDF_CHUNK;
  if (cacheable) {
    const hit = blocks?.get(begin);
    if (hit) return hit.slice();
    if (!blocks) indexCache.set(file, blocks = new Map());
  }
  const data = await file.slice(begin, end).arrayBuffer();
  if (data.byteLength !== end - begin) throw new Error('Размер файла изменился. Выбери документ заново.');
  const result = new Uint8Array(data);
  if (cacheable && blocks && blocks.size < CACHE_BLOCKS) blocks.set(begin, result.slice());
  return result;
}
