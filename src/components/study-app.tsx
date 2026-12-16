'use client';

import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle, BookOpen, ChartNoAxesColumn, Check, ChevronDown, CircleHelp, Command as CommandKey,
  KeyRound, ListChecks, LogIn, LogOut, Search, UserPlus, X,
} from 'lucide-react';
import type { PdfContinuation } from '@/lib/pdf-parts';
import { sameAttempt, type ActionResult, type Command, type Workspace } from '@/lib/study';
import { useQuizResults } from './use-quiz-results';
import { Avatar, Blank, messageFor, type Panel, Popover, StudyContext, useStudy } from './ui';
import { LibraryScreen } from './library';
import { ActiveDialog } from './forms';
import { ProgressScreen } from './progress';
import { QuizScreen, ReadingScreen, ResultScreen } from './study';

const nav = [
  { path: 'notes', label: 'Конспекты', icon: BookOpen },
  { path: 'tests', label: 'Тесты', icon: ListChecks },
  { path: 'progress', label: 'Прогресс', icon: ChartNoAxesColumn },
];

function ProfileMenu() {
  const { data: { profile, github }, execute, show, notify, go, busy } = useStudy();
  async function logout() {
    try {
      await execute({ type: 'logout' });
      go('notes', true);
      notify('Ты вышел из профиля');
    } catch (e) { notify(messageFor(e)); }
  }
  return <Popover className="profile-menu" label={`Профиль: ${profile.name}`} buttonClass="profile-trigger"
    trigger={<><Avatar /><span className="profile-name">{profile.name}</span><ChevronDown size={16} /></>}>
    <div className="profile-summary">
      <strong>{profile.guest ? 'Гостевой режим' : profile.name}</strong>
      <p>{profile.guest ? 'Конспекты доступны в этом браузере. Создай профиль для входа с других устройств.' : github === 'synced' ? 'Синхронизировано с GitHub' : github === 'pending' ? 'GitHub ожидает синхронизации' : 'Личная библиотека'}</p>
    </div>
    <div className="menu-rule" />
    {profile.guest ? <>
      <button onClick={() => show({ kind: 'login' })}><LogIn />Войти в профиль</button>
      <button onClick={() => show({ kind: 'signup' })}><UserPlus />Создать профиль</button>
    </> : <button onClick={() => show({ kind: 'password' })}><KeyRound />Изменить пароль</button>}
    <button onClick={() => show({ kind: 'info' })}><CircleHelp />Разбор и хранение</button>
    {!profile.guest && <><div className="menu-rule" /><button onClick={logout} className="danger-text" disabled={busy}><LogOut />Выйти</button></>}
  </Popover>;
}

