'use client';

import Image from 'next/image';
import { createContext, useContext, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Bookmark, CalendarDays, Download, Ellipsis, ListChecks, LoaderCircle, PencilLine, Trash2, X } from 'lucide-react';
import { dateLabel, questionCount, subjectArt, type ActionResult, type Command, type Note, type Workspace } from '@/lib/study';

import type { PdfPart, PdfContinuation } from '@/lib/pdf-parts';

export type Panel = { kind: 'login' | 'signup' | 'password' | 'info' } | { kind: 'editor'; note?: Note; part?: PdfPart } | { kind: 'delete'; note: Note };
export type StudyControls = {
  data: Workspace;
  nextPdf: PdfContinuation | null;
  setNextPdf: (value: PdfContinuation | null) => void;
  busy: boolean;
  execute: (command: Command) => Promise<ActionResult>;
  show: (panel: Panel | null) => void;
  notify: (message: string) => void;
  go: (path: string, replace?: boolean) => void;
};

export const StudyContext = createContext<StudyControls | null>(null);
export function useStudy() {
  const context = useContext(StudyContext);
  if (!context) throw new Error('Missing study context');
  return context;
}

export function messageFor(error: unknown) {
  return error instanceof Error ? error.message : 'Что-то не получилось. Попробуй ещё раз.';
}

export function Spinner() {
  return <LoaderCircle className="spinner" size={19} aria-label="Загрузка" />;
}

export function Avatar() {
  const { data: { profile } } = useStudy();
  return profile.guest ? <Image className="avatar" src="/art/guest.webp" width={40} height={40} alt="" unoptimized /> :
    <span className="avatar initials" aria-hidden="true">{profile.name.trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase()}</span>;
}

export function Popover({ label, trigger, children, className = '', buttonClass = '' }: {
  label: string; trigger: ReactNode; children: ReactNode; className?: string; buttonClass?: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    function outside(event: Event) {
      if (event.target instanceof Node && !ref.current?.contains(event.target)) setOpen(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape') { setOpen(false); btn.current?.focus(); }
    }
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);
  return <div ref={ref} className={`popover ${className}`}>
    <button type="button" ref={btn} className={buttonClass} onClick={() => setOpen(v => !v)}
      aria-label={label} title={label} aria-expanded={open} aria-controls={open ? id : undefined}>{trigger}</button>
    {open && <div className="pop-sheet" id={id} onClick={event => {
      if ((event.target as Element).closest('button')) setOpen(false);
    }}>{children}</div>}
  </div>;
}

export function Dialog({ title, children, className = '' }: { title: string; children: ReactNode; className?: string }) {
  const { show, busy } = useStudy();
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const el = ref.current;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    el?.showModal();
    el?.querySelector<HTMLInputElement>('[data-focus]')?.focus();
    return () => { el?.close(); document.body.style.overflow = previous; };
  }, []);
  function close() { if (!busy) show(null); }
  return <dialog ref={ref} className={`dialog ${className}`} aria-labelledby={id}
    onCancel={e => { e.preventDefault(); close(); }} onClick={e => { if (e.target === e.currentTarget) close(); }}>
    <div className="dialog-body">
      <div className="dialog-head"><h2 id={id}>{title}</h2><button type="button" className="icon-button close-button" aria-label="Закрыть" onClick={close} disabled={busy}><X size={21} /></button></div>
      {children}
    </div>
  </dialog>;
}

export function SubjectLabel({ subject }: { subject: string }) {
  return <span className="subject-label"><span className="subject-dot" style={{ background: subjectArt(subject).color }} /><span>{subject}</span></span>;
}

export function NoteMeta({ note }: { note: Note }) {
  return <div className="note-meta">
    <span><CalendarDays />{dateLabel(note.updatedAt)}</span><i /><span><ListChecks />{questionCount(note.questions.length)}</span>
  </div>;
}

export function BookmarkButton({ note, className = '' }: { note: Note; className?: string }) {
  const { execute, notify, busy } = useStudy();
  async function toggle() {
    try {
      await execute({ type: 'favorite', id: note.id });
      notify(note.favorite ? 'Удалено из избранного' : 'Добавлено в избранное');
    } catch (e) { notify(messageFor(e)); }
  }
  const label = note.favorite ? 'Убрать из избранного' : 'В избранное';
  return <button className={`icon-button bookmark-btn ${note.favorite ? 'marked' : ''} ${className}`} aria-label={label} title={label} aria-pressed={note.favorite} disabled={busy} onClick={toggle}>
    <Bookmark size={18} strokeWidth={1.9} fill={note.favorite ? 'currentColor' : 'none'} />
  </button>;
}

function downloadNote(note: Note) {
  const blob = new Blob([note.title, '\n\n', note.source], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${note.title.replace(/[^\p{L}\d _-]/gu, '') || 'Конспект'}.txt`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function NoteMenu({ note }: { note: Note }) {
  const { show } = useStudy();
  return <Popover className="note-menu" buttonClass="icon-button more-btn" label={`Действия: ${note.title}`} trigger={<Ellipsis size={22} strokeWidth={2.2} />}>
    <button onClick={() => show({ kind: 'editor', note })}><PencilLine />Редактировать</button>
    <button onClick={() => downloadNote(note)}><Download />Скачать текст</button>
    <div className="menu-rule" />
    <button className="danger-text" onClick={() => show({ kind: 'delete', note })}><Trash2 />Удалить</button>
  </Popover>;
}

export function Blank({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return <div className="blank"><div className="blank-icon">{icon}</div><h2>{title}</h2>{children}</div>;
}
