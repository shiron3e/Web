"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import type { Summary } from "@/lib/ai";
import Quiz from "@/components/quiz";

type Mode = "short" | "normal" | "detailed";

type NoteData = {
  id: number;
  title: string;
  subject: string;
  sourceText: string;
  summary: Summary | null;
  createdAt: string;
  githubPath: string | null;
};

type Q = { id: number; kind: "cloze" | "boolean"; prompt: string; options: string[] };
type Attempt = { id: number; score: number; total: number; createdAt: string };

const MODES: { key: Mode; label: string; hint: string }[] = [
  { key: "short", label: "коротко", hint: "суть + два тезиса" },
  { key: "normal", label: "обычно", hint: "тезисы и определения" },
  { key: "detailed", label: "подробно", hint: "всё, что нашли" },
];

function shape(s: Summary, mode: Mode): Summary {
  if (mode === "short") return { ...s, bullets: s.bullets.slice(0, 2), defs: s.defs.slice(0, 2) };
  if (mode === "normal") return { ...s, bullets: s.bullets.slice(0, 4), defs: s.defs.slice(0, 3) };
  return s;
}

function splitSentences(s: string): string[] {
  const out: string[] = [];
  let buf = "";
  for (const ch of s) {
    buf += ch;
    if (".!?…".includes(ch)) {
      out.push(buf.trim());
      buf = "";
    }
  }
  if (buf.trim()) out.push(buf.trim());
  return out.filter((x) => x.length > 1);
}