function Header({ view, query, onSearch }: { view: string; query: string; onSearch: (value: string) => void }) {
  const { go } = useStudy();
  const [expanded, setExpanded] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const selected = ['quiz', 'tests'].includes(view) ? 'tests' : ['progress', 'result'].includes(view) ? 'progress' : 'notes';
  useEffect(() => {
    function keydown(e: KeyboardEvent) {
      if (document.querySelector('dialog[open]')) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setExpanded(true);
        requestAnimationFrame(() => { input.current?.focus(); input.current?.select(); });
      }
      if (e.key === 'Escape') { setExpanded(false); input.current?.blur(); }
    }
    window.addEventListener('keydown', keydown);
    return () => window.removeEventListener('keydown', keydown);
  }, []);
  const openSearch = () => { setExpanded(true); requestAnimationFrame(() => input.current?.focus()); };
  return <header className={'site-header' + (expanded ? ' searching' : '')}>
    <div className="shell header-content">
      <button className="brand" onClick={() => go('notes')} aria-label="Кратко — на главную">
        <Image src="/mark.svg" width={41} height={41} alt="" priority unoptimized />Кратко
      </button>
      <nav className="main-nav" aria-label="Основное меню">
        {nav.map(({ path, icon: Icon, label }) => <button key={path} onClick={() => { setExpanded(false); go(path); }} aria-current={selected === path ? 'page' : undefined}>
          <Icon size={20} strokeWidth={1.9} />{label}
        </button>)}
      </nav>
      <div className="header-end">
        <button className="icon-button open-search" aria-label="Открыть поиск" onClick={openSearch}><Search size={21} /></button>
        <div className="search-box">
          <Search size={18} />
          <input type="search" aria-label="Поиск по конспектам" placeholder="Поиск по конспектам" ref={input} value={query}
            onChange={e => onSearch(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') input.current?.blur(); }} />
          {query ? <button className="clear-search" title="Очистить поиск" onClick={() => { onSearch(''); input.current?.focus(); }}><X size={17} /></button>
            : <kbd><CommandKey size={12} />K</kbd>}
        </div>
        <button className="icon-button close-search" aria-label="Закрыть поиск" onClick={() => { setExpanded(false); onSearch(''); }}><X size={22} /></button>
        <div className="header-rule" />
        <ProfileMenu />
      </div>
    </div>
  </header>;
}

export function StudyApp({ initial }: { initial: Workspace }) {
  const [data, setData] = useState(initial);
  const [path, setPath] = useState('notes');
  const [panel, show] = useState<Panel | null>(null);
  // Keep only the last File handle in this tab, outside the serialized workspace.
  const [nextPdf, setNextPdf] = useState<PdfContinuation | null>(null);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inflight = useRef(false);
  const results = useQuizResults(initial, data, busy, execute);
  const [view, id] = path.split('/');
  const attempt = view === 'result' ? results.workspace.attempts.find(a => a.id === id) : undefined;
  const note = data.notes.find(n => n.id === (attempt?.noteId ?? id));

  useEffect(() => {
    function update() {
      setPath(window.location.hash.replace(/^#\/?/, '') || 'notes');
      show(null); setQuery(''); window.scrollTo(0, 0);
    }
    update();
    window.addEventListener('popstate', update);
    return () => {
      window.removeEventListener('popstate', update);
      if (noticeTimer.current) clearTimeout(noticeTimer.current);
    };
  }, []);

  function go(next: string, replace = false) {
    if (path !== next || replace) {
      const url = next === 'notes' ? window.location.pathname : `#/${next}`;
      if (replace) window.history.replaceState(null, '', url);
      else window.history.pushState(null, '', url);
    }
    setPath(next); show(null); setQuery(''); setNotice('');
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
  function search(value: string) {
    if (value && view !== 'notes' && view !== 'tests') go('notes');
    setQuery(value);
  }
  function notify(text: string) {
    setNotice(text);
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(''), 3300);
  }
  async function execute(command: Command) {
    if (inflight.current) throw new Error('Дождись окончания сохранения.');
    inflight.current = true;
    setBusy(true);
    try {
      const response = await fetch('/api/workspace', {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'x-kratko': '1' },
        signal: command.type === 'submit' && typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(25_000) : undefined,
        body: JSON.stringify({ actor: data.profile.id, revision: data.revision, command }),
      }).catch(() => {
        if (command.type === 'submit' && !navigator.onLine) {
          throw new Error('Когда появится связь, сайт повторит сохранение автоматически.');
        }
        throw new Error('Не удалось подключиться. Проверь соединение и повтори.');
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.workspace) throw new Error(payload.error || 'Не удалось получить ответ. Попробуй ещё раз.');
      const result = payload as ActionResult;
      if (command.type === 'submit') {
        const saved = result.workspace.attempts?.find(a => a.id === result.attemptId);
        if (!saved || !command.attemptId || result.workspace.quizVersions?.[command.id] !== command.quizVersion ||
          !sameAttempt(saved, { id: command.attemptId, noteId: command.id, answers: command.answers })) {
          throw new Error('Сервер не подтвердил сохранение.');
        }
      }
      const switchedProfile = command.type === 'login' || command.type === 'logout' || command.type === 'signup';
      if (switchedProfile) results.clear();
      if (switchedProfile || (command.type === 'delete' && command.id === nextPdf?.noteId)) setNextPdf(null);
      setData(result.workspace);
      return result;
    } finally {
      inflight.current = false;
      setBusy(false);
    }
  }

  return <StudyContext.Provider value={{ data: results.workspace, nextPdf, setNextPdf, busy, execute, show, go, notify }}>
    <Header view={view} query={query} onSearch={search} />
    <main className="shell main-area">
      {(view === 'notes' || view === 'tests') ? <LibraryScreen key={view + (data.profile.guest ? 'guest' : data.profile.id)} tests={view === 'tests'} query={query} onClearSearch={() => setQuery('')} />
        : view === 'progress' ? <ProgressScreen pending={results.pending} />
        : note && (view === 'note' || view === 'source') ? <ReadingScreen key={note.id} note={note} source={view === 'source'} />
        : note && view === 'quiz' ? <QuizScreen key={note.id} note={note} onFinish={answers => go(`result/${results.finish(note, answers)}`, true)} />
        : note && attempt ? <ResultScreen key={attempt.id} note={note} attempt={attempt} pending={results.pending.find(a => a.id === attempt.id)} onRetry={() => results.retry(attempt.id)} />
        : <Blank icon={<AlertCircle />} title="Материал не найден"><p>Этой записи нет в текущем профиле.</p><button className="button primary" onClick={() => go('notes')}>К конспектам</button></Blank>}
    </main>
    {panel && <ActiveDialog key={panel.kind} panel={panel} />}
    {notice && <div className="toast" role="status"><Check size={18} />{notice}<button onClick={() => setNotice('')} aria-label="Закрыть уведомление"><X size={16} /></button></div>}
  </StudyContext.Provider>;
}
