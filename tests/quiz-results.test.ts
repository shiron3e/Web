import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { initialLibrary } from '../src/lib/examples';
import { newAttempt, restorePending, serializePending } from '../src/lib/pending-attempts';
import { score, validAnswers, type Workspace } from '../src/lib/study';
import { quizVersion, recordAttempt, type Submission } from '../src/server/quiz-results';

function fixture() {
  const library = initialLibrary();
  const note = library.notes[0];
  const version = quizVersion(note);
  const attempt = newAttempt(note, note.questions.map(() => 0), version);
  const submission: Submission = { type: 'submit', id: note.id, answers: attempt.answers, quizVersion: version, attemptId: attempt.id };
  const workspace: Workspace = {
    ...library, profile: { id: 'one', name: 'Один', guest: false }, revision: 1,
    quizVersions: { [note.id]: version }, github: 'disabled', openAI: false, inviteRequired: false,
  };
  return { library, note, attempt, submission, workspace };
}

test('Буква А — полноценный ответ, включая последний и единственный вопрос', () => {
  const { note, attempt, library, submission } = fixture();
  assert.equal(validAnswers(note, attempt.answers), true);
  assert.deepEqual(score(note, attempt.answers), { total: 5, right: 1, percent: 20 });
  assert.equal(recordAttempt(library, submission, true).ok, true);
  const single = { ...note, questions: [note.questions.find(q => q.correct === 0)!] };
  assert.equal(validAnswers(single, [0]), true);
  assert.equal(score(single, [0]).percent, 100);
  for (const bad of [[], [null], [-1], [0.5], ['0'], [4], [0, 0]]) assert.equal(validAnswers(single, bad), false);
});

test('Сохранение после изменений в другой вкладке не затирает закладки и другие попытки', () => {
  const { library, note, submission } = fixture();
  const first = recordAttempt(library, submission, true);
  assert.ok(first.ok);
  const latest = { ...first.library, notes: first.library.notes.map(n => ({ ...n, favorite: !n.favorite, updatedAt: n.updatedAt + 20 })) };
  const second = recordAttempt(latest, { ...submission, attemptId: 'f'.repeat(32) }, false);
  assert.ok(second.ok);
  assert.equal(second.library.attempts.length, 2);
  assert.equal(second.library.notes[0].favorite, !note.favorite);
  assert.equal(second.library.attempts[1].id, first.attemptId);
  assert.equal(quizVersion(initialLibrary(1).notes[0]), quizVersion(note));
});

test('Повтор после потери ответа сервера не дублирует запись и не перезаписывает ответы', () => {
  const { library, submission } = fixture();
  const first = recordAttempt(library, submission, true);
  assert.ok(first.ok);
  const retry = recordAttempt(first.library, submission, false);
  assert.ok(retry.ok);
  assert.equal(retry.library, first.library);
  assert.equal(retry.library.attempts.length, 1);
  const conflict = recordAttempt(retry.library, { ...submission, answers: submission.answers.map(() => 1) }, false);
  assert.equal(conflict.ok, false);
});

test('При изменении вопросов не подставляем ответы в новую версию теста', () => {
  const { library, note, submission } = fixture();
  const other = { ...note, questions: [...note.questions].reverse() };
  assert.notEqual(quizVersion(note), quizVersion(other));
  const changed = recordAttempt({ ...library, notes: [other] }, submission, false);
  assert.ok(!changed.ok && changed.status === 409);
  assert.equal(recordAttempt(library, { ...submission, quizVersion: undefined }, false).ok, false);
  assert.equal(recordAttempt(library, { ...submission, quizVersion: undefined, attemptId: undefined }, true).ok, true);
  assert.equal(recordAttempt(library, { ...submission, answers: [] }, true).ok, false);
  assert.equal(recordAttempt(library, { ...submission, id: 'unknown' }, true).ok, false);
});

test('Восстановление только в том же профиле и для той же версии, без сохранения текста', () => {
  const { note, attempt, workspace } = fixture();
  const saved = serializePending(workspace.profile.id, [{ ...attempt, issue: 'Нет связи' }, attempt]);
  assert.ok(!saved.includes(note.title) && !saved.includes(note.source) && !saved.includes('Нет связи'));
  assert.deepEqual(restorePending(workspace, saved), [attempt]);
  assert.deepEqual(restorePending({ ...workspace, attempts: [attempt] }, saved), []);
  assert.deepEqual(restorePending({ ...workspace, profile: { ...workspace.profile, id: 'two' } }, saved), []);
  assert.deepEqual(restorePending({ ...workspace, quizVersions: { [note.id]: 'changed' } }, saved), []);
  assert.deepEqual(restorePending(workspace, '{broken'), []);
});
