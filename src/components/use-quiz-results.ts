'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { MAX_ATTEMPTS, type ActionResult, type Command, type Note, type Workspace } from '@/lib/study';
import { newAttempt, restorePending, serializePending, type PendingAttempt } from '@/lib/pending-attempts';

const storageKey = 'kratko:pending-results:1';

/** Showing a grade never depends on a round trip to the database. The server
 * remains authoritative for the saved history, including after a retry. */
export function useQuizResults(initial: Workspace, data: Workspace, busy: boolean, execute: (command: Command) => Promise<ActionResult>) {
  const [outbox, setOutbox] = useState<PendingAttempt[] | null>(null);
  const sending = useRef(false);

  function retry(id?: string) {
    setOutbox(items => items?.map(a => a.issue && (!id || a.id === id) ? { ...a, issue: undefined } : a) ?? null);
  }

  useEffect(() => {
    function restore() {
      let cached = null;
      try { cached = sessionStorage.getItem(storageKey); } catch { /* Storage may be disabled in a preview frame. */ }
      setOutbox(restorePending(initial, cached));
    }
    restore();
    const online = () => retry();
    window.addEventListener('online', online);
    return () => window.removeEventListener('online', online);
  }, [initial]);

  const pending = useMemo(() => {
    const saved = new Set(data.attempts.map(a => a.id));
    return (outbox ?? []).filter(a => !saved.has(a.id) && data.quizVersions[a.noteId] === a.quizVersion);
  }, [data, outbox]);

  useEffect(() => {
    if (outbox === null) return;
    try {
      if (pending.length) sessionStorage.setItem(storageKey, serializePending(data.profile.id, pending));
      else sessionStorage.removeItem(storageKey);
    } catch { /* In-memory results still work. */ }
  }, [pending, data.profile.id, outbox]);

  useEffect(() => {
    if (busy || sending.current) return;
    // History is newest-first and the server prepends each submission.
    // Replay the oldest first so a previous score never replaces a newer one.
    const next = [...pending].reverse().find(a => !a.issue);
    if (!next) return;
    sending.current = true;
    async function save(attempt: PendingAttempt) {
      try {
        await execute({
          type: 'submit', id: attempt.noteId, answers: attempt.answers,
          attemptId: attempt.id, quizVersion: attempt.quizVersion,
        });
        setOutbox(items => items?.filter(a => a.id !== attempt.id) ?? null);
      } catch (err) {
        const issue = err instanceof Error ? err.message : 'Нет связи с сервером.';
        setOutbox(items => items?.map(a => a.id === attempt.id ? { ...a, issue } : a) ?? null);
      } finally {
        sending.current = false;
      }
    }
    void save(next);
  }, [pending, execute, busy]);

  function finish(note: Note, answers: number[]) {
    const attempt = newAttempt(note, answers, data.quizVersions[note.id]);
    setOutbox(items => [attempt, ...(items ?? [])].slice(0, MAX_ATTEMPTS));
    return attempt.id;
  }

  function clear() { setOutbox([]); }
  const workspace = pending.length ? { ...data, attempts: [...pending, ...data.attempts].slice(0, MAX_ATTEMPTS) } : data;
  return { workspace, pending, finish, retry, clear };
}
