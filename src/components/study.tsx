'use client';

import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft, ArrowRight, BookOpen, Check, ChevronDown, CircleCheck, CircleX, CloudOff, FileText, ListChecks,
  Play, Quote, RotateCcw, Sparkles, X,
} from 'lucide-react';
import type { PendingAttempt } from '@/lib/pending-attempts';
import { citationPage } from '@/lib/document-text';
import { questionCount, score, subjectArt, type Attempt, type Note, type Question } from '@/lib/study';
import { BookmarkButton, NoteMenu, NoteMeta, Spinner, SubjectLabel, useStudy } from './ui';

export function ReadingScreen({ note, source }: { note: Note; source: boolean }) {
  const { go, nextPdf, setNextPdf, show } = useStudy();
  const next = nextPdf?.noteId === note.id ? nextPdf : null;
  return <div className="reading-screen sub-screen">
    <div className="back-row"><button className="back-link" onClick={() => go('notes')}><ArrowLeft />Мои конспекты</button>
      <div className="reader-tools"><BookmarkButton note={note} /><NoteMenu note={note} /></div>
    </div>
    <section className="panel reading-panel">
      <div className="reading-intro">
        <Image className="reading-image" unoptimized width={174} height={113} src={`/art/${subjectArt(note.subject).image}.webp`} alt="" />
        <div className="reading-name"><SubjectLabel subject={note.subject} /><h1>{note.title}</h1><NoteMeta note={note} /></div>
      </div>
      <div className="tabs reading-tabs" role="group" aria-label="Вид конспекта">
        <button aria-pressed={!source} onClick={() => go(`note/${note.id}`, true)}><Sparkles />Разбор ИИ</button>
        <button aria-pressed={source} onClick={() => go(`source/${note.id}`, true)}><FileText />Конспект</button>
      </div>
      {source ? <div className="original-note">{note.pdfPages?.length ? note.pdfPages.map((page, i, pages) =>
        <section className="pdf-page" key={page.number}>
          <h2>PDF · Страница {page.number}</h2>
          {note.source.slice(page.start, pages[i + 1]?.start).trim()}
        </section>) : note.source}</div> : <div className="summary-content">
        <h2>Коротко о главном</h2>
        <p>{note.summary}</p>
        {note.points.length > 0 && <><h2>Что запомнить</h2><ul>{note.points.map((point, i) => <li key={i}>{point}</li>)}</ul></>}
        <div className="analysis-credit"><Sparkles size={14} />{note.engine === 'local' ? 'Локальный разбор по тексту конспекта' : note.engine === 'example' ? 'Пример разбора' : 'Разбор с OpenAI'}</div>
      </div>}
      <div className="study-callout">
        <span className="callout-symbol"><ListChecks /></span>
        <div><h3>Проверь себя</h3><p>{questionCount(note.questions.length)} с подсказками из конспекта</p></div>
        <button className="button primary" onClick={() => go(`quiz/${note.id}`)}><Play size={17} />Пройти тест</button>
      </div>
    </section>
    {next && <aside className="continue-pdf panel">
      <span className="file-symbol"><FileText /></span>
      <div><strong>{next.file.name}</strong><p>Продолжить со стр. {next.range.first} из {next.count}</p></div>
      <button className="button soft" onClick={() => show({ kind: 'editor', part: next })}>Следующие страницы<ArrowRight size={16} /></button>
      <button className="icon-button" aria-label="Закрыть PDF" title="Закрыть PDF" onClick={() => setNextPdf(null)}><X size={18} /></button>
    </aside>}
  </div>;
}

function Evidence({ question, note }: { question: Question; note: Note }) {
  const page = citationPage(note.source, note.pdfPages, question.quote);
  return <div className="evidence">
    <span><Quote size={15} />Из конспекта{page && ` · стр. ${page}`}</span>
    <blockquote>«{question.quote}»</blockquote>
  </div>;
}

const letters = ['А', 'Б', 'В', 'Г'];

