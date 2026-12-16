"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";

type NoteItem = {
  id: number;
  title: string;
  subject: string;
  createdAt: string;
  words: number;
  terms: number;
  questions: number;
  best: { score: number; total: number; at: string } | null;
  githubPath: string | null;
  attempts: number;
};

type Props = { notes: NoteItem[]; fullName: string; attemptsTotal: number };

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString("ru-RU", { day: "2-digit", month: "short", year: "numeric" });
}

export default function Dashboard({ notes, fullName, attemptsTotal }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(notes.length === 0);
  const [title, setTitle] = useState("");
  const [subject, setSubject] = useState("");
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const [gh, setGh] = useState<{ configured: boolean; repo: string | null; hasToken: boolean } | null>(null);
  const [syncMsg, setSyncMsg] = useState("");
  const [syncBusy, setSyncBusy] = useState("");

  useEffect(() => {
    fetch("/api/sync")
      .then((r) => r.json())
      .then(setGh)
      .catch(() => setGh({ configured: false, repo: null, hasToken: false }));
  }, []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, subject, text }),
      });
      const data = await res.json();
      if (!data.ok) {
        setError(data.error || "Не удалось сохранить.");
        setBusy(false);
        return;
      }
      router.push(`/note/${data.id}`);
    } catch {
      setError("Сеть недоступна.");
      setBusy(false);
    }
  }

  async function sync(action: "push" | "pull") {
    setSyncBusy(action);
    setSyncMsg("");
    try {
      const res = await fetch("/api/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      setSyncMsg(data.message || data.error || "Готово.");
    } catch {
      setSyncMsg("Не удалось связаться с GitHub.");
    }
    setSyncBusy("");
    router.refresh();
  }

  async function remove(id: number) {
    if (!confirm("Удалить конспект вместе с тестом?")) return;
    await fetch(`/api/notes/${id}`, { method: "DELETE" });
    router.refresh();
  }

  const totalTerms = notes.reduce((a, n) => a + n.terms, 0);

  return (
    <div className="space-y-10">
      {/* Шапка-баннер */}
      <section className="relative overflow-hidden border border-line bg-ink">
        <img
          src="images/pen.jpg"
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full object-cover object-right opacity-75"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#17181C]/95 via-[#17181C]/78 to-[#17181C]/25" />
        <div className="relative px-6 py-7 sm:px-9 sm:py-10">
          <div className="label text-marker!">рабочий лист · {fmtDate(new Date().toISOString())}</div>
          <h1 className="mt-2.5 max-w-[640px] text-[28px] font-extrabold text-paper sm:text-[38px]">
            Объяснить коротко.
            <br />
            Проверить тестом.
          </h1>
          <p className="mt-3 max-w-[520px] text-[14px] leading-relaxed text-paper/75">
            Привет, {fullName.split(" ")[0]}. В конспектах {notes.length} тем, {totalTerms} терминов и{" "}
            {attemptsTotal} пройденных {attemptsTotal === 1 ? "тест" : attemptsTotal < 5 ? "теста" : "тестов"}.
            Каждый ответ проверяется по фразе из исходника.
          </p>
        </div>
      </section>

      {/* Новый конспект */}
      <section id="novyy" className="scroll-mt-24">
        <div className="flex items-end justify-between gap-4 border-b-2 border-ink pb-2">
          <div className="flex items-baseline gap-3">
            <span className="num text-[11px] text-teacher">02</span>
            <h2 className="text-[19px] font-bold">Новый конспект</h2>
          </div>
          <button className="btn btn-ghost py-[6px]! text-[12.5px]!" onClick={() => setOpen((v) => !v)}>
            {open ? "свернуть" : "вставить текст"}
          </button>
        </div>

        {open ? (
          <motion.form
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22 }}
            onSubmit={create}
            className="card mt-4 p-5 sm:p-6"
          >
            <div className="grid gap-3 sm:grid-cols-[1.6fr_1fr]">
              <div>
                <label className="label mb-1.5 block" htmlFor="t">
                  тема
                </label>
                <input
                  id="t"
                  className="field"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Великие реформы Александра II"
                  required
                />
              </div>
              <div>
                <label className="label mb-1.5 block" htmlFor="s">
                  предмет
                </label>
                <input
                  id="s"
                  className="field"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="История России"
                />
              </div>
            </div>

            <div className="mt-3">
              <label className="label mb-1.5 block" htmlFor="txt">
                текст конспекта · минимум 120 знаков
              </label>
              <textarea
                id="txt"
                className="field ruled h-56 resize-y leading-8"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={
                  "Вставьте запись лекции или свой конспект целиком…\n\nНапример: Крестьянская реформа была объявлена Манифестом 19 февраля 1861 года. Крестьяне получали личную свободу, а землю выкупали у помещика…"
                }
                required
              />
            </div>

            {error ? (
              <p className="mt-3 border-l-2 border-teacher bg-teacher/[0.07] px-3 py-2 text-[13px] text-teacher">
                {error}
              </p>
            ) : null}

            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button type="submit" disabled={busy} className="btn btn-pen">
                {busy ? "систематизируем…" : "систематизировать и собрать тест"}
              </button>
              <span className="label">
                {busy ? "читаем → сжимаем → ставим вопросы" : "на выходе: тезисы, термины, 8 вопросов"}
              </span>
            </div>
          </motion.form>
        ) : null}
      </section>

      {/* Список конспектов */}
      <section id="konspety" className="scroll-mt-24">
        <div className="flex items-end justify-between gap-4 border-b-2 border-ink pb-2">
          <div className="flex items-baseline gap-3">
            <span className="num text-[11px] text-teacher">01</span>
            <h2 className="text-[19px] font-bold">Конспекты</h2>
          </div>
          <span className="label">{notes.length} шт.</span>
        </div>

        {notes.length === 0 ? (
          <div className="card mt-4 overflow-hidden">
            <div className="grid sm:grid-cols-[1.1fr_1fr]">
              <div className="p-6 sm:p-8">
                <h3 className="text-[20px] font-bold">Тетрадь пока пустая</h3>
                <p className="mt-2 max-w-[380px] text-[14px] leading-relaxed text-soft">
                  Вставьте запись лекции — ПОЛЕ выделит тезисы, объяснит тему в двух абзацах и соберёт тест на восемь
                  вопросов с подсказками прямо из вашего текста.
                </p>
                <button className="btn btn-ink mt-5" onClick={() => setOpen(true)}>
                  вставить первый конспект
                </button>
              </div>
              <img
                src="images/stack.jpg"
                alt="Стопка карточек с конспектами"
                className="h-52 w-full object-cover sm:h-full"
              />
            </div>
          </div>
        ) : (
          <ul className="mt-1">
            {notes.map((n, i) => {
              const pct = n.best ? Math.round((n.best.score / Math.max(n.best.total, 1)) * 100) : null;
              return (
                <motion.li
                  key={n.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.24, delay: Math.min(i * 0.04, 0.24) }}
                  className="group relative border-b border-line"
                >
                  <div className="flex flex-wrap items-baseline gap-x-4 gap-y-2 py-4 pl-1 pr-1 transition-colors group-hover:bg-card sm:pl-3">
                    <span className="num w-7 shrink-0 text-[11px] text-soft">
                      {String(i + 1).padStart(2, "0")}
                    </span>

                    <a href={`/note/${n.id}`} className="min-w-0 flex-1 basis-[260px]">
                      <span className="block text-[17px] font-semibold leading-snug transition-colors group-hover:text-pen">
                        {n.title}
                      </span>
                      <span className="label mt-1 block normal-case tracking-[0.06em]">
                        {n.subject} · {n.words} слов · {n.terms} терминов · {n.questions} вопросов
                        {n.githubPath ? " · в GitHub" : ""}
                      </span>
                    </a>

                    <div className="flex items-center gap-4">
                      <div className="text-right">
                        <div className="num text-[13px] font-medium">
                          {n.best ? `${n.best.score}/${n.best.total}` : "—"}
                        </div>
                        <div className="label">{n.best ? `лучший ${pct}%` : "тест не пройден"}</div>
                      </div>
                      {n.best ? (
                        <div
                          className={`num grid h-9 w-9 place-items-center rounded-full border text-[13px] font-bold ${
                            pct && pct >= 75
                              ? "border-ok/40 text-ok"
                              : pct && pct >= 60
                                ? "border-ink/30 text-ink"
                                : "border-teacher/50 text-teacher"
                          }`}
                          title="лучший результат"
                        >
                          {pct && pct >= 90 ? 5 : pct && pct >= 75 ? 4 : pct && pct >= 60 ? 3 : 2}
                        </div>
                      ) : null}
                      <a href={`/note/${n.id}`} className="btn btn-ghost px-3! py-[7px]! text-[12.5px]!">
                        открыть
                      </a>
                      <button
                        onClick={() => remove(n.id)}
                        className="grid h-8 w-8 place-items-center rounded-[3px] border border-transparent text-[15px] text-soft transition-colors hover:border-teacher/40 hover:text-teacher"
                        title="Удалить"
                        aria-label={`Удалить конспект ${n.title}`}
                      >
                        ×
                      </button>
                    </div>
                  </div>
                </motion.li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Хранилище на GitHub */}
      <section id="hranilishche" className="scroll-mt-24">
        <div className="flex items-end justify-between gap-4 border-b-2 border-ink pb-2">
          <div className="flex items-baseline gap-3">
            <span className="num text-[11px] text-teacher">03</span>
            <h2 className="text-[19px] font-bold">Хранилище</h2>
          </div>
          <span className="label">github contents api</span>
        </div>

        <div className="card mt-4 grid gap-5 p-5 sm:grid-cols-[1.3fr_1fr] sm:p-6">
          <div>
            <div className="flex items-center gap-2">
              <span
                className={`inline-block h-2.5 w-2.5 rounded-full ${gh?.configured ? "bg-ok" : "bg-teacher"}`}
                aria-hidden="true"
              />
              <span className="text-[14.5px] font-semibold">
                {gh === null
                  ? "проверяем подключение…"
                  : gh.configured
                    ? `Репозиторий подключён: ${gh.repo}`
                    : "Локальная реплика PostgreSQL"}
              </span>
            </div>
            <p className="mt-2 text-[13.5px] leading-relaxed text-soft">
              Пароли и результаты тестов всегда живут в PostgreSQL (хэш scrypt). Конспекты дублируются markdown-файлами
              в <span className="num text-ink">notes/</span> репозитория: push отправляет, pull подтягивает новые файлы
              в вашу тетрадь.
            </p>
            {!gh?.configured && gh !== null ? (
              <p className="num mt-3 border-l-2 border-pen bg-pen/[0.05] px-3 py-2 text-[12px] leading-relaxed text-ink/80">
                GITHUB_TOKEN=ghp_…
                <br />
                GITHUB_REPO=ваш-логин/конспекты
              </p>
            ) : null}
          </div>

          <div className="flex flex-col gap-2.5">
            <button className="btn btn-ink" disabled={!!syncBusy} onClick={() => sync("push")}>
              {syncBusy === "push" ? "отправляем…" : "запушить конспекты"}
            </button>
            <button className="btn btn-ghost" disabled={!!syncBusy} onClick={() => sync("pull")}>
              {syncBusy === "pull" ? "читаем репозиторий…" : "подтянуть из репозитория"}
            </button>
            {syncMsg ? (
              <p className="border-l-2 border-teacher/70 bg-teacher/[0.05] px-3 py-2 text-[12.5px] leading-relaxed text-ink/80">
                {syncMsg}
              </p>
            ) : (
              <p className="label">статус синхронизации появится здесь</p>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
