import type { PDFPageProxy } from 'pdfjs-dist';
import type { TextItem } from 'pdfjs-dist/types/src/display/api';
import type { Worker as OcrWorker } from 'tesseract.js';
import { assemblePages, cleanPage } from './document-text';
import { MAX_PDF_PAGES, MAX_SOURCE } from './study';
import { chooseBeforeReading, PDF_CHUNK, PDF_READ_BUDGET, readBlock, validatePdfSize, type PdfRange } from './pdf-parts';

export type ImportProgress = { label: string; percent: number };
type Options = {
  signal: AbortSignal;
  range?: PdfRange;
  onPages: (count: number) => void;
  onProgress: (progress: ImportProgress) => void;
};

class DocumentError extends Error {}

function getLines(items: Awaited<ReturnType<PDFPageProxy['getTextContent']>>['items']) {
  let text = '';
  let previous: TextItem | undefined;
  for (const item of items) {
    if (!('str' in item)) continue;
    if (previous && item.str && !/\s$/u.test(text) && !/^\s/u.test(item.str)) {
      const height = Math.max(1, Math.abs(item.height), Math.abs(previous.height));
      const y = Math.abs(item.transform[5] - previous.transform[5]);
      const gap = item.transform[4] - previous.transform[4] - previous.width;
      if (y > height * 0.75) text += '\n';
      else if (gap > height * 0.12) text += ' ';
    }
    text += item.str;
    if (item.hasEOL) text += '\n';
    if (item.str || item.hasEOL) previous = item.hasEOL ? undefined : item;
  }
  return cleanPage(text);
}

/** Terminating a Tesseract worker stops computation but doesn't settle pending jobs. */
function cancellable<T>(promise: Promise<T>, signal: AbortSignal) {
  return new Promise<T>((resolve, reject) => {
    const abort = () => reject(signal.reason);
    if (signal.aborted) abort();
    else signal.addEventListener('abort', abort, { once: true });
    promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort));
  });
}

async function startOcr(signal: AbortSignal, report: (fraction: number) => void) {
  const tesseract = (await import('tesseract.js')).default;
  signal.throwIfAborted();
  const worker = await tesseract.createWorker(['rus', 'eng'], tesseract.OEM.LSTM_ONLY, {
    workerPath: '/api/reader/worker.min.js',
    workerBlobURL: false,
    corePath: '/api/reader', langPath: '/ocr', gzip: true,
    cachePath: 'kratko-fast-v1',
    logger: event => {
      if (!signal.aborted && event.status === 'recognizing text') report(event.progress);
    },
    // Job failures are handled in the calling importer, not on the global window.
    errorHandler: () => {},
  });
  if (signal.aborted) { await worker.terminate(); signal.throwIfAborted(); }
  return worker;
}

async function recognizePage(page: PDFPageProxy, worker: OcrWorker, signal: AbortSignal) {
  const base = page.getViewport({ scale: 1 });
  // Limit the live raster to a single page of at most four megapixels, also on phones.
  const scale = Math.min(4, 2450 / Math.max(base.width, base.height), Math.sqrt(4_000_000 / (base.width * base.height)));
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.ceil(viewport.width));
  canvas.height = Math.max(1, Math.ceil(viewport.height));
  try {
    await cancellable(page.render({ canvas, viewport, background: '#ffffff' }).promise, signal);
    signal.throwIfAborted();
    const result = await cancellable(worker.recognize(canvas), signal);
    return result.data.confidence >= 28 ? cleanPage(result.data.text) : '';
  } finally { canvas.width = canvas.height = 0; }
}

// PDF.js is loaded only when a file is chosen. Give its worker an on-demand
// transport, not an ArrayBuffer containing hundreds of megabytes of scans.
function openSection(pdf: typeof import('pdfjs-dist/legacy/build/pdf.mjs'), file: File, failure: AbortController) {
  const assets = `${window.location.origin}/api/reader/`;
  pdf.GlobalWorkerOptions.workerSrc = `${assets}pdf.worker.min.mjs?v=${pdf.version}`;
  const transport = new pdf.PDFDataRangeTransport(file.size, null);
  let stopped = false;
  let requested = 0;
  transport.abort = () => { stopped = true; };
  transport.requestDataRange = (begin, end) => {
    if (stopped) return;
    requested += end - begin;
    void readBlock(file, begin, end).then(data => {
      if (!stopped) transport.onDataRange(begin, data);
    }).catch(reason => {
      if (!stopped) failure.abort(new DocumentError(reason instanceof Error && !(reason instanceof DOMException)
        ? reason.message : 'Не удалось прочитать часть PDF. Убедись, что файл доступен, и выбери его заново.'));
    });
  };
  const task = pdf.getDocument({
    range: transport, rangeChunkSize: PDF_CHUNK, disableAutoFetch: true, disableStream: true,
    cMapUrl: assets, cMapPacked: true, wasmUrl: assets, standardFontDataUrl: assets,
    iccUrl: assets, maxImageSize: 40_000_000, canvasMaxAreaInBytes: 32 * 1024 ** 2,
    disableWorkerRendering: true, enableXfa: false, verbosity: 0,
  });
  let closing: Promise<void> | undefined;
  return {
    ready: task.promise,
    readBudgetUsed: () => requested >= PDF_READ_BUDGET,
    close() {
      stopped = true;
      return closing ??= task.destroy().catch(() => {});
    },
  };
}

