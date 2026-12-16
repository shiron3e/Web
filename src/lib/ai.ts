/**
 * «ПОЛЕ» — серверный ИИ-движок конспектов.
 * Работает без внешних API: экстрактивная выжимка (частотный скоринг с
 * русскими стоп-словами), выделение терминов, дат и определений,
 * генерация проверочных вопросов с привязкой к исходной фразе конспекта.
 */

export type Summary = {
  essence: string;
  bullets: string[];
  defs: { term: string; text: string }[];
  terms: string[];
  dates: string[];
  stats: { words: number; sentences: number; minutes: number; chars: number };
};

export type Question = {
  kind: "cloze" | "boolean";
  prompt: string;
  options: string[];
  answer: string;
  /** Исходная фраза конспекта — источник подсказки. */
  quote: string;
  /** Ключевое слово/дата, которое подсвечивается в подсказке. */
  key: string;
};

const STOP = new Set(
  `и в во не что он на я с со как а то все она так его но да ты к у же вы за бы по только ее мне было вот от меня еще нет о из ему теперь когда даже ну вдруг ли если уже или ни быть был него до вас нибудь опять уж вам ведь там потом себя ничего ей может они тут где есть надо ней для мы тебя их чем была сам чтоб без будто чего раз тоже себе под будет тогда кто этот того потому этого какой совсем ним здесь этом один почти мой тем чтобы нее сейчас были куда зачем всех никогда можно при наконец два об другой хоть после над больше тот через эти нас про всего них какая много разве три эту моя впрочем хорошо свою этой перед иногда лучше чуть том нельзя такой им более всегда конечно всю между это же вот как бы`
    .split(/\s+/)
    .filter(Boolean)
);

const FALLBACK_POOL = ["развитие", "значение", "процесс", "результат", "период", "влияние", "основа", "состав"];

const WORD_RE = /[a-zа-я0-9]+(?:-[a-zа-я0-9]+)*/g;

export function words(s: string): string[] {
  return s.toLowerCase().replace(/ё/g, "е").match(WORD_RE) || [];
}

