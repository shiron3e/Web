'use client';

import { useEffect, useRef, useState } from 'react';
import { AlertCircle, ArrowRight, Check, ChevronDown, CloudUpload, FileCheck2, FileText, RefreshCw, X } from 'lucide-react';
import { MAX_PDF_MB, MAX_PDF_PAGES, MAX_SOURCE, type PdfPage } from '@/lib/study';
import { MB, partTitle, rangeLabel, suggestPart, type PdfPart, type PdfRange } from '@/lib/pdf-parts';
import { readPdf, type ImportProgress } from '@/lib/read-pdf';
import { messageFor, Spinner } from './ui';

type Loaded = { file: File; detail: string; notice?: string; count: number; range?: PdfRange };
type Props = {
  disabled: boolean;
  initialPart?: PdfPart;
  onReading: (reading: boolean) => void;
  onChoosing: (choosing: boolean) => void;
  onImport: (text: string, title: string, pages?: PdfPage[], part?: PdfPart) => void;
};

function pendingFile(file: File, count: number): Loaded {
  const size = file.size >= MB ? `${(file.size / MB).toLocaleString('ru-RU', { maximumFractionDigits: 1 })} МБ` : `${Math.ceil(file.size / 1024)} КБ`;
  return { file, count, detail: `PDF · ${size} · ${count} стр.` };
}

async function readPlainText(file: File) {
  if (!/\.(?:txt|md|markdown)$/i.test(file.name)) throw new Error('Выбери файл PDF, TXT или MD.');
  if (file.size > MAX_SOURCE * 4) throw new Error('Файл слишком большой. Максимум — 60 000 символов.');
  const text = (await file.text()).trim();
  if (!text || /[\u0000\ufffd]/u.test(text)) throw new Error('Не удалось прочитать текст. Сохрани файл в кодировке UTF-8.');
  if (text.length > MAX_SOURCE) throw new Error('Сократи текст до 60 000 символов.');
  return text;
}

