'use client';

import { useState } from 'react';
import { ArrowRight, Award, ChartColumn, ChevronRight, CircleCheckBig, ListChecks, Target } from 'lucide-react';
import { dateLabel, score, type Attempt, type Note } from '@/lib/study';
import { Blank, SubjectLabel, useStudy } from './ui';

export function ProgressScreen({ pending }: { pending: Attempt[] }) {
  const { data: { attempts, notes }, go } = useStudy();
  const [limit, setLimit] = useState(8);
  const history = attempts.flatMap(a => {
    const note = notes.find(n => n.id === a.noteId);
    return note ? [{ attempt: a, note, ...score(note, a.answers) }] : [];
  });
  const answered = history.reduce((n, v) => n + v.total, 0);
  const right = history.reduce((n, v) => n + v.right, 0);
  const completed = new Set(history.map(h => h.note.id)).size;
  const marks = [
    { text: 'Пройдено тем', value: `${completed} из ${notes.length}`, icon: CircleCheckBig },
    { text: 'Всего попыток', value: `${history.length}`, icon: ListChecks },
    { text: 'Верных ответов', value: answered ? `${Math.round(100 * right / answered)}%` : '—', icon: Target },
    { text: 'На отлично', value: `${history.filter(h => h.percent === 100).length}`, icon: Award },
  ];
  const subjects = [...new Set(history.map(h => h.note.subject))].map(subject => {
    const rows = history.filter(h => h.note.subject === subject);
    const ratio = rows.reduce((n, h) => n + h.right, 0) / rows.reduce((n, h) => n + h.total, 0);
    return { subject, percent: Math.round(ratio * 100) };
  });
  return <div className="section-screen progress-screen">
    <div className="section-title"><h1>Мой прогресс</h1></div>
    <div className="stats">
      {marks.map(({ text, value, icon: Icon }) => <div key={text} className="stat"><span className="stat-icon"><Icon /></span><div><p>{text}</p><strong>{value}</strong></div></div>)}
    </div>
    {!history.length ? <Blank title="Здесь появятся результаты" icon={<ChartColumn />}>
      <p>Пройди первый тест, чтобы увидеть свой прогресс по предметам и разобрать ответы.</p>
      <button className="button primary" onClick={() => go(notes.length ? 'tests' : 'notes')}>{notes.length ? 'К тестам' : 'К конспектам'}<ArrowRight size={17} /></button>
    </Blank> : <div className="progress-columns">
      <section className="history panel">
        <h2>История тестов</h2>
        {history.slice(0, limit).map(h => <HistoryRow key={h.attempt.id} note={h.note} attempt={h.attempt} local={pending.some(a => a.id === h.attempt.id)} />)}
        {limit < history.length && <button className="link-btn" onClick={() => setLimit(n => n + 8)}>Показать ещё</button>}
      </section>
      <section className="subject-stats panel">
        <h2>По предметам</h2><p>Доля верных ответов за все попытки</p>
        {subjects.map(({ subject, percent }) => <div className="subject-progress" key={subject}>
          <div><SubjectLabel subject={subject} /><strong>{percent}%</strong></div>
          <div className="progress-meter"><div style={{ width: `${percent}%` }} /></div>
        </div>)}
      </section>
    </div>}
  </div>;
}

function HistoryRow({ note, attempt, local }: { note: Note; attempt: Attempt; local: boolean }) {
  const { go } = useStudy();
  const value = score(note, attempt.answers);
  return <button className="history-row" onClick={() => go(`result/${attempt.id}`)}>
    <div><strong>{note.title}</strong><small>{dateLabel(attempt.date)} · {value.right} из {value.total}{local && ' · в этой вкладке'}</small></div>
    <span className={`mark ${value.percent >= 80 ? 'high' : ''}`}>{value.percent}%</span><ChevronRight size={18} />
  </button>;
}
