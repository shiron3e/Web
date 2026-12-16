"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";

export function Logo({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <rect x="4.5" y="3.5" width="31" height="33" rx="2.5" fill="#FBF8F0" stroke="#17181C" strokeWidth="2" />
      <path d="M13 4v32" stroke="#E03A21" strokeWidth="2" strokeLinecap="round" />
      <path d="M17.5 12.5h13M17.5 19h13M17.5 25.5h8" stroke="#17181C" strokeWidth="2" strokeLinecap="round" />
      <path d="M6.5 30.5c3.6-1.2 6.4-1.2 9 0" stroke="#2B3AC9" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function TopBar({ fullName, username }: { fullName: string; username: string }) {
  const router = useRouter();

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  const initials = fullName
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-paper/92 backdrop-blur-[6px]">
      <div className="mx-auto flex h-[58px] max-w-[1240px] items-center gap-4 px-5 md:px-8">
        <Link href="/" className="group flex items-center gap-3">
          <Logo />
          <span className="flex flex-col leading-none">
            <span className="font-display text-[17px] font-extrabold tracking-[0.14em]">ПОЛЕ</span>
            <span className="label mt-[3px] group-hover:text-ink">ии-тетрадь</span>
          </span>
        </Link>

        <div className="ml-auto flex items-center gap-3">
          <div className="hidden text-right sm:block">
            <div className="text-[13.5px] font-semibold leading-tight">{fullName}</div>
            <div className="label">@{username}</div>
          </div>
          <div
            className="grid h-9 w-9 place-items-center rounded-[3px] border border-ink/15 bg-ink text-[12px] font-bold text-paper"
            aria-hidden="true"
          >
            {initials}
          </div>
          <button onClick={logout} className="btn btn-ghost px-3! py-[7px]! text-[12.5px]!" title="Выйти">
            выйти
          </button>
        </div>
      </div>
    </header>
  );
}

export type MarginItem = { n: string; label: string; href?: string };

/** Красное поле тетради: номера разделов вынесены в поля, линия идёт на всю высоту. */
export function Margin({ items, children }: { items: MarginItem[]; children?: ReactNode }) {
  return (
    <aside className="relative hidden shrink-0 border-r-2 border-teacher/70 pr-5 md:block">
      <nav className="sticky top-[86px] flex flex-col gap-6 pt-8">
        {items.map((it) => {
          const inner = (
            <>
              <span className="num block text-[11px] text-teacher">{it.n}</span>
              <span className="block text-[12.5px] font-semibold leading-tight text-ink/80">{it.label}</span>
            </>
          );
          return it.href ? (
            <Link key={it.n} href={it.href} className="block transition-colors hover:text-pen">
              {inner}
            </Link>
          ) : (
            <div key={it.n}>{inner}</div>
          );
        })}
        {children}
      </nav>
    </aside>
  );
}

export function Shell({
  fullName,
  username,
  items,
  children,
}: {
  fullName: string;
  username: string;
  items: MarginItem[];
  children: ReactNode;
}) {
  return (
    <div className="min-h-screen">
      <TopBar fullName={fullName} username={username} />
      <div className="mx-auto grid max-w-[1240px] grid-cols-1 gap-0 px-5 md:grid-cols-[168px_1fr] md:gap-7 md:px-8">
        <Margin items={items} />
        {/* На узких экранах поле тетради уходит влево от контента */}
        <main className="min-w-0 border-l-2 border-teacher/70 pb-24 pl-4 pt-7 md:border-l-0 md:pl-0">
          {children}
        </main>
      </div>
    </div>
  );
}
