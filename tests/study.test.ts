import { strict as assert } from 'node:assert';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { analyze } from '../src/lib/analyze';
import { initialLibrary } from '../src/lib/examples';
import { localAnalysis } from '../src/lib/local-study';
import { score, type Analysis } from '../src/lib/study';

function checkEvidence(source: string, result: Analysis) {
  assert.ok(result.summary.trim());
  assert.ok(result.questions.length >= 1 && result.questions.length <= 6);
  for (const q of result.questions) {
    assert.ok(q.text.trim());
    assert.ok(q.quote.trim() && source.includes(q.quote));
    assert.ok(q.options[q.correct]);
    assert.equal(q.options.length, new Set(q.options).size);
  }
}

test('Примеры, их цитаты и итоговый балл', () => {
  for (const note of initialLibrary().notes) {
    checkEvidence(note.source, note);
    assert.equal(score(note, note.questions.map(q => q.correct)).percent, 100);
    assert.equal(score(note, note.questions.map(q => (q.correct + 1) % q.options.length)).percent, 0);
  }
});

test('Вопрос о дате реформы основан на исходной фразе', async () => {
  const source = 'Реформа власти была в 1864 году.';
  const result = await localAnalysis({ title: '', subject: '', source });
  checkEvidence(source, result);
  assert.equal(result.subject, 'История');
  assert.equal(result.questions.length, 1);
  const [q] = result.questions;
  assert.equal(q.text, 'В каком году была реформа власти?');
  assert.equal(q.options[q.correct], '1864');
  assert.equal(q.quote, source);
});

test('Краткие выводы и тесты по длинным записям', async () => {
  for (const { source, subject, title } of initialLibrary().notes) {
    const result = await localAnalysis({ source, subject, title });
    checkEvidence(source, result);
    assert.equal(result.title, title);
    assert.equal(result.subject, subject);
    assert.ok(result.points.length <= 4);
    assert.ok([result.summary, ...result.points].join(' ').length < source.length);
    for (const q of result.questions) assert.ok(q.quote.includes(q.options[q.correct]));
  }
});

test('Несуществующие цитаты модели не используются, гостевые записи остаются на сервере сайта', async t => {
  const input = { source: 'Париж — столица Франции.', title: '', subject: '' };
  const previous = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = randomUUID();
  t.after(() => {
    if (previous === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = previous;
  });
  let evidence = input.source;
  const model = t.mock.method(globalThis, 'fetch', async () => {
    const body = {
      title: 'Франция', subject: 'География', summary: input.source, points: [],
      questions: [{ text: 'Какой город является столицей Франции?', options: ['Рим', 'Париж', 'Вена', 'Лондон'], correct: 1, quote: evidence }],
    };
    return Response.json({ status: 'completed', output: [{ content: [{ type: 'output_text', text: JSON.stringify(body) }] }] });
  });
  const guest = await analyze(input, false);
  assert.equal(guest.engine, 'local');
  assert.equal(model.mock.callCount(), 0);
  const valid = await analyze(input, true);
  assert.equal(valid.engine, 'openai');
  checkEvidence(input.source, valid);
  evidence = 'Такого предложения нет в конспекте.';
  const fallback = await analyze(input, true);
  assert.equal(fallback.engine, 'local');
  checkEvidence(input.source, fallback);
});