export function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[«»"'’`]/g, "")
    .replace(/[.,;:!?()[\]{}\-–—/\\]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function splitSentences(text: string): string[] {
  const clean = text.replace(/\r/g, "").replace(/\n+/g, " ").replace(/\s+/g, " ").trim();
  if (!clean) return [];
  const raw = clean.match(/[^.!?…]+[.!?…]+["»)\]]*|[^.!?…]+$/g) || [clean];
  let out = raw.map((s) => s.trim()).filter((s) => s.length > 18);
  if (out.length < 3) out = raw.map((s) => s.trim()).filter((s) => s.length > 8);
  return out;
}

function contentWords(sentence: string): string[] {
  return words(sentence).filter((w) => w.length > 2 && !STOP.has(w));
}

function frequencies(sentences: string[]): Map<string, number> {
  const freq = new Map<string, number>();
  for (const s of sentences) {
    for (const w of new Set(contentWords(s))) freq.set(w, (freq.get(w) || 0) + 1);
  }
  return freq;
}

function findDates(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const re = /\b\d{3,4}\s*(?:[-–—]\s*\d{2,4})?\b/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const v = m[0].replace(/\s+/g, "").replace(/[-–—]$/, "");
    if (!seen.has(v)) {
      seen.add(v);
      out.push(v);
    }
    if (out.length >= 10) break;
  }
  return out;
}

function rankSentences(sentences: string[], freq: Map<string, number>) {
  const scored = sentences.map((s, i) => {
    const cw = contentWords(s);
    const sum = cw.reduce((acc, w) => acc + (freq.get(w) || 0), 0);
    let score = sum / Math.sqrt(Math.max(cw.length, 1));
    if (i === 0) score += 2.4;
    if (i === 1) score += 1.1;
    if (/\d{3,4}/.test(s)) score += 1.6;
    if (s.includes("—") || s.includes(":")) score += 0.7;
    if (s.length > 260) score -= 1.2;
    if (s.length < 45) score -= 0.8;
    return { text: s, index: i, score };
  });
  return scored.sort((a, b) => b.score - a.score);
}

function trimClause(s: string, max = 200): string {
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  const stop = Math.max(cut.lastIndexOf(";"), cut.lastIndexOf(","), cut.lastIndexOf(" —"));
  return (stop > max * 0.55 ? cut.slice(0, stop) : cut.slice(0, cut.lastIndexOf(" "))).trim() + "…";
}

function pickTerms(ranked: ReturnType<typeof rankSentences>, freq: Map<string, number>, limit = 8): string[] {
  const score = new Map<string, number>();
  for (const s of ranked) {
    for (const w of new Set(contentWords(s.text))) {
      if (w.length < 6) continue;
      const base = (freq.get(w) || 0) * (w.length / 6);
      score.set(w, (score.get(w) || 0) + base);
    }
  }
  const out: string[] = [];
  const stems = new Set<string>();
  for (const [w] of [...score.entries()].sort((a, b) => b[1] - a[1])) {
    const stem = w.slice(0, 6);
    if (stems.has(stem)) continue;
    stems.add(stem);
    out.push(w);
    if (out.length >= limit) break;
  }
  return out;
}

function pickDefs(sentences: string[], limit = 4): { term: string; text: string }[] {
  const out: { term: string; text: string }[] = [];
  for (const s of sentences) {
    const dash = s.indexOf(" — ");
    const colon = s.indexOf(": ");
    const at = dash > 4 ? dash : colon > 4 ? colon : -1;
    if (at === -1) continue;
    const term = s.slice(0, at).replace(/^[«"']|[»"']$/g, "").trim();
    const text = s.slice(at + (dash > 4 ? 3 : 2)).trim();
    if (!term || !text || term.split(/\s+/).length > 4 || term.length > 42) continue;
    if (out.some((d) => normalize(d.term) === normalize(term))) continue;
    out.push({ term, text: trimClause(text, 170) });
    if (out.length >= limit) break;
  }
  return out;
}

export function buildSummary(text: string): Summary {
  const sentences = splitSentences(text);
  const freq = frequencies(sentences);
  const ranked = rankSentences(sentences, freq);

  const essenceSource = sentences[0] || ranked[0]?.text || "";
  const essence = trimClause(essenceSource, 240);

  const bullets = ranked
    .filter((s) => normalize(s.text) !== normalize(essenceSource))
    .slice(0, 5)
    .sort((a, b) => a.index - b.index)
    .map((s) => trimClause(s.text, 210));

  const wordsCount = words(text).length;

  return {
    essence,
    bullets: bullets.length ? bullets : [essence],
    defs: pickDefs(sentences),
    terms: pickTerms(ranked, freq),
    dates: findDates(text),
    stats: {
      words: wordsCount,
      sentences: sentences.length,
      minutes: Math.max(1, Math.round(wordsCount / 160)),
      chars: text.length,
    },
  };
}

/* ------------------------------ ВОПРОСЫ ------------------------------ */

type Kind = "date" | "term" | "word";
type Target = { value: string; kind: Kind };
type Pool = { dates: string[]; terms: string[]; words: string[] };

function isWordChar(c: string | undefined): boolean {
  return !!c && /[a-zа-яё0-9]/i.test(c);
}

function mask(sentence: string, target: string): string | null {
  const t = target.toLowerCase();
  const lower = sentence.toLowerCase();
  let idx = lower.indexOf(t);
  while (idx !== -1) {
    if (!isWordChar(lower[idx - 1]) && !isWordChar(lower[idx + t.length])) {
      return sentence.slice(0, idx) + "______" + sentence.slice(idx + t.length);
    }
    idx = lower.indexOf(t, idx + 1);
  }
  return null;
}

function swap(sentence: string, target: string, replacement: string): string | null {
  const t = target.toLowerCase();
  const lower = sentence.toLowerCase();
  let idx = lower.indexOf(t);
  while (idx !== -1) {
    if (!isWordChar(lower[idx - 1]) && !isWordChar(lower[idx + t.length])) {
      return sentence.slice(0, idx) + replacement + sentence.slice(idx + t.length);
    }
    idx = lower.indexOf(t, idx + 1);
  }
  return null;
}

function buildPool(summary: Summary, sentences: string[]): Pool {
  const known = new Set([...summary.dates, ...summary.terms].map(normalize));
  const list: string[] = [];
  for (const s of sentences) {
    for (const w of contentWords(s)) {
      const n = normalize(w);
      if (w.length < 5 || known.has(n) || list.includes(w)) continue;
      known.add(n);
      list.push(w);
    }
  }
  return { dates: summary.dates, terms: summary.terms, words: list };
}

function pickTarget(sentence: string, pool: Pool): Target | null {
  const year = sentence.match(/\b\d{3,4}\b/);
  if (year) return { value: year[0], kind: "date" };

  const flat = " " + normalize(sentence) + " ";
  const present = pool.terms
    .filter((t) => flat.includes(" " + normalize(t) + " "))
    .sort((a, b) => b.length - a.length);
  if (present.length) return { value: present[0], kind: "term" };

  const cw = contentWords(sentence).filter((w) => w.length >= 6).sort((a, b) => b.length - a.length);
  if (cw.length) return { value: cw[0], kind: "word" };

  const any = contentWords(sentence).filter((w) => w.length >= 5);
  if (any.length) return { value: any[0], kind: "word" };
  return null;
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Правдоподобные даты-дистракторы: соседние годы той же разрядности. */
function synthDates(target: string): string[] {
  const base = Number(target);
  if (!Number.isFinite(base)) return [];
  const out: string[] = [];
  for (const off of [3, -5, 11, -2, 17, -9, 24]) {
    const v = String(base + off);
    if (v.length === target.length && v !== target && !out.includes(v)) out.push(v);
  }
  return out;
}

function distractors(t: Target, pool: Pool, count = 3): string[] {
  const out: string[] = [];
  const target = normalize(t.value);
  const used = new Set<string>([target]);

  const push = (v?: string) => {
    if (!v || out.length >= count) return;
    const n = normalize(v);
    if (!n || used.has(n) || n === target) return;
    if (n.includes(target) || target.includes(n)) return;
    used.add(n);
    out.push(v);
  };

  if (t.kind === "date") {
    for (const d of shuffle(pool.dates)) push(d);
    for (const d of synthDates(t.value)) push(d);
    for (const d of synthDates(String(Number(t.value) + 40))) push(d);
  } else if (t.kind === "term") {
    const near = pool.terms.filter((x) => Math.abs(x.length - t.value.length) <= 4);
    const far = pool.terms.filter((x) => !near.includes(x));
    for (const c of [...shuffle(near), ...shuffle(far)]) push(c);
    for (const c of shuffle(pool.words)) push(c);
  } else {
    const near = pool.words.filter((x) => Math.abs(x.length - t.value.length) <= 3);
    const far = pool.words.filter((x) => !near.includes(x));
    for (const c of [...shuffle(near), ...shuffle(far)]) push(c);
    for (const c of shuffle(pool.terms)) push(c);
  }

  let i = 0;
  while (out.length < count && i < FALLBACK_POOL.length) push(FALLBACK_POOL[i++]);
  if (t.kind === "date") for (const d of synthDates(t.value)) push(d);
  return out;
}

/** Подмена числа (не года и не части составного слова): грамматически безопасно. */
function falsifyNumber(sentence: string): { prompt: string; key: string } | null {
  const re = /\d+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(sentence))) {
    const start = m.index;
    const end = start + m[0].length;
    const before = sentence[start - 1];
    const after = sentence[end];
    if (before === "-" || after === "-") continue; // «3-фосфоглицерат» — не число
    if (/[a-zа-яё]/i.test(before || "") || /[a-zа-яё]/i.test(after || "")) continue; // «6CO2»
    if (m[0].length >= 4) continue; // годы обрабатывает ветка дат
    const n = Number(m[0]);
    if (!Number.isFinite(n) || n <= 1) continue;
    for (const delta of [1, -1, 2, -2, 3, -3]) {
      const v = String(n + delta);
      if (v.length !== m[0].length || v === m[0]) continue;
      const out = sentence.slice(0, start) + v + sentence.slice(end);
      if (out !== sentence) return { prompt: out, key: m[0] };
    }
  }
  return null;
}

/** Снимает первое отрицание: фраза остаётся грамотной, но утверждение становится ложным. */
function dropNegation(sentence: string): { prompt: string; key: string } | null {
  const i = sentence.search(/\sне\s/);
  if (i === -1) return null;
  const out = (sentence.slice(0, i) + sentence.slice(i + 3)).replace(/\s+/g, " ").trim();
  return out !== sentence && out.length > 15 ? { prompt: out, key: "не" } : null;
}

/** Подмена ключа внутри фразы: получается ложное утверждение. */
function falsify(sentence: string, t: Target, pool: Pool): { prompt: string; key: string } | null {
  if (t.kind === "date") {
    for (const c of [...shuffle(pool.dates), ...synthDates(t.value)]) {
      const s = swap(sentence, t.value, c);
      if (s && s !== sentence) return { prompt: s, key: t.value };
    }
    return null;
  }

  const negated = dropNegation(sentence);
  if (negated) return negated;

  const byNumber = falsifyNumber(sentence);
  if (byNumber) return byNumber;

  if (t.kind === "term") {
    const target = normalize(t.value);
    const end = target.slice(-2);
    // Меняем только на слово с таким же окончанием — тогда фраза остаётся
    // грамотной, а ошибка становится содержательной, а не орфографической.
    const cands = pool.terms
      .filter((x) => {
        const n = normalize(x);
        return n !== target && x.length >= 5 && Math.abs(x.length - t.value.length) <= 6 && n.slice(-2) === end;
      })
      .sort((a, b) => Math.abs(a.length - t.value.length) - Math.abs(b.length - t.value.length));
    for (const c of cands) {
      const s = swap(sentence, t.value, c);
      if (s && s !== sentence) return { prompt: s, key: t.value };
    }
  }
  return null;
}

/** Насколько предложение удобно превратить в ложное утверждение. */
function falsifiability(s: string): number {
  let score = 0;
  if (/\sне\s/.test(s)) score += 5;
  if (/\b\d{3,4}\b/.test(s)) score += 3;
  if (/\d/.test(s)) score += 2;
  if (s.length > 60 && s.length < 220) score += 1;
  return score;
}

export function generateQuestions(text: string, count = 8): Question[] {
  const sentences = splitSentences(text);
  if (!sentences.length) return [];

  const summary = buildSummary(text);
  const pool = buildPool(summary, sentences);
  const ranked = rankSentences(sentences, frequencies(sentences));

  const clozeTarget = Math.max(2, Math.ceil(count / 2));
  const falseTarget = Math.max(1, Math.round(count * 0.3));

  const out: Question[] = [];
  const usedPrompts = new Set<string>();
  const usedSentences = new Set<string>();

  // 1. «Вставь недостающее» — из самых информативных фраз
  for (const r of ranked) {
    if (out.filter((q) => q.kind === "cloze").length >= clozeTarget) break;
    const t = pickTarget(r.text, pool);
    if (!t) continue;
    const prompt = mask(r.text, t.value);
    if (!prompt || usedPrompts.has(prompt)) continue;
    const opts = shuffle([t.value, ...distractors(t, pool)]);
    if (opts.length !== 4) continue;
    usedPrompts.add(prompt);
    usedSentences.add(r.text);
    out.push({ kind: "cloze", prompt, options: opts, answer: t.value, quote: r.text, key: t.value });
  }

  // 2. Ложные утверждения — сначала из тех фраз, что легче всего опровергнуть
  const byFals = [...ranked].sort((a, b) => falsifiability(b.text) - falsifiability(a.text));
  let falsified = 0;
  for (const r of byFals) {
    if (falsified >= falseTarget) break;
    const t = pickTarget(r.text, pool);
    if (!t) continue;
    const fake = falsify(r.text, t, pool);
    if (!fake || usedPrompts.has(fake.prompt)) continue;
    usedPrompts.add(fake.prompt);
    usedPrompts.add(r.text);
    usedSentences.add(r.text);
    falsified++;
    out.push({
      kind: "boolean",
      prompt: fake.prompt,
      options: ["Верно", "Неверно"],
      answer: "Неверно",
      quote: r.text,
      key: fake.key,
    });
  }

  // 3. Верные утверждения — из ещё не занятых фраз
  const pushTrue = (sentence: string) => {
    if (usedPrompts.has(sentence) || out.length >= count) return false;
    const t = pickTarget(sentence, pool);
    usedPrompts.add(sentence);
    usedSentences.add(sentence);
    out.push({
      kind: "boolean",
      prompt: sentence,
      options: ["Верно", "Неверно"],
      answer: "Верно",
      quote: sentence,
      key: t ? t.value : "",
    });
    return true;
  };

  for (const r of ranked) {
    if (out.length >= count) break;
    if (usedSentences.has(r.text)) continue;
    pushTrue(r.text);
  }
  for (const r of ranked) {
    if (out.length >= count) break;
    pushTrue(r.text);
  }

  // 4. Добор, если предложений не хватило
  let guard = 0;
  while (out.length < Math.min(count, Math.max(4, sentences.length)) && guard < sentences.length * 3) {
    guard++;
    const sentence = sentences[guard % sentences.length];
    const t = pickTarget(sentence, pool);
    if (!t) continue;
    const prompt = mask(sentence, t.value);
    if (!prompt || usedPrompts.has(prompt)) continue;
    const opts = shuffle([t.value, ...distractors(t, pool)]);
    if (opts.length !== 4) continue;
    usedPrompts.add(prompt);
    out.push({ kind: "cloze", prompt, options: opts, answer: t.value, quote: sentence, key: t.value });
  }

  // 5. Чередуем типы: вставки и «верно/неверно» идут вперемешку
  const clozes = out.filter((q) => q.kind === "cloze");
  const bools = out.filter((q) => q.kind === "boolean");
  const merged: Question[] = [];
  while (clozes.length || bools.length) {
    if (clozes.length) merged.push(clozes.shift()!);
    if (bools.length) merged.push(bools.shift()!);
  }
  return merged;
}

/** Разбивает фразу-подсказку на части вокруг ключевого слова для подсветки. */
export function splitAround(quote: string, key: string): { before: string; hit: string; after: string } {
  if (!key) return { before: quote, hit: "", after: "" };
  const lower = quote.toLowerCase();
  const k = key.toLowerCase();
  let idx = lower.indexOf(k);
  while (idx !== -1) {
    if (!isWordChar(lower[idx - 1]) && !isWordChar(lower[idx + k.length])) break;
    idx = lower.indexOf(k, idx + 1);
  }
  if (idx === -1) return { before: quote, hit: "", after: "" };
  return {
    before: quote.slice(0, idx),
    hit: quote.slice(idx, idx + key.length),
    after: quote.slice(idx + key.length),
  };
}

export function grade(score: number, total: number): number {
  if (!total) return 0;
  const p = score / total;
  if (p >= 0.9) return 5;
  if (p >= 0.75) return 4;
  if (p >= 0.6) return 3;
  return 2;
}
