"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";

type Note = {
  id: number;
  title: string;
  subject: string;
  body: string;
  createdAt: string;
  explained: boolean;
  questions: number;
  answered: number;
};

type Explanation = {
  id: number;
  lead: string;
  points: string[];
  terms: { term: string; short: string }[];
  model: string;
  createdAt: string;
};

type Question = {
  id: number;
  prompt: string;
  options: string[];
  correct: number;
  hint: string;
  ord: number;
};

type Result = {
  chosen: number;
  correct: boolean;
  hint: string;
  correctIndex: number;
};

const LETTERS = ["А", "Б", "В", "Г"];

function fmtDate(d: string) {
  return new Date(d).toLocaleDateString("ru-RU", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export default function Home() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [me, setMe] = useState<{
    user: { id: number; login: string; name: string };
    stats: { notes: number; explained: number; answered: number; right: number };
  } | null>(null);
  const [notes, setNotes] = useState<Note[]>([]);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [detail, setDetail] = useState<{
    note: Note;
    explanation: Explanation | null;
    questions: Question[];
  } | null>(null);
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [results, setResults] = useState<Record<number, Result>>({});

  const loadStats = useCallback(async () => {
    const r = await fetch("/api/me");
    const d = await r.json();
    if (!d.user) {
      router.replace("/login");
      return;
    }
    setMe(d);
  }, [router]);

  const loadNotes = useCallback(async () => {
    const r = await fetch("/api/notes");
    if (!r.ok) return;
    const d = await r.json();
    setNotes(d.notes);
  }, []);

  const open = useCallback(async (id: number) => {
    setActiveId(id);
    setResults({});
    setError("");
    setCreating(false);
    const r = await fetch(`/api/notes/${id}`);
    if (!r.ok) return;
    const d = await r.json();
    setDetail(d);
  }, []);

  useEffect(() => {
    (async () => {
      await loadStats();
      await loadNotes();
      setReady(true);
    })();
  }, [loadStats, loadNotes]);

  async function createNote(payload: { title: string; subject: string; body: string }) {
    setBusy("create");
    setError("");
    const r = await fetch("/api/notes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    setBusy(null);
    const d = await r.json();
    if (!r.ok) {
      setError(d.error ?? "Не удалось сохранить");
      return;
    }
    setCreating(false);
    await loadNotes();
    await open(d.note.id);
  }

  async function runExplain() {
    if (!detail) return;
    setBusy("explain");
    setError("");
    const r = await fetch(`/api/notes/${detail.note.id}/explain`, { method: "POST" });
    const d = await r.json();
    setBusy(null);
    if (!r.ok) {
      setError(d.error ?? "ИИ не ответил");
      return;
    }
    setDetail({ note: detail.note, explanation: d.explanation, questions: d.questions });
    setResults({});
    await loadNotes();
    await loadStats();
  }

  async function removeNote() {
    if (!detail) return;
    if (!confirm("Удалить конспект вместе с разбором и тестом?")) return;
    await fetch(`/api/notes/${detail.note.id}`, { method: "DELETE" });
    setDetail(null);
    setActiveId(null);
    await loadNotes();
    await loadStats();
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
  }

  if (!ready) {
    return (
      <main className="min-h-screen flex items-center justify-center">
        <div className="margin-rule" />
        <div className="margin-label">
          <span>Конспект · разбор · тест</span>
        </div>
        <p className="font-mono2 text-[11px] tracking-[0.3em] uppercase pulse-ink">
          открываем тетрадь…
        </p>
      </main>
    );
  }

  if (!me) return null;

  const accuracy =
    me.stats.answered > 0
      ? Math.round((me.stats.right / me.stats.answered) * 100)
      : null;

  return (
    <div className="min-h-screen">
      <div className="margin-rule" />
      <div className="margin-label">
        <span>Конспект · разбор · тест</span>
      </div>

      {/* Шапка — «шапка тетради» */}
      <header
        className="sticky top-0 z-30"
        style={{
          background: "rgba(243,237,227,0.94)",
          backdropFilter: "blur(6px)",
          borderBottom: "1px solid var(--rule)",
        }}
      >
        <div className="pl-[calc(var(--margin)+18px)] pr-5 lg:pr-8 py-3.5 flex flex-wrap items-center gap-x-8 gap-y-3">
          <div className="min-w-0">
            <div className="font-display text-[27px] leading-none tracking-tight">
              Тетрадь<span style={{ color: "var(--red)" }}>.</span>
            </div>
            <div className="label mt-1.5">разбор конспектов на ИИ</div>
          </div>

          <div className="flex items-stretch gap-5 ml-auto">
            <Stat k="конспектов" v={me.stats.notes} />
            <div className="stat-sep" />
            <Stat k="разборов" v={me.stats.explained} />
            <div className="stat-sep" />
            <Stat k="ответов" v={`${me.stats.right}/${me.stats.answered}`} />
            <div className="stat-sep" />
            <Stat k="точность" v={accuracy === null ? "—" : `${accuracy}%`} accent />
          </div>

          <div className="flex items-center gap-3">
            <div
              className="hidden sm:flex items-center gap-2.5 pl-3 pr-3 py-1.5 border"
              style={{ borderColor: "var(--rule)" }}
            >
              <span
                className="w-6 h-6 grid place-items-center font-mono2 text-[11px]"
                style={{ background: "var(--ink)", color: "var(--paper-hi)" }}
              >
                {me.user.name[0]}
              </span>
              <span className="leading-tight">
                <span className="block text-[13.5px] font-medium">{me.user.name}</span>
                <span
                  className="block font-mono2 text-[10.5px]"
                  style={{ color: "var(--graphite)" }}
                >
                  {me.user.login}
                </span>
              </span>
            </div>
            <button className="btn-ghost" onClick={logout}>
              выход
            </button>
          </div>
        </div>
      </header>

      <div className="pl-[calc(var(--margin)+18px)] pr-5 lg:pr-8 py-7 grid gap-7 lg:grid-cols-[300px_minmax(0,1fr)]">
        {/* Оглавление */}
        <aside className="lg:sticky lg:top-[104px] lg:self-start">
          <div className="head-rule mb-3">
            <span className="label">Оглавление</span>
            <button className="btn-ghost" onClick={() => setCreating((v) => !v)}>
              {creating ? "отмена" : "+ новый"}
            </button>
          </div>

          {creating && <NewNoteForm busy={busy === "create"} onSubmit={createNote} />}

          <ul className="space-y-2 mt-3">
            {notes.length === 0 && !creating && (
              <li className="sheet p-4 line-in">
                <Image
                  src="/images/stack.jpg"
                  alt="Стопка рукописных конспектов"
                  width={400}
                  height={400}
                  className="w-full h-28 object-cover mb-3"
                  style={{ filter: "saturate(0.75)" }}
                />
                <p className="text-[13.5px] leading-snug" style={{ color: "var(--graphite)" }}>
                  Пусто. Вставьте конспект текстом — ИИ разложит его на тезисы и соберёт тест.
                </p>
              </li>
            )}
            {notes.map((n, i) => (
              <li key={n.id}>
                <button
                  onClick={() => open(n.id)}
                  className={`note-item w-full text-left sheet sheet-hover px-3.5 py-3 pl-4 ${
                    activeId === n.id ? "is-active" : ""
                  }`}
                  style={
                    activeId === n.id
                      ? { borderColor: "var(--red)", boxShadow: "4px 5px 0 rgba(194,69,59,.2)" }
                      : undefined
                  }
                >
                  <div className="flex items-start gap-2.5">
                    <span
                      className="font-mono2 text-[11px] mt-0.5"
                      style={{ color: "var(--red)" }}
                    >
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-[14.5px] leading-snug font-medium">
                        {n.title}
                      </span>
                      <span
                        className="block text-[12px] mt-0.5"
                        style={{ color: "var(--graphite)" }}
                      >
                        {n.subject} · {fmtDate(n.createdAt)}
                      </span>
                      <span className="flex gap-1.5 mt-2 flex-wrap items-center">
                        <Tag on={n.explained}>{n.explained ? "разбор есть" : "не разобран"}</Tag>
                        {n.questions > 0 && (
                          <Tag on={n.answered >= n.questions}>
                            {n.answered}/{n.questions} отв.
                          </Tag>
                        )}
                        {n.questions > 0 && (
                          <span className="flex-1 min-w-[44px] h-[3px] ml-auto" style={{ background: "rgba(26,23,20,.12)" }}>
                            <span
                              className="block h-full transition-all duration-500"
                              style={{
                                width: `${Math.round((n.answered / n.questions) * 100)}%`,
                                background: "var(--green)",
                              }}
                            />
                          </span>
                        )}
                      </span>
                    </span>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        </aside>

        {/* Разворот */}
        <section className="min-w-0">
          {error && <div className="marginal mb-4">{error}</div>}

          {!detail ? (
            <EmptyState />
          ) : (
            <article>
              <div
                className="flex flex-wrap items-end justify-between gap-5 pb-5 border-b"
                style={{ borderColor: "var(--rule)" }}
              >
                <div className="min-w-0">
                  <div className="label">
                    {detail.note.subject} · конспект от {fmtDate(detail.note.createdAt)}
                  </div>
                  <h1 className="font-display text-[38px] lg:text-[52px] leading-[1.01] mt-2 break-words">
                    {detail.note.title}
                    <span style={{ color: "var(--red)" }}>.</span>
                  </h1>
                </div>
                <div className="flex gap-2 flex-wrap">
                  <a className="btn-ghost" href={`/api/notes/${detail.note.id}/export`}>
                    экспорт .md → github
                  </a>
                  <button className="btn-ghost" onClick={removeNote}>
                    удалить
                  </button>
                  <button className="btn-ink" onClick={runExplain} disabled={busy === "explain"}>
                    {busy === "explain"
                      ? "ИИ читает…"
                      : detail.explanation
                        ? "переобъяснить"
                        : "объяснить"}
                  </button>
                </div>
              </div>

              <div className="grid gap-9 xl:grid-cols-2 mt-7">
                <ExplainPanel
                  explanation={detail.explanation}
                  loading={busy === "explain"}
                  bodyLength={detail.note.body.length}
                />
                <QuizPanel
                  key={detail.note.id}
                  questions={detail.questions}
                  results={results}
                  onAnswer={async (q, chosen) => {
                    const r = await fetch(`/api/questions/${q.id}/answer`, {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ chosen }),
                    });
                    const d = await r.json();
                    if (r.ok) {
                      setResults((prev) => ({ ...prev, [q.id]: d }));
                      loadStats();
                      loadNotes();
                      return d as Result;
                    }
                    return null;
                  }}
                  onRetry={() => setResults({})}
                />
              </div>

              <div className="mt-10">
                <div className="head-rule mb-3">
                  <span className="label">Исходный конспект</span>
                </div>
                <div
                  className="sheet px-5 py-5 text-[15px] leading-[1.8] whitespace-pre-wrap max-h-[360px] overflow-auto scroll-thin"
                >
                  {detail.note.body}
                </div>
              </div>
            </article>
          )}
        </section>
      </div>

      <footer
        className="pl-[calc(var(--margin)+18px)] pr-5 lg:pr-8 py-6 mt-4 border-t"
        style={{ borderColor: "var(--rule)" }}
      >
        <div className="label">
          Тетрадь · ИИ-разбор и тесты · OpenRouter · PostgreSQL · экспорт в Markdown для GitHub
        </div>
      </footer>
    </div>
  );
}

function Stat({ k, v, accent }: { k: string; v: string | number; accent?: boolean }) {
  return (
    <div className="leading-none">
      <div
        className="font-mono2 text-[17px] font-medium transition-colors"
        style={{ color: accent ? "var(--red)" : undefined }}
      >
        {v}
      </div>
      <div className="label mt-1.5">{k}</div>
    </div>
  );
}

function Tag({ on, children }: { on: boolean; children: React.ReactNode }) {
  return (
    <span
      className="font-mono2 text-[9.5px] uppercase tracking-[0.14em] px-1.5 py-[3px] border"
      style={{
        color: on ? "var(--green)" : "var(--graphite)",
        borderColor: on ? "var(--green)" : "var(--rule)",
        background: on ? "rgba(46,107,79,.08)" : "transparent",
      }}
    >
      {children}
    </span>
  );
}

function EmptyState() {
  return (
    <div className="sheet p-8 lg:p-12 relative overflow-hidden line-in">
      <div className="label">пустой разворот</div>
      <h2 className="font-display text-[42px] lg:text-[62px] leading-[0.97] mt-3 max-w-[14ch] tracking-tight">
        Вставьте конспект — получите разбор и тест.
      </h2>
      <p
        className="mt-5 text-[16px] leading-relaxed max-w-[50ch]"
        style={{ color: "var(--graphite)" }}
      >
        ИИ сжимает тему до тезисов без воды, выдаёт 5 вопросов, а на каждый ответ —
        правильный или неверный — цитирует строку из вашего же конспекта.
      </p>
      <div className="mt-7 flex items-center gap-3 flex-wrap">
        <span className="label">1 · вставить</span>
        <span style={{ color: "var(--red)" }}>——→</span>
        <span className="label">2 · объяснить</span>
        <span style={{ color: "var(--red)" }}>——→</span>
        <span className="label">3 · пройти тест</span>
      </div>
      <div className="absolute right-0 bottom-0 w-[38%] max-w-[330px] hidden sm:block">
        <Image
          src="/images/stack.jpg"
          alt="Стопка рукописных конспектов"
          width={400}
          height={400}
          className="w-full h-auto object-cover"
          style={{
            filter: "saturate(0.7)",
            maskImage: "linear-gradient(to left, black 55%, transparent)",
            WebkitMaskImage: "linear-gradient(to left, black 55%, transparent)",
          }}
        />
      </div>
    </div>
  );
}

function NewNoteForm({
  busy,
  onSubmit,
}: {
  busy: boolean;
  onSubmit: (p: { title: string; subject: string; body: string }) => void;
}) {
  const [title, setTitle] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  return (
    <form
      className="sheet p-4 space-y-2.5 line-in"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({ title, subject, body });
      }}
    >
      <div>
        <div className="label mb-1">Название</div>
        <input
          className="field"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Реформы Петра I"
          required
        />
      </div>
      <div>
        <div className="label mb-1">Предмет</div>
        <input
          className="field"
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          placeholder="История"
        />
      </div>
      <div>
        <div className="label mb-1">Текст конспекта</div>
        <textarea
          className="field font-mono2"
          rows={9}
          style={{ fontSize: 13, lineHeight: 1.6, resize: "vertical" }}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Вставьте сюда конспект целиком…"
          required
        />
        <div className="label mt-1">{body.length} симв. · минимум 80</div>
      </div>
      <button className="btn-ink w-full" disabled={busy}>
        {busy ? "сохраняем…" : "сохранить конспект"}
      </button>
    </form>
  );
}

function ExplainPanel({
  explanation,
  loading,
  bodyLength,
}: {
  explanation: Explanation | null;
  loading: boolean;
  bodyLength: number;
}) {
  return (
    <div className="min-w-0">
      <div className="head-rule mb-4">
        <span className="label">Разбор · кратко и без воды</span>
        {explanation && !loading && (
          <span className="font-mono2 text-[10px]" style={{ color: "var(--graphite)" }}>
            {explanation.model}
          </span>
        )}
      </div>

      {loading && (
        <div className="sheet p-6 space-y-3" aria-busy="true">
          <div className="skeleton h-6 w-4/5" />
          <div className="skeleton h-3.5 w-full" />
          <div className="skeleton h-3.5 w-11/12" />
          <div className="skeleton h-3.5 w-10/12" />
          <div className="skeleton h-3.5 w-9/12" />
          <p
            className="font-mono2 text-[11.5px] pt-2 pulse-ink"
            style={{ color: "var(--graphite)" }}
          >
            ИИ читает {bodyLength} знаков конспекта и выделяет тезисы…
          </p>
        </div>
      )}

      {!loading && !explanation && (
        <div className="sheet p-6">
          <p className="text-[15.5px] leading-relaxed" style={{ color: "var(--graphite)" }}>
            Разбора ещё нет. Нажмите «объяснить» — получите суть одной строкой, 4–6 тезисов
            и термины с определениями.
          </p>
        </div>
      )}

      {!loading && explanation && (
        <div className="space-y-6">
          <p className="font-display text-[25px] leading-[1.3] line-in">{explanation.lead}</p>

          <ol className="space-y-3">
            {explanation.points.map((p, i) => (
              <li
                key={i}
                className="line-in flex gap-3.5 text-[15.5px] leading-[1.62]"
                style={{ animationDelay: `${i * 70}ms` }}
              >
                <span
                  className="font-mono2 text-[11px] pt-[5px] flex-none"
                  style={{ color: "var(--red)" }}
                >
                  {String(i + 1).padStart(2, "0")}
                </span>
                <span>{p}</span>
              </li>
            ))}
          </ol>

          {explanation.terms.length > 0 && (
            <div className="rule-top pt-5">
              <div className="label mb-3">Термины</div>
              <dl className="space-y-2.5">
                {explanation.terms.map((t, i) => (
                  <div
                    key={i}
                    className="flex gap-3 text-[14.5px] leading-snug pb-2.5"
                    style={{ borderBottom: "1px dashed var(--rule-soft)" }}
                  >
                    <dt className="font-medium flex-none max-w-[45%]">{t.term}</dt>
                    <dd style={{ color: "var(--graphite)" }}>— {t.short}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function QuizPanel({
  questions,
  results,
  onAnswer,
  onRetry,
}: {
  questions: Question[];
  results: Record<number, Result>;
  onAnswer: (q: Question, chosen: number) => Promise<Result | null>;
  onRetry: () => void;
}) {
  const [viewId, setViewId] = useState<number | null>(questions[0]?.id ?? null);
  const [pending, setPending] = useState<number | null>(null);

  const activeQ = useMemo(
    () => questions.find((q) => q.id === viewId) ?? questions[0] ?? null,
    [questions, viewId],
  );
  const answeredCount = questions.filter((q) => results[q.id]).length;
  const rightCount = questions.filter((q) => results[q.id]?.correct).length;
  const allDone = questions.length > 0 && answeredCount === questions.length;

  const next = useCallback(() => {
    const nxt = questions.find((q) => !results[q.id]) ?? null;
    setViewId(nxt?.id ?? null);
  }, [questions, results]);

  const choose = useCallback(async (q: Question, i: number) => {
    if (pending !== null || results[q.id]) return;
    setPending(q.id);
    await onAnswer(q, i);
    setPending(null);
  }, [onAnswer, pending, results]);

  // Клавиатура: 1–4 отвечают, Enter — следующий вопрос
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (!activeQ) return;
      const res = results[activeQ.id];
      if (!res) {
        const n = Number(e.key);
        if (n >= 1 && n <= 4 && activeQ.options[n - 1] !== undefined) {
          e.preventDefault();
          choose(activeQ, n - 1);
        }
      } else if (e.key === "Enter" || e.key === "ArrowRight") {
        e.preventDefault();
        next();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeQ, choose, results, next]);

  const past = questions.filter((q) => results[q.id] && q.id !== activeQ?.id);

  return (
    <div className="min-w-0">
      <div className="head-rule mb-4">
        <span className="label">Тест на усвоение</span>
        <span className="font-mono2 text-[11px]" style={{ color: "var(--graphite)" }}>
          {answeredCount}/{questions.length || 5} · верно {rightCount}
        </span>
      </div>

      <div className="flex gap-1 mb-5">
        {questions.map((q) => {
          const r = results[q.id];
          return (
            <div
              key={q.id}
              className="h-1.5 flex-1 transition-all duration-500"
              style={{
                background: r
                  ? r.correct
                    ? "var(--green)"
                    : "var(--red)"
                  : "rgba(26,23,20,.13)",
              }}
            />
          );
        })}
        {questions.length === 0 && (
          <div className="h-1.5 flex-1" style={{ background: "rgba(26,23,20,.13)" }} />
        )}
      </div>

      {questions.length === 0 && (
        <div className="sheet p-6">
          <p className="text-[15.5px] leading-relaxed" style={{ color: "var(--graphite)" }}>
            Тест появится после разбора: 5 вопросов, 4 варианта и подсказка-цитата
            из вашего конспекта на каждый ответ.
          </p>
        </div>
      )}

      {questions.length > 0 && !activeQ && allDone && (
        <div className="sheet p-6 line-in">
          <div className="flex items-center gap-5 flex-wrap">
            <span
              className={`stamp ${rightCount >= Math.ceil(questions.length * 0.7) ? "ok" : "no"}`}
            >
              {rightCount}/{questions.length}
            </span>
            <p className="text-[15.5px] leading-snug flex-1 min-w-[210px]">
              {rightCount === questions.length
                ? "Всё верно. Тема усвоена."
                : rightCount >= Math.ceil(questions.length * 0.7)
                  ? "Хорошо. Ошибки — в цитатах ниже, перечитайте их."
                  : "Стоит перечитать конспект и пройти заново."}
            </p>
            <button className="btn-ghost" onClick={onRetry}>
              пройти заново
            </button>
          </div>
        </div>
      )}

      {activeQ && (
        <div className="sheet p-5 line-in">
          <div className="flex items-center justify-between gap-3">
            <div className="label">
              вопрос {questions.indexOf(activeQ) + 1} / {questions.length}
            </div>
            <div className="label" style={{ color: "var(--red)" }}>
              {results[activeQ.id] ? "проверено" : pending === activeQ.id ? "проверяем…" : "кл. 1–4"}
            </div>
          </div>

          <p className="font-display text-[22px] leading-[1.34] mt-2.5 mb-4">{activeQ.prompt}</p>

          <div className="space-y-2">
            {activeQ.options.map((o, i) => {
              const res = results[activeQ.id];
              let cls = "";
              if (res) {
                if (i === res.correctIndex) cls = "is-right";
                else if (i === res.chosen) cls = "is-wrong";
              }
              return (
                <button
                  key={i}
                  className={`opt ${cls}`}
                  disabled={!!res || pending !== null}
                  onClick={() => choose(activeQ, i)}
                >
                  <span className="key">{LETTERS[i]}</span>
                  <span>{o}</span>
                </button>
              );
            })}
          </div>

          {results[activeQ.id] && (
            <div className="mt-5 line-in">
              <div className="flex items-center gap-4 flex-wrap">
                <span className={`stamp ${results[activeQ.id].correct ? "ok" : "no"}`}>
                  {results[activeQ.id].correct ? "верно" : "неверно"}
                </span>
                <span className="text-[14.5px] leading-snug" style={{ color: "var(--graphite)" }}>
                  {results[activeQ.id].correct
                    ? "Ответ совпал с конспектом."
                    : "Верный вариант отмечен зелёным."}
                </span>
                <button className="btn-ink ml-auto" onClick={next}>
                  {questions.indexOf(activeQ) + 1 === questions.length
                    ? "итог"
                    : "следующий →"}
                </button>
              </div>
              <div className={`marginal mt-4 ${results[activeQ.id].correct ? "right" : ""}`}>
                <span
                  className="label"
                  style={{ color: results[activeQ.id].correct ? "var(--green)" : "var(--red)" }}
                >
                  из вашего конспекта ·
                </span>{" "}
                <em>«{results[activeQ.id].hint}»</em>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Журнал проверки — пройденные вопросы с цитатами */}
      {past.length > 0 && (
        <div className="mt-5 space-y-3">
          <div className="label">журнал проверки</div>
          {past.map((q) => {
            const r = results[q.id];
            return (
              <div key={q.id} className="line-in">
                <div className="flex items-center gap-3 flex-wrap">
                  <span className={`stamp ${r.correct ? "ok" : "no"}`}>
                    {r.correct ? "верно" : "неверно"}
                  </span>
                  <span className="text-[14.5px] leading-snug flex-1 min-w-[220px]">
                    {q.prompt}
                  </span>
                </div>
                {!r.correct && (
                  <div className="mt-1.5 text-[14px]" style={{ color: "var(--graphite)" }}>
                    Верный ответ:{" "}
                    <span style={{ color: "var(--green)" }}>
                      {LETTERS[r.correctIndex]}. {q.options[r.correctIndex]}
                    </span>
                  </div>
                )}
                <div className={`marginal mt-2.5 ${r.correct ? "right" : ""}`}>
                  <span
                    className="label"
                    style={{ color: r.correct ? "var(--green)" : "var(--red)" }}
                  >
                    из вашего конспекта ·
                  </span>{" "}
                  <em>«{r.hint}»</em>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
