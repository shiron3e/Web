"use client";

import { useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";

type Q = { id: number; kind: "cloze" | "boolean"; prompt: string; options: string[] };
type Verdict = { correct: boolean; answer: string; quote: string; key: string };
type AnswerRec = { qid: number; given: string; correct: boolean };
type Attempt = { id: number; score: number; total: number; createdAt: string };
type Result = { score: number; total: number; grade: number; misses: { prompt: string; given: string; answer: string; quote: string }[] };

const LETTERS = ["А", "Б", "В", "Г"];

/* Рисует от руки: кружок учителя вокруг ответа или косую за ошибку */
function PenMark({ kind }: { kind: "ok" | "bad" }) {
  const d =
    kind === "ok"
      ? "M 12 32 C 6 16, 26 6, 52 6 C 76 6, 96 14, 94 30 C 92 46, 68 55, 44 54 C 22 53, 6 46, 9 30 C 11 18, 24 11, 38 8"
      : "M 6 7 C 34 21, 60 37, 96 55";
  return (
    <svg
      className="pointer-events-none absolute -inset-[7px] h-[calc(100%+14px)] w-[calc(100%+14px)] overflow-visible"
      viewBox="0 0 100 60"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <motion.path
        d={d}
        fill="none"
        stroke="#E03A21"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
        initial={{ pathLength: 0, opacity: 0.9 }}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={{ duration: 0.42, ease: "easeInOut" }}
      />
    </svg>
  );
}

function Stamp({ grade }: { grade: number }) {
  return (
    <svg viewBox="0 0 130 130" className="stamp h-[128px] w-[128px] mix-blend-multiply" aria-label={`Оценка ${grade}`}>
      <circle cx="65" cy="65" r="57" fill="none" stroke="#E03A21" strokeWidth="4.5" opacity="0.92" />
      <circle cx="65" cy="65" r="49" fill="none" stroke="#E03A21" strokeWidth="1.4" strokeDasharray="3 6" opacity="0.85" />
      <text
        x="65"
        y="63"
        textAnchor="middle"
        dominantBaseline="central"
        fontFamily="Unbounded, sans-serif"
        fontWeight="800"
        fontSize="52"
        fill="#E03A21"
      >
        {grade}
      </text>
      <text
        x="65"
        y="97"
        textAnchor="middle"
        fontFamily="JetBrains Mono, monospace"
        fontSize="8.5"
        letterSpacing="2.4"
        fill="#E03A21"
      >
        ПОЛЕ
      </text>
    </svg>
  );
}

function PromptText({ text }: { text: string }) {
  const parts = text.split("______");
  return (
    <p className="text-[16.5px] leading-[1.75] sm:text-[17.5px]">
      {parts.map((p, i) => (
        <span key={i}>
          {p}
          {i < parts.length - 1 ? (
            <span className="mx-1.5 inline-block min-w-[104px] border-b-2 border-teacher px-3 text-center font-semibold text-teacher">
              ?
            </span>
          ) : null}
        </span>
      ))}
    </p>
  );
}

function HintQuote({ quote, keyWord }: { quote: string; keyWord: string }) {
  let body: React.ReactNode = quote;
  if (keyWord) {
    const lower = quote.toLowerCase();
    const k = keyWord.toLowerCase();
    let i = lower.indexOf(k);
    while (i !== -1) {
      const before = quote[i - 1];
      const after = quote[i + k.length];
      const word = (c?: string) => !!c && /[a-zа-яё0-9]/i.test(c);
      if (!word(before) && !word(after)) break;
      i = lower.indexOf(k, i + 1);
    }
    if (i !== -1) {
      body = (
        <>
          {quote.slice(0, i)}
          <span className="marker-hl">{quote.slice(i, i + keyWord.length)}</span>
          {quote.slice(i + keyWord.length)}
        </>
      );
    }
  }
  return <p className="mt-2 text-[15.5px] leading-[1.7]">{body}</p>;
}

export default function Quiz({
  noteId,
  questions,
  history,
  onHint,
}: {
  noteId: number;
  questions: Q[];
  history: Attempt[];
  onHint: (h: { quote: string; key: string } | null) => void;
}) {
  const [phase, setPhase] = useState<"intro" | "run" | "done">("intro");
  const [idx, setIdx] = useState(0);
  const [chosen, setChosen] = useState<string | null>(null);
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [answers, setAnswers] = useState<AnswerRec[]>([]);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (!questions.length) {
    return (
      <div className="card mt-4 p-5 text-[14px] text-soft">
        Тест ещё не собран: конспект слишком короткий, чтобы из него получились вопросы. Допишите запись лекции и
        создайте конспект заново.
      </div>
    );
  }

  const q = questions[idx];
  const isLast = idx === questions.length - 1;

  async function answer(option: string) {
    if (verdict || busy) return;
    setChosen(option);
    setBusy(true);
    try {
      const res = await fetch(`/api/quiz/${noteId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionId: q.id, given: option }),
      });
      const data = await res.json();
      if (!data.ok) {
        setError(data.error || "Не удалось проверить ответ.");
        setBusy(false);
        return;
      }
      const v: Verdict = { correct: data.correct, answer: data.answer, quote: data.quote, key: data.key };
      setVerdict(v);
      setAnswers((a) => [...a, { qid: q.id, given: option, correct: v.correct }]);
      onHint({ quote: data.quote, key: data.key });
    } catch {
      setError("Нет связи с сервером — ответ не проверен.");
    }
    setBusy(false);
  }

  function next() {
    setVerdict(null);
    setChosen(null);
    onHint(null);
    if (isLast) void finish([...answers]);
    else setIdx((i) => i + 1);
  }

  async function finish(list: AnswerRec[]) {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/quiz/${noteId}/finish`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers: list }),
      });
      const data = await res.json();
      if (!data.ok) {
        setError(data.error || "Не удалось сохранить результат.");
        setBusy(false);
        return;
      }
      setResult({
        score: data.score,
        total: data.total,
        grade: data.grade,
        misses: data.misses || [],
      });
      setPhase("done");
    } catch {
      setError("Нет связи с сервером.");
    }
    setBusy(false);
  }

  function restart() {
    setPhase("run");
    setIdx(0);
    setChosen(null);
    setVerdict(null);
    setAnswers([]);
    setResult(null);
    setError("");
    onHint(null);
  }

  const correctCount = answers.filter((a) => a.correct).length;

  return (
    <div className="mt-4">
      <AnimatePresence mode="wait">
        {phase === "intro" ? (
          <motion.div
            key="intro"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.22 }}
            className="card overflow-hidden"
          >
            <div className="relative bg-ink">
              <img src="images/pen.jpg" alt="" aria-hidden="true" className="h-32 w-full object-cover opacity-70" />
              <div className="absolute inset-0 bg-gradient-to-r from-[#17181C]/92 to-transparent" />
              <div className="absolute inset-0 flex flex-col justify-center px-5">
                <span className="label text-marker!">экзаменационный лист</span>
                <span className="mt-1 font-display text-[22px] font-extrabold text-paper">
                  {questions.length} вопросов
                </span>
              </div>
            </div>
            <div className="p-5">
              <p className="max-w-[560px] text-[14.5px] leading-relaxed text-ink/85">
                Отвечайте наугад нельзя: после каждого ответа — подсказка дословно из вашего конспекта. Если ответ
                неверный, увидите фразу, в которой спрятано нужное слово.
              </p>
              <ul className="mt-3 space-y-1 text-[13.5px] text-soft">
                <li>· «вставь недостающее» — 4 варианта, один верный</li>
                <li>· «верно / неверно» — утверждение из конспекта, иногда с подменой термина</li>
              </ul>
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <button className="btn btn-pen" onClick={() => setPhase("run")}>
                  начать тест
                </button>
                <span className="label">оценка 5 → от 90% верных</span>
              </div>
            </div>
          </motion.div>
        ) : null}

        {phase === "run" ? (
          <motion.div
            key={`q-${idx}`}
            initial={{ opacity: 0, x: 16 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -16 }}
            transition={{ duration: 0.22 }}
          >
            <div className="flex items-center gap-3 border-b border-line pb-2">
              <span className="num text-[11px] text-teacher">
                {String(idx + 1).padStart(2, "0")} / {String(questions.length).padStart(2, "0")}
              </span>
              <div className="h-[3px] flex-1 bg-line">
                <motion.div
                  className="h-full bg-ink"
                  initial={false}
                  animate={{ width: `${((idx + (verdict ? 1 : 0)) / questions.length) * 100}%` }}
                  transition={{ duration: 0.3 }}
                />
              </div>
              <span className="num text-[11px] text-soft">верно {correctCount}</span>
            </div>

            <div className="card mt-3 p-5">
              <div className="label mb-2.5">
                {q.kind === "cloze" ? "вставь недостающее" : "верно или неверно"}
              </div>
              <PromptText text={q.prompt} />

              <div className={`mt-5 grid gap-2.5 ${q.kind === "boolean" ? "grid-cols-2" : "grid-cols-1 sm:grid-cols-2"}`}>
                {q.options.map((opt, i) => {
                  const isChosen = chosen === opt;
                  const isAnswer = verdict && opt === verdict.answer;
                  const showMark = verdict && isChosen;
                  return (
                    <button
                      key={opt + i}
                      onClick={() => answer(opt)}
                      disabled={!!verdict || busy}
                      className={`relative flex items-center gap-3 rounded-[3px] border px-3.5 py-3 text-left transition-colors ${
                        verdict
                          ? isAnswer
                            ? "border-ok bg-ok/[0.07]"
                            : isChosen
                              ? "border-line bg-paper"
                              : "border-line bg-paper opacity-60"
                          : "border-line bg-paper hover:border-pen hover:bg-pen/[0.04]"
                      }`}
                    >
                      <span
                        className={`num grid h-6 w-6 shrink-0 place-items-center rounded-full border text-[11px] font-bold ${
                          verdict && isAnswer ? "border-ok text-ok" : "border-ink/30 text-soft"
                        }`}
                      >
                        {q.kind === "boolean" ? (i === 0 ? "✓" : "×") : LETTERS[i]}
                      </span>
                      <span className="text-[14.5px] font-medium leading-snug">{opt}</span>
                      {showMark ? <PenMark kind={verdict?.correct ? "ok" : "bad"} /> : null}
                    </button>
                  );
                })}
              </div>

              {error ? (
                <p className="mt-3 border-l-2 border-teacher bg-teacher/[0.07] px-3 py-2 text-[13px] text-teacher">
                  {error}
                </p>
              ) : null}
            </div>

            <AnimatePresence>
              {verdict ? (
                <motion.div
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.26 }}
                  className={`mt-3 border-l-[3px] bg-card px-4 py-3.5 ${
                    verdict.correct ? "border-l-ok" : "border-l-teacher"
                  }`}
                >
                  <div className={`label ${verdict.correct ? "text-ok!" : "text-teacher!"}`}>
                    {verdict.correct
                      ? "верно — это прямо сказано в конспекте"
                      : "неверно — вот фраза из конспекта"}
                  </div>
                  <HintQuote quote={verdict.quote} keyWord={verdict.key} />
                  {!verdict.correct ? (
                    <p className="mt-2 text-[13.5px] text-soft">
                      Правильный ответ: <span className="font-semibold text-ink">{verdict.answer}</span>
                    </p>
                  ) : null}
                  <button className="btn btn-ink mt-3.5" onClick={next} disabled={busy}>
                    {busy ? "сохраняем…" : isLast ? "показать результат" : "дальше"}
                  </button>
                </motion.div>
              ) : null}
            </AnimatePresence>
          </motion.div>
        ) : null}

        {phase === "done" && result ? (
          <motion.div
            key="result"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.26 }}
            className="card ruled mt-0 p-5 sm:p-7"
          >
            <div className="flex flex-wrap items-start justify-between gap-6">
              <div>
                <div className="label">лист с результатом</div>
                <div className="mt-2 font-display text-[44px] font-extrabold leading-none">
                  {result.score}
                  <span className="text-soft">/{result.total}</span>
                </div>
                <p className="mt-2 max-w-[380px] text-[14.5px] leading-relaxed text-ink/85">
                  {result.grade === 5
                    ? "Тема усвоена: ошибок почти нет, подсказки понадобились редко."
                    : result.grade === 4
                      ? "Хорошо. Разберите пропущенные фразы — и тема закрыта."
                      : result.grade === 3
                        ? "Есть пробелы. Прочитайте подсказки ниже и пройдите тест ещё раз."
                        : "Стоит перечитать конспект: ниже — фразы, в которых спрятаны ответы."}
                </p>
                <div className="mt-4 flex flex-wrap gap-2.5">
                  <button className="btn btn-pen" onClick={restart}>
                    пройти ещё раз
                  </button>
                  <Link href="/" className="btn btn-ghost">
                    к конспектам
                  </Link>
                </div>
              </div>
              <Stamp grade={result.grade} />
            </div>

            {result.misses.length ? (
              <div className="mt-7">
                <div className="label mb-2.5 text-teacher!">разбор ошибок · фразы из конспекта</div>
                <ul className="space-y-3">
                  {result.misses.map((m, i) => (
                    <motion.li
                      key={i}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.08 * i }}
                      className="border-b border-line pb-3"
                    >
                      <div className="text-[14px] font-semibold">{m.prompt}</div>
                      <p className="mt-1.5 text-[14px] leading-relaxed text-ink/85">
                        <span className="marker-hl">{m.quote}</span>
                      </p>
                      <div className="label mt-1.5 normal-case tracking-[0.06em]">
                        ваш ответ: <span className="text-teacher">{m.given}</span> · верно:{" "}
                        <span className="text-ok">{m.answer}</span>
                      </div>
                    </motion.li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="mt-6 border-l-2 border-ok bg-ok/[0.05] px-4 py-3 text-[14.5px]">
                Ни одной ошибки — все ответы совпали с конспектом.
              </p>
            )}

            {history.length ? (
              <div className="mt-7">
                <div className="label mb-2">попытки</div>
                <table className="w-full text-[13.5px]">
                  <thead>
                    <tr className="label border-b border-line text-left">
                      <th className="py-1.5 font-normal">дата</th>
                      <th className="py-1.5 font-normal">результат</th>
                      <th className="py-1.5 text-right font-normal">оценка</th>
                    </tr>
                  </thead>
                  <tbody className="num">
                    {history.map((h) => {
                      const p = Math.round((h.score / Math.max(h.total, 1)) * 100);
                      return (
                        <tr key={h.id} className="border-b border-line/70">
                          <td className="py-1.5 text-soft">
                            {new Date(h.createdAt).toLocaleDateString("ru-RU", {
                              day: "2-digit",
                              month: "2-digit",
                              year: "2-digit",
                            })}{" "}
                            {new Date(h.createdAt).toLocaleTimeString("ru-RU", {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </td>
                          <td className="py-1.5">
                            {h.score}/{h.total} · {p}%
                          </td>
                          <td className="py-1.5 text-right font-bold">
                            {p >= 90 ? 5 : p >= 75 ? 4 : p >= 60 ? 3 : 2}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : null}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
