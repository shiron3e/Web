import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import '@fontsource-variable/onest';
import './globals.css';

export const metadata: Metadata = {
  title: 'Кратко — конспекты и тесты',
  description: 'Личная библиотека конспектов с короткими разборами, тестами и подсказками из твоих записей.',
  icons: { icon: '/mark.svg' },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="ru"><body>{children}</body></html>;
}
