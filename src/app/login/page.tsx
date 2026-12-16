"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Logo } from "@/components/shell";

const DEMO = [
  { username: "anya", fullName: "Аня Ковалёва", password: "Reforma1861", subject: "История" },
  { username: "boris", fullName: "Боря Ильин", password: "Fotosintez22", subject: "Биология" },
  { username: "victor", fullName: "Витя Громов", password: "Sortirovka7", subject: "Информатика" },
  { username: "dasha", fullName: "Даша Мельник", password: "Algoritmy24", subject: "Информатика" },
];

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (!data.ok) {
        setError(data.error || "Не удалось войти.");
        setBusy(false);
        return;
      }
      router.push("/");
      router.refresh();
    } catch {
      setError("Нет связи с сервером. Попробуйте ещё раз.");
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-screen grid-cols-1 lg:grid-cols-[1.05fr_1fr]">
      {/* Левая створка: стол с тетрадью */}
      <div className="relative min-h-[220px] overflow-hidden bg-ink lg:min-h-screen">
        <img
          src="images/desk.jpg"
          alt="Тетрадь с конспектом и шариковая ручка на столе"
          className="absolute inset-0 h-full w-full object-cover opacity-90"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#17181C]/88 via-[#17181C]/35 to-[#17181C]/25" />
        <div className="relative flex h-full flex-col justify-between p-6 sm:p-9">
          <div className="flex items-center gap-3 text-paper">
            <span className="grid h-9 w-9 place-items-center bg-paper/95">
              <Logo size={26} />
            </span>
            <span className="font-display text-[15px] font-extrabold tracking-[0.2em]">ПОЛЕ</span>
          </div>

          <div className="max-w-[560px]">
            <div className="label text-marker!">конспект → объяснение → тест</div>
            <h1 className="mt-3 text-[34px] font-extrabold text-paper sm:text-[46px] lg:text-[54px]">
              Конспект,
              <br />
              который объясняет
              <br />
              <span className="text-marker">себя сам</span>
            </h1>
            <p className="mt-4 max-w-[440px] text-[14.5px] leading-relaxed text-paper/75">
              Вставьте запись лекции — ПОЛЕ разложит её на тезисы, даст короткое объяснение без воды и сразу
              соберёт тест. За каждым ответом стоит фраза из вашего же конспекта.
            </p>
          </div>

          <div className="hidden gap-6 text-paper/60 sm:flex">
            <span className="label text-paper/55!">4 пользователя</span>
            <span className="label text-paper/55!">8 вопросов на тему</span>
            <span className="label text-paper/55!">подсказка из исходника</span>
          </div>
        </div>
      </div>

      {/* Правая створка: вход */}
      <div className="flex items-center justify-center bg-card px-5 py-10 sm:px-10">
        <div className="w-full max-w-[430px]">
          <div className="label">вход в тетрадь</div>
          <h2 className="mt-2 text-[26px] font-bold">Кто пишет конспект?</h2>

          <div className="mt-5 grid grid-cols-2 gap-2">
            {DEMO.map((d) => {
              const active = username === d.username;
              return (
                <button
                  key={d.username}
                  type="button"
                  onClick={() => {
                    setUsername(d.username);
                    setPassword(d.password);
                    setError("");
                  }}
                  className={`rounded-[3px] border px-3 py-2.5 text-left transition-all ${
                    active
                      ? "border-pen bg-pen/[0.06] shadow-[0_0_0_3px_rgba(43,58,201,0.12)]"
                      : "border-line bg-paper hover:border-ink/40"
                  }`}
                >
                  <span className="block text-[13.5px] font-semibold leading-tight">{d.fullName}</span>
                  <span className="label mt-1 block">@{d.username} · {d.subject}</span>
                </button>
              );
            })}
          </div>

          <form onSubmit={submit} className="mt-5 space-y-3">
            <div>
              <label className="label mb-1.5 block" htmlFor="login">
                логин
              </label>
              <input
                id="login"
                className="field font-mono"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="anya"
                autoComplete="username"
              />
            </div>
            <div>
              <label className="label mb-1.5 block" htmlFor="pw">
                пароль
              </label>
              <input
                id="pw"
                type="password"
                className="field font-mono"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                autoComplete="current-password"
              />
            </div>

            {error ? (
              <p className="border-l-2 border-teacher bg-teacher/[0.07] px-3 py-2 text-[13px] text-teacher">{error}</p>
            ) : null}

            <button type="submit" disabled={busy} className="btn btn-ink w-full">
              {busy ? "открываем…" : "открыть тетрадь"}
            </button>
          </form>

          <div className="mt-6 border-t border-line pt-4">
            <div className="label mb-2">доступы (у каждого свой пароль)</div>
            <table className="w-full text-[12.5px]">
              <tbody className="num">
                {DEMO.map((d) => (
                  <tr key={d.username} className="border-b border-line/70 last:border-0">
                    <td className="py-1.5 pr-3 text-soft">{d.username}</td>
                    <td className="py-1.5 text-ink">{d.password}</td>
                    <td className="py-1.5 text-right text-soft">{d.fullName.split(" ")[0]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-3 text-[12px] leading-relaxed text-soft">
              Пароли хранятся в PostgreSQL как хэш scrypt; конспекты синхронизируются с репозиторием GitHub через
              Contents API.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
