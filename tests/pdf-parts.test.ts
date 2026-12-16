import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MB, PDF_CHUNK, chooseBeforeReading, partTitle, readBlock, suggestPart, validatePdfSize } from '../src/lib/pdf-parts';

test('Принимаем 500 МБ и предлагаем диапазон до распознавания', () => {
  assert.doesNotThrow(() => validatePdfSize(500 * MB));
  assert.doesNotThrow(() => validatePdfSize(512 * MB));
  assert.throws(() => validatePdfSize(512 * MB + 1), /512/);
  assert.throws(() => validatePdfSize(0));
  assert.equal(chooseBeforeReading(500 * MB, 3), true);
  assert.equal(chooseBeforeReading(5 * MB, 61), true);
  assert.equal(chooseBeforeReading(5 * MB, 2), false);
});

test('Чтение конца большого PDF не запрашивает полную копию файла', async () => {
  const size = 500 * MB;
  const blocks: number[][] = [];
  const source = new class extends Blob {
    override get size() { return size; }
    override slice(begin = 0, end = size) {
      blocks.push([begin, end]);
      return new Blob([new Uint8Array(end - begin)]);
    }
    override arrayBuffer(): Promise<ArrayBuffer> { throw new Error('Whole-file read'); }
  }();
  const chunk = await readBlock(source, size - PDF_CHUNK, size);
  assert.equal(chunk.byteLength, PDF_CHUNK);
  structuredClone(chunk.buffer, { transfer: [chunk.buffer] });
  const again = await readBlock(source, size - PDF_CHUNK, size);
  assert.equal(again.byteLength, PDF_CHUNK);
  await assert.rejects(readBlock(source, 0, size));
  await assert.rejects(readBlock(source, size - 1, size + 1));
  assert.deepEqual(blocks, [[size - PDF_CHUNK, size]]);
});

test('Новый диапазон начинается после последней сохранённой страницы', () => {
  assert.deepEqual(suggestPart(500), { first: 1, last: 10 });
  assert.deepEqual(suggestPart(500, 250, 12), { first: 251, last: 262 });
  assert.deepEqual(suggestPart(500, 499, 12), { first: 500, last: 500 });
  assert.equal(partTitle('Конспект', { first: 1, last: 2 }, 2), 'Конспект');
  assert.equal(partTitle('История', { first: 37, last: 43 }, 81), 'История · стр. 37–43');
  assert.equal(partTitle('а'.repeat(90), { first: 501, last: 501 }, 680).length, 90);
});
