'use client';

import Image from 'next/image';
import { useState } from 'react';
import {
  ArrowDownWideNarrow, ArrowRight, Bookmark, BookOpen, Check, ChevronDown, CircleCheck,
  LayoutGrid, List, ListChecks, Play, Plus, RotateCcw, SearchX, SlidersHorizontal, Sparkles,
} from 'lucide-react';
import { questionCount, score, subjectArt, type Attempt, type Note } from '@/lib/study';
import { Blank, BookmarkButton, NoteMenu, NoteMeta, Popover, SubjectLabel, useStudy } from './ui';

function Hero() {
  const { show } = useStudy();
  return <section className="hero" aria-label="Новый конспект">
    <div className="hero-copy">
      <h1>Что изучим сегодня?</h1>
      <p>Вставь текст или загрузи PDF — ИИ кратко<br className="hero-break" /> объяснит тему и составит тест.</p>
      <button className="button primary new-note" onClick={() => show({ kind: 'editor' })}><Plus size={22} strokeWidth={2.15} />Новый конспект</button>
    </div>
    <div className="hero-art" aria-hidden="true">
      <svg className="flight" width="690" height="260" viewBox="0 0 690 260" fill="none" preserveAspectRatio="none">
        <defs>
          <linearGradient id="fade" x1="0%" x2="100%"><stop stopColor="white" stopOpacity="0"/><stop offset="0.24" stopColor="white" stopOpacity=".9"/><stop offset="1" stopColor="white" stopOpacity=".95" /></linearGradient>
        </defs>
        <path d="M-10 164C63 239 189 196 179 136C169 81 109 146 191 164C279 183 299 79 422 128C520 168 621 216 668 133C695 85 642 88 643 123C644 156 691 166 735 122" stroke="url(#fade)" strokeWidth="2.35" strokeLinecap="round" strokeDasharray="6 8" />
        <g fill="white">
          <path d="M290 27q1 12 12 13-11 1-12 13-1-12-12-13 11-1 12-13M552 188q1 14 14 15-13 1-14 15-1-14-14-15 13-1 14-15M77 82q1 9 9 10-8 1-9 10-1-9-9-10 8-1 9-10M648 28q1 10 10 11-9 1-10 11-1-10-10-11 9-1 10-11"/>
          <circle cx="280" cy="221" r="3.1"/><circle cx="605" cy="182" r="3.2"/><circle cx="132" cy="38" r="3"/><circle cx="629" cy="72" r="2"/>
        </g>
      </svg>
      <Image src="/art/stars.webp" className="art-star star-a" width={60} height={66} unoptimized alt="" loading="eager" />
      <Image src="/art/stars.webp" className="art-star star-b" width={30} height={33} unoptimized alt="" loading="eager" />
      <Image src="/art/pencil.webp" className="art-pencil" width={107} height={138} unoptimized alt="" loading="eager" />
      <Image src="/art/robot.webp" className="art-robot" width={217} height={292} unoptimized alt="" priority />
    </div>
  </section>;
}

function Cover({ note, small = false }: { note: Note; small?: boolean }) {
  const { go } = useStudy();
  return <button type="button" className={small ? 'thumb' : 'cover'} aria-label={`Открыть: ${note.title}`} onClick={() => go(`note/${note.id}`)}>
    <Image src={`/art/${subjectArt(note.subject).image}.webp`} alt="" width={1080} height={408} unoptimized loading="eager" />
  </button>;
}

function NoteCard({ note, list, attempted }: { note: Note; list: boolean; attempted: boolean }) {
  const { go } = useStudy();
  return <article className={list ? 'note-card row-card' : 'note-card'}>
    <div className="cover-area">
      <Cover note={note} />
      <SubjectLabel subject={note.subject} />
      <BookmarkButton note={note} className="cover-fav" />
    </div>
    <div className="note-body">
      <div className="card-info">
        <div className="card-heading">
          <h3><button title={note.title} onClick={() => go(`note/${note.id}`)}>{note.title}</button></h3>
          <NoteMenu note={note} />
        </div>
        <NoteMeta note={note} />
      </div>
      <div className="card-actions">
        <button className="button soft" onClick={() => go(`note/${note.id}`)}><Sparkles size={17} />Разбор ИИ</button>
        <button className="button secondary" onClick={() => go(`quiz/${note.id}`)}>
          {attempted ? <RotateCcw size={16} /> : <Play size={16} strokeWidth={2.15} />}
          {attempted ? 'Повторить' : 'Пройти тест'}
        </button>
      </div>
    </div>
  </article>;
}

function TestRow({ note, last }: { note: Note; last?: Attempt }) {
  const { go } = useStudy();
  return <article className="test-row">
    <Cover note={note} small />
    <div className="test-info">
      <div className="test-small"><SubjectLabel subject={note.subject} /><i />{questionCount(note.questions.length)}</div>
      <h3><button onClick={() => go(`note/${note.id}`)}>{note.title}</button></h3>
    </div>
    {last ? <button className="test-score" onClick={() => go(`result/${last.id}`)}><CircleCheck size={17} />{score(note, last.answers).percent}%<ChevronDown size={15} /></button> : <span className="test-pending">Не пройден</span>}
    <button className={last ? 'button secondary test-action' : 'button soft test-action'} onClick={() => go(`quiz/${note.id}`)}>
      {last ? <><RotateCcw size={17} />Ещё раз</> : <>Пройти тест<ArrowRight size={17} /></>}
    </button>
  </article>;
}

