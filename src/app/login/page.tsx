"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";

const ACCOUNTS = [
  { login: "alina", pass: "alina-1234", name: "Алина", subject: "История" },
  { login: "boris", pass: "boris-1234", name: "Борис", subject: "Обществознание" },
  { login: "vera", pass: "vera-1234", name: "Вера", subject: "Литература" },
  { login: "denis", pass: "denis-1234", name: "Денис", subject: "Биология" },
];

export default function LoginPage() {
  const router = useRouter();
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ login, password }),
    });
    setBusy(false);
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setError(d.error ?? "Ошибка входа");
      return;
    }
    router.push("/");
    router.refresh();
  }

  return (
    <main className="min-h-screen lg:grid lg:grid-cols-[1.05fr_1fr]">
      <div className="margin-rule" />
      <div className="margin-label">
        <span>Конспект · разбор · тест</span>
      </div>

      {/* Левая половина — фотография рабочего стола */}
      <section className="relative hidden lg:block overflow-hidden">
        <Image
          src="/images/desk.jpg"
          alt="Раскрытая тетрадь в клетку и красная ручка на столе"
          fill
          priority
          className="object-cover"
          style={{ filter: "saturate(0.85) contrast(1.04)" }}
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(105deg, rgba(243,237,227,0.18) 0%, rgba(243,237,227,0) 38%, rgba(26,23,20,0.62) 100%)",
          }}
        />
        <div className="absolute top-9 left-9">
          <span
            className="font-mono2 text-[10px] uppercase tracking-[0.34em] px-2.5 py-1.5"
            style={{ background: "var(--red)", color: "#faf7f1" }}
          >
            ИИ · OpenRouter
          </span>
        </div>
        <div className="absolute bottom-0 left-0 right-0 p-10">
          <p
            className="font-display text-[#f7f2ea] leading-[1.04] text-[52px] tracking-tight"
            style={{ textShadow: "0 2px 28px rgba(0,0,0,.5)" }}
          >
            Конспект — в разбор,
            <br />
            <em className="text-[#f0b8b2]">разбор — в тест.</em>
          </p>
          <p className="font-mono2 mt-5 text-[11px] tracking-[0.26em] uppercase text-[#e8e0d4]/85">
            ИИ читает ваш текст и цитирует его же в подсказках
          </p>
        </div>
      </section>

      {/* Правая половина — вход */}
      <section className="flex items-center justify-center px-6 py-14 lg:py-10 lg:pl-16 lg:pr-12">
        <div className="w-full max-w-[430px]">
          <div className="label mb-3">Вход · 4 места</div>
          <h1 className="font-display text-[58px] leading-[0.92] tracking-tight">
            Тетрадь
            <span style={{ color: "var(--red)" }}>.</span>
          </h1>
          <p className="mt-4 text-[15.5px] leading-relaxed" style={{ color: "var(--graphite)" }}>
            У каждого свой пароль: свои конспекты, свой разбор, своя статистика.
          </p>

          <form onSubmit={submit} className="mt-7 space-y-3">
            <div>
              <div className="label mb-1.5">Логин</div>
              <input
                className="field font-mono2"
                value={login}
                onChange={(e) => setLogin(e.target.value)}
                placeholder="alina"
                autoComplete="username"
                required
              />
            </div>
            <div>
              <div className="label mb-1.5">Пароль</div>
              <input
                className="field font-mono2"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                autoComplete="current-password"
                required
              />
            </div>
            {error && (
              <div className="marginal" style={{ fontSize: 14 }}>
                {error}
              </div>
            )}
            <button className="btn-ink w-full" disabled={busy}>
              {busy ? "Проверяем…" : "Открыть тетрадь"}
            </button>
            <div className="label text-center pt-1">enter · чтобы войти</div>
          </form>

          <div className="mt-8 rule-top pt-5">
            <div className="head-rule mb-3">
              <span className="label">Доступ · нажмите, чтобы подставить</span>
            </div>
            <ul className="space-y-2">
              {ACCOUNTS.map((a) => (
                <li key={a.login}>
                  <button
                    type="button"
                    onClick={() => {
                      setLogin(a.login);
                      setPassword(a.pass);
                      setError("");
                    }}
                    className="opt sheet-hover"
                  >
                    <span
                      className="key"
                      style={{
                        background: "var(--ink)",
                        color: "var(--paper-hi)",
                        borderColor: "var(--ink)",
                      }}
                    >
                      {a.name[0]}
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="flex items-baseline justify-between gap-2">
                        <span className="font-mono2 text-[13px]">{a.login}</span>
                        <span
                          className="font-mono2 text-[11.5px]"
                          style={{ color: "var(--red)" }}
                        >
                          {a.pass}
                        </span>
                      </span>
                      <span
                        className="block text-[12.5px] mt-0.5"
                        style={{ color: "var(--graphite)" }}
                      >
                        {a.name} · {a.subject}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </main>
  );
}
