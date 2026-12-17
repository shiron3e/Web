export const MAX_SOURCE = 60_000;
export const MAX_PDF_PAGES = 60;
export const MAX_PDF_MB = 512;
export const MAX_PROFILES = 4;
export const MAX_NOTES = 100;
export const MAX_ATTEMPTS = 300;

export const subjects = {
  История: { image: 'history', color: '#ed9038' },
  Биология: { image: 'biology', color: '#24b476' },
  Физика: { image: 'physics', color: '#5483f5' },
  Литература: { image: 'literature', color: '#e57a94' },
  Химия: { image: 'chemistry', color: '#9871e9' },
  География: { image: 'geography', color: '#17a8ad' },
  Математика: { image: 'math', color: '#e6a122' },
  Информатика: { image: 'notes', color: '#5c7ddb' },
  'Русский язык': { image: 'literature', color: '#dc7095' },
  'Английский язык': { image: 'notes', color: '#dd6c69' },
  Обществознание: { image: 'history', color: '#d68945' },
  Другое: { image: 'notes', color: '#8561eb' },
};

export function subjectArt(value: string) {
  const name = Object.keys(subjects).find(s => s.toLowerCase() === value.toLowerCase());
  return name ? subjects[name as keyof typeof subjects] : subjects.Другое;
}

export type Question = {
  text: string;
  options: string[];
  correct: number;
  quote: string;
};

export type Analysis = {
  title: string;
  subject: string;
  summary: string;
  points: string[];
  questions: Question[];
  engine: 'openai' | 'local' | 'example';
};

export type PdfPage = { number: number; start: number };

export type Note = Analysis & {
  pdfPages?: PdfPage[];
  id: string;
  source: string;
  favorite: boolean;
  updatedAt: number;
};

export type Attempt = { id: string; noteId: string; answers: number[]; date: number };
export type Library = { notes: Note[]; attempts: Attempt[] };

export type Workspace = Library & {
  profile: { id: string | null; name: string; guest: boolean };
  revision: number;
  quizVersions: Record<string, string>;
  github: 'disabled' | 'available' | 'pending' | 'synced';
  openAI: boolean;
  inviteRequired: boolean;
};

export type NoteInput = { title: string; subject: string; source: string };
export type Command =
  | { type: 'login'; name: string; password: string }
  | { type: 'signup'; name: string; password: string; keepExamples: boolean; invite?: string }
  | { type: 'password'; password: string; newPassword: string }
  | { type: 'logout' }
  | { type: 'sync' }
  | ({ type: 'save'; id?: string; pdfPages?: PdfPage[] } & NoteInput)
  | { type: 'favorite' | 'delete'; id: string }
  | { type: 'submit'; id: string; answers: number[]; attemptId?: string; quizVersion?: string };

export type ActionResult = { workspace: Workspace; noteId?: string; attemptId?: string };

export function words(n: number, one: string, few: string, many: string) {
  if (n % 100 > 10 && n % 100 < 15) return many;
  if (n % 10 === 1) return one;
  return n % 10 >= 2 && n % 10 <= 4 ? few : many;
}

export function questionCount(n: number) {
  return `${n} ${words(n, 'вопрос', 'вопроса', 'вопросов')}`;
}

const dateFormat = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Moscow',
});
export function dateLabel(timestamp: number) {
  return dateFormat.format(timestamp).replace(/\s+г\.$/, '');
}

export function validAnswers(note: Note, answers: unknown): answers is number[] {
  return Array.isArray(answers) && answers.length > 0 && answers.length === note.questions.length &&
    note.questions.every((question, i) => Number.isInteger(answers[i]) && answers[i] >= 0 && answers[i] < question.options.length);
}

export function sameAttempt(a: Attempt, b: Pick<Attempt, 'id' | 'noteId' | 'answers'>) {
  return a.id === b.id && a.noteId === b.noteId && a.answers.length === b.answers.length &&
    a.answers.every((value, i) => value === b.answers[i]);
}

export function validAttemptId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-f0-9]{32}$/.test(value);
}

export function score(note: Note, answers: number[]) {
  const total = note.questions.length;
  const right = note.questions.filter((q, i) => q.correct === answers[i]).length;
  return { total, right, percent: total ? Math.round((right / total) * 100) : 0 };
}
