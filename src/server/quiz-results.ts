import { createHash, randomBytes } from 'node:crypto';
import {
  MAX_ATTEMPTS, sameAttempt, validAnswers, validAttemptId,
  type Attempt, type Command, type Library, type Note,
} from '@/lib/study';

export type Submission = Extract<Command, { type: 'submit' }>;

// Ignore unrelated library changes (bookmarks, other attempts, titles). Use a
// stable field order because PostgreSQL JSONB can reorder an object's keys.
export function quizVersion(note: Note) {
  const questions = note.questions.map(q => [q.text, q.options, q.correct, q.quote]);
  return createHash('sha256').update(JSON.stringify([note.id, questions, note.source])).digest('base64url');
}

type Outcome =
  | { ok: true; library: Library; attemptId: string }
  | { ok: false; status: number; message: string };

export function recordAttempt(library: Library, cmd: Submission, sameRevision: boolean): Outcome {
  const note = library.notes.find(n => n.id === cmd.id);
  if (!note) return { ok: false, status: 404, message: 'Этот конспект больше не в библиотеке.' };
  // Older clients without a quiz fingerprint may only submit against the exact revision.
  if (cmd.quizVersion === undefined ? !sameRevision : cmd.quizVersion !== quizVersion(note)) {
    return { ok: false, status: 409, message: 'Вопросы теста изменились. Ответы относятся к прошлой версии.' };
  }
  const id = cmd.attemptId ?? randomBytes(16).toString('hex');
  if (!validAttemptId(id) || !validAnswers(note, cmd.answers)) {
    return { ok: false, status: 400, message: 'Проверь, что на каждый вопрос выбран один ответ.' };
  }
  const attempt: Attempt = { id, noteId: note.id, answers: cmd.answers, date: Date.now() };
  const previous = library.attempts.find(a => a.id === id);
  if (previous) {
    if (!sameAttempt(attempt, previous)) {
      return { ok: false, status: 409, message: 'Под этим номером уже сохранена другая попытка.' };
    }
    // A client can lose the response after the database already committed the result.
    return { ok: true, library, attemptId: previous.id };
  }
  const attempts = [attempt, ...library.attempts].slice(0, MAX_ATTEMPTS);
  return { ok: true, library: { ...library, attempts }, attemptId: id };
}
