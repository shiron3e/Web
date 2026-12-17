import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { adjustPages, assemblePages, citationPage, cleanPage, validPageMap } from '../src/lib/document-text';
import { localAnalysis } from '../src/lib/local-study';

test('Переносы печатных строк не разрывают предложения и слова', () => {
  const raw = 'Страница 3\nГлава 1\nВ 1711 году Пётр I учредил Правитель-\nствующий сенат.\nВ 1721 году Россия стала\nимперией.\n3 из 7';
  assert.equal(cleanPage(raw), 'Глава 1\nВ 1711 году Пётр I учредил Правительствующий сенат.\nВ 1721 году Россия стала империей.');
});

test('Пропуски пустых страниц не меняют номера цитат в тесте', async () => {
  const { text, pages } = assemblePages([
    { number: 4, text: 'Реформа власти была в 1864 году.' },
    { number: 5, text: '  ' },
    { number: 6, text: 'В 1870 году была проведена городская реформа.' },
  ]);
  assert.ok(validPageMap(text, pages));
  const study = await localAnalysis({ subject: 'История', title: 'Реформы', source: text });
  assert.equal(study.questions.length, 2);
  for (const q of study.questions) {
    assert.equal(citationPage(text, pages, q.quote), q.quote.includes('1864') ? 4 : 6);
  }
  assert.equal(citationPage(text, pages, 'Придуманный факт'), undefined);
});

test('Исправления распознавания сдвигают границы следующих страниц', () => {
  const { text, pages } = assemblePages([{ number: 1, text: 'Фотоситез' }, { number: 2, text: 'Растения поглощают свет.' }]);
  const corrected = text.replace('Фотоситез', 'Фотосинтез');
  const updated = adjustPages(pages, text, corrected);
  assert.equal(citationPage(corrected, updated, 'Растения поглощают свет.'), 2);
  assert.equal(adjustPages(pages, text, text.replace('\n\n', ' ')), undefined);
  assert.equal(validPageMap(text, [{ number: 1, start: 0 }, { number: 2, start: 1 }]), false);
  assert.equal(validPageMap(text, [{ number: -1, start: 0 }]), false);
});
