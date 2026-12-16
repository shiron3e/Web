import { MAX_ATTEMPTS, validAnswers, validAttemptId, type Attempt, type Note, type Workspace } from './study';

export type PendingAttempt = Attempt & { quizVersion: string; issue?: string };

export function newAttempt(note: Note, answers: number[], version: string): PendingAttempt {
  const uuid = crypto.getRandomValues(new Uint8Array(16));
  const id = Array.from(uuid, byte => byte.toString(16).padStart(2, '0')).join('');
  return { id, noteId: note.id, answers: [...answers], date: Date.now(), quizVersion: version };
}

// Keep a tab-local outbox, not a copy of the notes, question texts or session.
export function serializePending(owner: string | null, pending: PendingAttempt[]) {
  const entries = pending.map(({ id, noteId, answers, date, quizVersion }) => ({ id, noteId, answers, date, quizVersion }));
  return JSON.stringify({ owner, entries });
}

export function restorePending(data: Workspace, raw: string | null): PendingAttempt[] {
  if (!raw) return [];
  try {
    const cached = JSON.parse(raw);
    if (cached?.owner !== data.profile.id || !Array.isArray(cached.entries)) return [];
    const seen = new Set(data.attempts.map(a => a.id));
    const entries: PendingAttempt[] = [];
    for (const item of cached.entries.slice(0, MAX_ATTEMPTS)) {
      if (!item || !validAttemptId(item.id) || seen.has(item.id)) continue;
      const { id, noteId, answers, date, quizVersion } = item;
      const note = data.notes.find(n => n.id === noteId);
      if (!note || !validAnswers(note, answers) || !Number.isSafeInteger(date) || date < 0 || date > 8.64e15) continue;
      if (typeof quizVersion !== 'string' || data.quizVersions[noteId] !== quizVersion) continue;
      seen.add(id);
      entries.push({ id, noteId, answers, date, quizVersion });
    }
    return entries;
  } catch {
    return [];
  }
}