export function QuizScreen({ note, onFinish }: { note: Note; onFinish: (answers: number[]) => void }) {
  const { go } = useStudy();
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<number[]>([]);
  const finished = useRef(false);
  const footer = useRef<HTMLDivElement>(null);
  const question = note.questions[index];
  const selected = answers[index];
  const answered = selected !== undefined;
  const correct = selected === question.correct;
  const total = note.questions.length;
  const last = index + 1 === total;
  const givesAwayAnswer = note.title.toLowerCase().includes(question.options[question.correct].toLowerCase());

  useEffect(() => {
    if (!answered) return;
    const frame = requestAnimationFrame(() => {
      footer.current?.scrollIntoView({ block: 'nearest', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    });
    return () => cancelAnimationFrame(frame);
  }, [answered]);

  function choose(value: number) {
    if (!answered) setAnswers([...answers, value]);
  }
  function next() {
    if (!answered || finished.current) return;
    if (!last) { setIndex(index + 1); window.scrollTo(0, 0); return; }
    finished.current = true;
    onFinish(answers);
  }
  return <div className="sub-screen quiz-screen">
    <div className="back-row"><button className="back-link" onClick={() => go(`note/${note.id}`)}><ArrowLeft />К разбору</button>
      <button className="icon-button" onClick={() => go('tests')} aria-label="Закрыть тест" title="Закрыть тест"><X size={21} /></button>
    </div>
    <section className="panel quiz-panel" key={index}>
      <div className="quiz-top"><span>{givesAwayAnswer ? 'Проверка знаний' : note.title}</span><strong>Вопрос {index + 1} из {total}</strong></div>
      <div className="progress-meter"><div style={{ width: `${100 * (index + 1) / total}%` }} /></div>
      {question.text.includes('_____') && <p className="gap-label">Заполни пропуск по конспекту</p>}
      <h1 className="question">{question.text}</h1>
      <div className="answers">
        {question.options.map((answer, i) => {
          const isCorrect = answered && question.correct === i;
          const isWrong = answered && selected === i && !isCorrect;
          return <button key={i} type="button" disabled={answered} className={'answer' + (isCorrect ? ' correct' : isWrong ? ' wrong' : '')} onClick={() => choose(i)}>
            <span className="letter">{letters[i]}</span><span>{answer}</span>
            {isCorrect ? <Check className="answer-state" size={21} /> : isWrong ? <X className="answer-state" size={21} /> : null}
          </button>;
        })}
      </div>
      {answered && <div role="status" className={`feedback ${correct ? 'positive' : 'negative'}`}>
        <h2>{correct ? <CircleCheck /> : <CircleX />}{correct ? 'Верно!' : 'Неверно'}</h2>
        {!correct && <p>Правильный ответ: <strong>{question.options[question.correct]}</strong></p>}
        <Evidence note={note} question={question} />
      </div>}
      <div className="quiz-next" ref={footer}>
        <button onClick={next} disabled={!answered} className="button primary">{last ? 'Показать результат' : 'Следующий вопрос'}<ArrowRight size={18} /></button>
      </div>
    </section>
  </div>;
}

export function ResultScreen({ note, attempt, pending, onRetry }: {
  note: Note; attempt: Attempt; pending?: PendingAttempt; onRetry: () => void;
}) {
  const { go } = useStudy();
  const { right, total, percent } = score(note, attempt.answers);
  return <div className="sub-screen quiz-screen result-screen">
    <div className="back-row"><button className="back-link" onClick={() => go('progress')}><ArrowLeft />Мой прогресс</button></div>
    <section className="panel result-panel">
      <span className="result-ring" style={{ background: `conic-gradient(var(--primary) ${percent}%, #ede9ff 0)` }}><span>{percent}%</span></span>
      <h1>{percent === 100 ? 'Все ответы верные!' : percent >= 70 ? 'Хороший результат!' : 'Стоит повторить тему'}</h1>
      <p>{note.title}</p><p>Правильных ответов: <strong>{right} из {total}</strong></p>
      <div className="result-actions">
        <button className="button secondary" onClick={() => go(`note/${note.id}`)}><BookOpen size={18} />К разбору</button>
        <button className="button primary" onClick={() => go(`quiz/${note.id}`)}><RotateCcw size={17} />Пройти ещё раз</button>
      </div>
    </section>
    {pending && <div className="result-save" role="status">
      {pending.issue ? <>
        <CloudOff size={19} />
        <div><strong>Результат пока только в этой вкладке</strong><p>{pending.issue}</p></div>
        <button type="button" className="button secondary" onClick={onRetry}><RotateCcw size={16} />Повторить сохранение</button>
      </> : <><Spinner /><span>Сохраняю результат…</span></>}
    </div>}
    <section className="review-panel panel">
      <h2>Разбор ответов</h2>
      {note.questions.map((q, i) => {
        const correct = q.correct === attempt.answers[i];
        return <details key={i} open={!correct}>
          <summary>{correct ? <CircleCheck className="yes" /> : <CircleX className="no" />}<span>{i + 1}. {q.text}</span><ChevronDown /></summary>
          <div className="review-answer">
            {!correct && <p>Твой ответ: {q.options[attempt.answers[i]]}</p>}
            <p>Верный ответ: <strong>{q.options[q.correct]}</strong></p><Evidence note={note} question={q} />
          </div>
        </details>;
      })}
    </section>
  </div>;
}
