import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "ПОЛЕ — ИИ-тетрадь для конспектов",
  description:
    "Систематизирует конспекты, объясняет кратко и без воды и сразу проверяет усвоение тестом с подсказками из исходного конспекта.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ru">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Golos+Text:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;700&family=Unbounded:wght@600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="grain min-h-screen antialiased">{children}</body>
    </html>
  );
}