export async function readPdf(file: File, { signal: cancelled, range, onProgress, onPages }: Options) {
  validatePdfSize(file.size);
  if (!(await file.slice(0, 1024).text()).includes('%PDF-')) {
    throw new Error('Это не PDF или файл повреждён. Выбери другой документ.');
  }
  const pdf = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const failure = new AbortController();
  const signal = AbortSignal.any([cancelled, failure.signal]);
  signal.throwIfAborted();
  let section = openSection(pdf, file, failure);
  let worker: OcrWorker | undefined;
  const close = () => {
    if (worker) void worker.terminate().catch(() => {});
    worker = undefined;
    return section.close();
  };
  signal.addEventListener('abort', close, { once: true });
  try {
    let document = await cancellable(section.ready, signal);
    const count = document.numPages;
    onPages(count);
    if (!range && chooseBeforeReading(file.size, count)) return { kind: 'choose' as const, count };
    const { first, last } = range ?? { first: 1, last: count };
    if (!Number.isInteger(first) || !Number.isInteger(last) || first < 1 || last < first || last > count) {
      throw new DocumentError(`Укажи страницы с 1 по ${count}.`);
    }
    const length = last - first + 1;
    if (length > MAX_PDF_PAGES) throw new DocumentError(`В файле ${count} стр. Выбери до ${MAX_PDF_PAGES} страниц для одного конспекта.`);
    const extracted: { text: string; number: number }[] = [];
    let textLength = 0;
    let scanned = 0;
    let lastRead = last;
    let currentPage = first;
    const progress = (stage: string, fraction = 0) => onProgress({
      label: `${stage} · стр. ${currentPage} из ${count}`,
      percent: Math.round(100 * (currentPage - first + Math.min(1, fraction)) / length),
    });
    for (; currentPage <= last; currentPage++) {
      signal.throwIfAborted();
      progress('Читаю PDF');
      // The PDF.js worker caches every fetched range. Reopen between pages to
      // release old image data, retaining just the text and one OCR worker.
      if (currentPage > first && section.readBudgetUsed()) {
        await section.close();
        signal.throwIfAborted();
        section = openSection(pdf, file, failure);
        document = await cancellable(section.ready, signal);
      }
      const page = await cancellable(document.getPage(currentPage), signal);
      try {
        let text = '';
        try { text = getLines((await cancellable(page.getTextContent(), signal)).items); } catch { signal.throwIfAborted(); }
        const letters = text.match(/\p{L}/gu)?.length ?? 0;
        const badEncoding = (text.match(/[\ufffd\ue000-\uf8ff]/gu)?.length ?? 0) > Math.max(1, letters / 8);
        let scan = !letters || badEncoding;
        // Many scan apps also add a small, selectable header or footer over a bitmap.
        if (!scan && letters < 55) {
          const ops = (await cancellable(page.getOperatorList(), signal)).fnArray;
          scan = ops.includes(pdf.OPS.paintImageXObject) || ops.includes(pdf.OPS.paintInlineImageXObject);
        }
        let usedOcr = false;
        if (scan) {
          try {
            signal.throwIfAborted();
            if (!worker) {
              progress('Подготавливаю распознавание');
              worker = await cancellable(startOcr(signal, value => progress('Распознаю скан', value)), signal);
            }
            progress('Распознаю скан');
            const recognized = await recognizePage(page, worker, signal);
            if (badEncoding || recognized.length > text.length) { text = recognized; usedOcr = true; }
          } catch {
            signal.throwIfAborted();
            throw new DocumentError(`Не удалось распознать страницу ${currentPage}. Попробуй ещё раз или выбери другой диапазон.`);
          }
        }
        if (!/\p{L}/u.test(text)) continue;
        textLength += text.length + (extracted.length ? 2 : 0);
        if (textLength > MAX_SOURCE) {
          if (!extracted.length) throw new DocumentError(`На странице ${currentPage} больше 60 000 символов. Скопируй нужный отрывок в поле текста.`);
          lastRead = currentPage - 1;
          break;
        }
        if (usedOcr) scanned++;
        extracted.push({ text, number: currentPage });
      } finally { page.cleanup(); }
    }
    if (!extracted.length) throw new DocumentError('Не найден читаемый текст. Выбери PDF с текстом или чёткий скан печатных страниц.');
    return {
      kind: 'text' as const, ...assemblePages(extracted), scanned, skipped: lastRead - first + 1 - extracted.length,
      first, last: lastRead, count, limited: lastRead < last,
    };
  } catch (error) {
    signal.throwIfAborted();
    if (error instanceof DocumentError) throw error;
    if (error instanceof Error && error.name === 'PasswordException') throw new Error('Этот PDF защищён паролем. Выбери доступную копию без пароля.');
    throw new Error('Не удалось прочитать PDF. Проверь, что файл открывается, или выбери другой документ.');
  } finally {
    signal.removeEventListener('abort', close);
    await close();
  }
}