function norm(s: string) {
  return s
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/\s+/g, " ")
    .replace(/[«»"'.,;:!?()[\]{}]+/g, "")
    .trim();
}

function SourcePanel({ text, hint }: { text: string; hint: { quote: string; key: string } | null }) {
  const flat = useMemo(() => text.replace(/\s+/g, " ").trim(), [text]);
  const sentences = useMemo(() => splitSentences(flat), [flat]);
  const hitIndex = hint ? sentences.findIndex((s) => norm(s) === norm(hint.quote)) : -1;
  const shown = hitIndex >= 0 ? hitIndex : -1;

  return (
    <div className="card overflow-hidden">
      <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
        <span className="label">исходный конспект</span>
        <span className="num text-[10.5px] text-soft">{flat.length} зн.</span>
      </div>
      <div className="ruled max-h-[64vh] overflow-y-auto px-4 py-3 text-[13.5px] leading-8 text-ink/85">
        {hint && shown === -1 ? (
          <p className="mb-3 border-l-2 border-teacher bg-teacher/[0.05] px-2 py-1 text-[13px] leading-7">
            <span className="marker-hl">{hint.quote}</span>
          </p>
        ) : null}
        {sentences.map((s, i) => (
          <p key={i} className="m-0">
            {i === shown ? <span className="marker-hl">{s}</span> : s}{" "}
          </p>
        ))}
      </div>
    </div>
  );
}

export default function NoteView({
  note,
  questions,
  history,
}: {
  note: NoteData;
  questions: Q[];
  history: Attempt[];
}) {
  const initial = note.summary;
  const [mode, setMode] = useState<Mode>("normal");
  const [summary, setSummary] = useState<Summary | null>(initial ? shape(initial, "normal") : null);
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState<{ quote: string; key: string } | null>(null);
  const [rebuilding, setRebuilding] = useState(false);
  const [rebuildMsg, setRebuildMsg] = useState("");
  const router = useRouter();

  async function rebuild(next: Mode) {
    setMode(next);
    setBusy(true);
    try {
      const res = await fetch(`/api/notes/${note.id}/explain`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: next }),
      });
      const data = await res.json();
      if (data.ok) setSummary(data.summary as Summary);
      else if (initial) setSummary(shape(initial, next));
    } catch {
      if (initial) setSummary(shape(initial, next));
    }
    setBusy(false);
  }

  const date = new Date(note.createdAt).toLocaleDateString("ru-RU", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });

  return (
    <div className="grid gap-7 lg:grid-cols-[1.62fr_1fr]">
      {/* Левая колонка: объяснение + тест */}
      <div className="min-w-0">
        <Link href="/" className="label transition-colors hover:text-pen">
          ← все конспекты
        </Link>

        <header className="mt-3 border-b-2 border-ink pb-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="border border-ink/20 bg-card px-2 py-[3px] text-[11px] font-semibold uppercase tracking-[0.12em]">
              {note.subject}
            </span>
            <span className="num text-[11px] text-soft">#{String(note.id).padStart(3, "0")}</span>
            {note.githubPath ? <span className="num text-[11px] text-ok">↗ {note.githubPath}</span> : null}
          </div>
          <h1 className="mt-2.5 text-[30px] font-extrabold leading-[1.04] sm:text-[40px]">{note.title}</h1>
          <p className="label mt-2 normal-case tracking-[0.08em]">
            {date} · {summary?.stats.words ?? 0} слов · {questions.length} вопросов в тесте
          </p>
        </header>

        {/* 01 — объяснение */}
        <section id="obyasnenie" className="mt-8 scroll-mt-24">
          <div className="flex flex-wrap items-end justify-between gap-3 border-b-2 border-ink pb-2">
            <div className="flex items-baseline gap-3">
              <span className="num text-[11px] text-teacher">01</span>
              <h2 className="text-[19px] font-bold">Объяснение без воды</h2>
            </div>
            <div className="flex items-center gap-1.5">
              {MODES.map((m) => (
                <button
                  key={m.key}
                  onClick={() => rebuild(m.key)}
                  disabled={busy}
                  title={m.hint}
                  className={`rounded-[3px] border px-2.5 py-1 text-[12px] font-semibold transition-colors ${
                    mode === m.key
                      ? "border-ink bg-ink text-paper"
                      : "border-line bg-card text-soft hover:border-ink hover:text-ink"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <AnimatePresence mode="wait">
            {summary ? (
              <motion.div
                key={mode + (busy ? "-load" : "")}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2 }}
                className="mt-4 space-y-5"
              >
                <div className="card border-l-[3px] border-l-pen p-5">
                  <div className="label mb-2">суть темы</div>
                  <p className="text-[17px] font-medium leading-relaxed">{summary.essence}</p>
                </div>

                <div>
                  <div className="label mb-2">тезисы</div>
                  <ol className="space-y-2.5">
                    {summary.bullets.map((b, i) => (
                      <motion.li
                        key={b + i}
                        initial={{ opacity: 0, x: -8 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ duration: 0.26, delay: i * 0.04 }}
                        className="flex gap-3 border-b border-line pb-2.5"
                      >
                        <span className="num shrink-0 pt-[3px] text-[11px] text-teacher">
                          {String(i + 1).padStart(2, "0")}
                        </span>
                        <span className="text-[14.5px] leading-relaxed">{b}</span>
                      </motion.li>
                    ))}
                  </ol>
                </div>

                {summary.defs.length ? (
                  <div>
                    <div className="label mb-2">определения</div>
                    <dl className="space-y-2">
                      {summary.defs.map((d) => (
                        <div key={d.term} className="card px-4 py-3">
                          <dt className="text-[14px] font-bold">{d.term}</dt>
                          <dd className="m-0 mt-0.5 text-[13.5px] leading-relaxed text-ink/80">{d.text}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                ) : null}

                <div className="flex flex-wrap gap-6 pt-1">
                  {summary.terms.length ? (
                    <div className="min-w-0 flex-1 basis-[240px]">
                      <div className="label mb-2">термины</div>
                      <div className="flex flex-wrap gap-1.5">
                        {summary.terms.map((t) => (
                          <span
                            key={t}
                            className="border border-line bg-card px-2 py-[3px] text-[12.5px] font-medium"
                          >
                            {t}
                          </span>
                        ))}
                      </div>
                    </div>
                  ) : null}
                  {summary.dates.length ? (
                    <div className="min-w-0 flex-1 basis-[200px]">
                      <div className="label mb-2">даты</div>
                      <div className="flex flex-wrap gap-1.5">
                        {summary.dates.map((d) => (
                          <span key={d} className="num border border-teacher/40 bg-teacher/[0.06] px-2 py-[3px] text-[12.5px]">
                            {d}
                          </span>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </div>

                <div className="label">
                  {summary.stats.words} слов · {summary.stats.sentences} предложений · ~{summary.stats.minutes} мин
                  чтения
                </div>
              </motion.div>
            ) : (
              <p className="mt-4 text-[14px] text-soft">Конспект разбирается…</p>
            )}
          </AnimatePresence>
        </section>

        {/* 02 — тест */}
        <section id="test" className="mt-10 scroll-mt-24">
          <div className="flex items-end justify-between gap-4 border-b-2 border-ink pb-2">
            <div className="flex items-baseline gap-3">
              <span className="num text-[11px] text-teacher">02</span>
              <h2 className="text-[19px] font-bold">Проверка усвоения</h2>
            </div>
            <button
              className="label transition-colors hover:text-pen"
              disabled={rebuilding}
              onClick={async () => {
                setRebuilding(true);
                setRebuildMsg("");
                setHint(null);
                try {
                  const res = await fetch(`/api/notes/${note.id}/rebuild`, { method: "POST" });
                  const data = await res.json();
                  if (data.ok) router.refresh();
                  else setRebuildMsg(data.error || "Не удалось.");
                } catch {
                  setRebuildMsg("Нет связи с сервером.");
                }
                setRebuilding(false);
              }}
              title="Собрать новые вопросы из текста конспекта"
            >
              {rebuilding ? "пересобираем…" : `пересобрать тест · ${questions.length} вопросов`}
            </button>
          </div>

          {rebuildMsg ? (
            <p className="mt-2 border-l-2 border-teacher bg-teacher/[0.06] px-3 py-1.5 text-[13px] text-teacher">
              {rebuildMsg}
            </p>
          ) : null}

          <Quiz
            key={questions.map((q) => q.id).join("-")}
            noteId={note.id}
            questions={questions}
            history={history}
            onHint={setHint}
          />
        </section>
      </div>

      {/* Правая колонка: исходник, подсвечивается в момент подсказки */}
      <aside className="min-w-0 lg:sticky lg:top-[74px] lg:self-start">
        <SourcePanel text={note.sourceText} hint={hint} />
        <p className="label mt-3 leading-relaxed">
          подсказки в тесте берутся дословно отсюда — жёлтой подсветкой отмечается нужное слово
        </p>
      </aside>
    </div>
  );
}