const sorts = ['Сначала новые', 'Сначала старые', 'По названию'];
const tabs = ['Все тесты', 'Не пройдены', 'Пройдены'];
const searchKey = (value: string) => value.toLowerCase().replace(/ё/g, 'е');

export function LibraryScreen({ tests, query, onClearSearch }: { tests: boolean; query: string; onClearSearch: () => void }) {
  const { data, show } = useStudy();
  const [sort, setSort] = useState(0);
  const [list, setList] = useState(false);
  const [favorites, setFavorites] = useState(false);
  const [subject, setSubject] = useState('');
  const [tab, setTab] = useState(0);
  const names = [...new Set(data.notes.map(n => n.subject))].sort((a, b) => a.localeCompare(b, 'ru'));
  const subjectFilter = names.includes(subject) ? subject : '';
  const matching = data.notes.filter(note => {
    const attempted = data.attempts.some(a => a.noteId === note.id);
    if (tests && ((tab === 1 && attempted) || (tab === 2 && !attempted))) return false;
    if (favorites && !note.favorite) return false;
    if (subjectFilter && note.subject !== subjectFilter) return false;
    const needle = searchKey(query.trim());
    return !needle || searchKey([note.title, note.subject, note.source, note.summary, ...note.points].join(' ')).includes(needle);
  }).sort((a, b) => sort === 2 ? a.title.localeCompare(b.title, 'ru') : (a.updatedAt - b.updatedAt) * (sort === 1 ? 1 : -1));
  function reset() { setTab(0); setSubject(''); setFavorites(false); onClearSearch(); }
  const favoriteLabel = favorites ? 'Показать все' : 'Только избранное';
  const Heading = tests ? 'h1' : 'h2';
  return <div className={tests ? 'section-screen test-screen' : 'library-screen'}>
    {!tests && <Hero />}
    <section className="collection">
      <div className="toolbar">
        <div className="section-title"><Heading>{tests ? 'Мои тесты' : 'Мои конспекты'}</Heading><span>{matching.length}</span></div>
        <div className="tools">
          <button type="button" className={`tool-button favorite-tool ${favorites ? 'selected' : ''}`} title={favoriteLabel} aria-label={favoriteLabel} aria-pressed={favorites} onClick={() => setFavorites(!favorites)}>
            <Bookmark size={18} fill={favorites ? 'currentColor' : 'none'} />
          </button>
          <Popover label={`Фильтр: ${subjectFilter || 'Все предметы'}`} buttonClass={`tool-button ${subjectFilter ? 'selected' : ''}`} className="subject-tool"
            trigger={<><SlidersHorizontal size={17} /><span>{subjectFilter || 'Все предметы'}</span><ChevronDown className="tool-arrow" size={15} /></>}>
            {['', ...names].map(name => <button key={name} className={name === subjectFilter ? 'chosen' : ''} onClick={() => setSubject(name)}>
              {name ? <SubjectLabel subject={name} /> : 'Все предметы'}{name === subjectFilter && <Check className="option-check" />}
            </button>)}
          </Popover>
          <Popover label={`Сортировка: ${sorts[sort]}`} buttonClass={`tool-button ${sort ? 'selected' : ''}`} className="sort-tool"
            trigger={<><ArrowDownWideNarrow size={18} /><span>{sorts[sort]}</span><ChevronDown className="tool-arrow" size={15} /></>}>
            {sorts.map((name, i) => <button key={name} className={i === sort ? 'chosen' : ''} onClick={() => setSort(i)}>{name}{sort === i && <Check className="option-check" />}</button>)}
          </Popover>
          {!tests && <div className="view-toggle" role="group" aria-label="Вид библиотеки">
            <button title="Сетка" aria-label="Сетка" aria-pressed={!list} onClick={() => setList(false)}><LayoutGrid size={18} /></button>
            <button title="Список" aria-label="Список" aria-pressed={list} onClick={() => setList(true)}><List size={20} /></button>
          </div>}
        </div>
      </div>
      {tests && <div className="tabs test-tabs">{tabs.map((t, i) => <button key={t} onClick={() => setTab(i)} aria-pressed={tab === i}>{t}</button>)}</div>}
      {matching.length ? <div className={tests ? 'test-list' : list ? 'note-list' : 'note-grid'}>
        {matching.map(note => {
          const last = data.attempts.find(a => a.noteId === note.id);
          return tests ? <TestRow key={note.id} note={note} last={last} /> : <NoteCard key={note.id} note={note} list={list} attempted={!!last} />;
        })}
      </div> : data.notes.length ? <Blank icon={<SearchX />} title={favorites && !query && !subjectFilter ? 'В избранном пока пусто' : 'Ничего не найдено'}>
        <p>{favorites && !query ? 'Нажми на закладку на обложке нужного конспекта.' : 'Измени запрос или сбрось фильтры.'}</p>
        <button className="button secondary" onClick={reset}>Сбросить фильтры</button>
      </Blank> : <Blank icon={tests ? <ListChecks /> : <BookOpen />} title={tests ? 'Тесты появятся здесь' : 'Добавь первый конспект'}>
        <p>Вставь текст конспекта, чтобы получить короткий разбор и вопросы по теме.</p>
        <button className="button primary" onClick={() => show({ kind: 'editor' })}><Plus size={19} />Новый конспект</button>
      </Blank>}
    </section>
  </div>;
}