export function DocumentImport({ disabled, initialPart, onReading, onChoosing, onImport }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const controller = useRef<AbortController | null>(null);
  const [dragging, setDragging] = useState(false);
  const [progress, setProgress] = useState<ImportProgress | null>(null);
  const [loaded, setLoaded] = useState<Loaded | null>(() => initialPart ? pendingFile(initialPart.file, initialPart.count) : null);
  const [range, setRange] = useState<PdfRange | null>(initialPart?.range ?? null);
  const [error, setError] = useState('');
  const pending = !!loaded?.count && !loaded.range;

  useEffect(() => () => { controller.current?.abort(); }, []);
  function cancel() {
    controller.current?.abort();
    controller.current = null;
    setProgress(null);
    onReading(false);
  }

  function choose(file: File, count: number, suggested?: PdfRange) {
    setLoaded(pendingFile(file, count));
    setRange(suggested ?? suggestPart(count));
    onChoosing(true);
  }

  async function upload(file?: File, selection?: PdfRange) {
    if (!file || disabled || controller.current) return;
    const job = new AbortController();
    controller.current = job;
    onReading(true);
    setProgress({ label: 'Открываю файл…', percent: 0 });
    setError('');
    const title = file.name.replace(/\.[^.]+$/, '').slice(0, 90);
    let count = 0;
    try {
      if (/\.pdf$/i.test(file.name) || file.type === 'application/pdf') {
        const result = await readPdf(file, {
          signal: job.signal, range: selection, onPages: n => { count = n; },
          onProgress: value => { if (!job.signal.aborted) setProgress(value); },
        });
        job.signal.throwIfAborted();
        if (result.kind === 'choose') {
          choose(file, count);
          return;
        }
        const { first, last, pages, text, scanned, skipped, limited } = result;
        const actual = { first, last };
        const notice = [
          limited ? `В 60 000 символов поместились стр. ${rangeLabel(actual)}. После сохранения можно продолжить со стр. ${last + 1}.` : '',
          scanned ? 'Проверь распознанный текст перед сохранением.' : '',
          skipped ? `Без читаемого текста: ${skipped} стр.` : '',
        ].filter(Boolean).join(' ');
        setLoaded({ file, count, range: actual, detail: `PDF · стр. ${rangeLabel(actual)} из ${count}`, notice });
        onImport(text, partTitle(title, actual, count), pages, { file, count, range: actual });
      } else {
        const text = await readPlainText(file);
        job.signal.throwIfAborted();
        setLoaded({ file, count: 0, detail: 'Текст загружен' });
        onImport(text, title);
      }
      setRange(null);
      onChoosing(false);
    } catch (err) {
      if (job.signal.aborted) return;
      setError(err instanceof TypeError ? 'Не удалось загрузить обработчик файла. Проверь соединение и повтори.' : messageFor(err));
      if (count > 1) {
        if (loaded?.file !== file) choose(file, count, selection);
        else setRange(selection ?? suggestPart(count));
      }
    } finally {
      if (controller.current === job) {
        controller.current = null;
        setProgress(null);
        onReading(false);
      }
    }
  }

  function applyRange() {
    if (!loaded || !range) return;
    if (!Number.isInteger(range.first) || !Number.isInteger(range.last) || range.first < 1 || range.last > loaded.count || range.last < range.first) {
      setError(`Укажи начальную и конечную страницы в пределах 1–${loaded.count}.`);
    } else if (range.last - range.first + 1 > MAX_PDF_PAGES) {
      setError(`За один раз можно загрузить до ${MAX_PDF_PAGES} страниц.`);
    } else void upload(loaded.file, range);
  }

  return <div className="document-import" onDragOver={e => { e.preventDefault(); if (!disabled && !progress) setDragging(true); }}
    onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false); }}
    onDrop={e => { e.preventDefault(); setDragging(false); void upload(e.dataTransfer.files[0]); }}>
    <input hidden ref={input} type="file" accept=".pdf,application/pdf,.txt,.md,.markdown,text/plain,text/markdown" disabled={disabled || !!progress}
      onChange={e => { const selected = e.currentTarget.files?.[0]; e.currentTarget.value = ''; void upload(selected); }} />
    {progress ? <div className="file-zone processing" aria-busy="true">
      <span className="file-symbol"><Spinner /></span>
      <div className="file-copy"><strong role="status">{progress.label}</strong>
        <div className="progress-meter" role="progressbar" aria-label="Загрузка конспекта" aria-valuenow={progress.percent}><div style={{ width: `${progress.percent}%` }} /></div>
      </div>
      <button type="button" className="icon-button" title="Остановить загрузку" aria-label="Остановить загрузку" onClick={cancel}><X size={18} /></button>
    </div> : <>
      <div className={`file-zone${dragging ? ' dragging' : ''}${loaded ? ' chosen-file' : ''}`}>
        <button type="button" className="choose-file" aria-label={loaded ? 'Заменить файл' : 'Загрузить PDF, TXT или MD'} disabled={disabled} onClick={() => input.current?.click()}>
          <span className="file-symbol">{loaded ? pending ? <FileText /> : <FileCheck2 /> : <CloudUpload />}</span>
          <span className="file-copy">
            <strong>{dragging ? 'Отпусти файл для загрузки' : loaded?.file.name || 'Загрузить PDF, TXT или MD'}</strong>
            <span>{loaded ? loaded.detail : <><span className="drop-instruction">Выбери файл или перетащи сюда · </span>PDF до {MAX_PDF_MB} МБ, включая сканы</>}</span>
          </span>
          {loaded && <RefreshCw className="replace-icon" size={16} aria-hidden="true" />}
        </button>
        {pending ? <button type="button" className="icon-button" aria-label="Убрать файл" title="Убрать файл" onClick={() => {
          setLoaded(null); setRange(null); setError(''); onChoosing(false);
        }}><X size={17} /></button> : loaded && loaded.count > 1 && <button type="button" className="link-btn range-toggle" aria-expanded={!!range} disabled={disabled}
          onClick={() => { setError(''); setRange(range ? null : loaded.range ?? suggestPart(loaded.count)); }}>Страницы<ChevronDown size={15} /></button>}
      </div>
      {loaded && range && <div className={pending ? 'page-picker' : ''} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); applyRange(); } }}>
        {pending && <><h3>Какие страницы разобрать?</h3><p>Выбери до {MAX_PDF_PAGES} страниц для одного конспекта. Остальные можно разобрать позже, не выбирая файл заново.</p></>}
        <div className="pdf-range">
          <label>С<input aria-label="Начальная страница" type="number" inputMode="numeric" min={1} max={loaded.count} value={range.first || ''} onChange={e => setRange({ ...range, first: Number(e.target.value) })} /></label>
          <label>по<input aria-label="Конечная страница" type="number" inputMode="numeric" min={1} max={loaded.count} value={range.last || ''} onChange={e => setRange({ ...range, last: Number(e.target.value) })} /></label>
          <button type="button" className={pending ? 'button primary' : 'button soft'} disabled={disabled} onClick={applyRange}>{pending ? <>Загрузить страницы<ArrowRight size={17} /></> : <><Check size={16} />Применить</>}</button>
        </div>
      </div>}
      {error ? <div role="alert" className="form-error"><AlertCircle size={17} />{error}</div> : loaded?.notice ? <p className="ocr-notice" role="status">{loaded.notice}</p> : null}
    </>}
  </div>;
}
