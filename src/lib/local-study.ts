import type { Analysis, NoteInput } from './study';
import { lexicon, type Lexicon } from './russian';
import { capitalize, definition, keywords, makeQuiz, words } from './questions';

const themes: Record<string, string[]> = {
  История: ['реформ', 'власти', 'импер', 'революц', 'пётр', 'петр ', 'государ', 'правлен', 'году', 'века', 'княз', 'династи', 'царств', 'истори', 'войн'],
  Биология: ['биолог', 'растен', 'клетк', 'фотосинт', 'хлороф', 'белок', 'организм', 'митохонд', 'животн', 'хромосом', 'морфолог', 'эволюци', 'экосистем', 'днк'],
  Физика: ['физик', 'скорост', 'сила', 'ускорен', 'электри', 'напряжен', 'тяготен', 'ньютон', 'движен', 'инерци', 'энерги', 'масса', 'оптик', 'гравитац', 'планет', 'кипит', 'температур', 'давлени', 'плотност'],
  Литература: ['литератур', 'роман', 'поэт', 'стих', 'произведен', 'повест', 'персонаж', 'пушкин', 'рассказ', 'сюжет', 'поэма', 'драматург'],
  Химия: ['хими', 'водород', 'реакци', 'молекул', 'валент', 'атом', 'раствор', 'соединен', 'оксид', 'кислот', 'менделеев', 'электрон'],
  География: ['географ', 'материк', 'континен', 'океан', 'климат', 'осадки', 'рельеф', 'ледник', 'атмосфер', 'литосфер', 'экватор', 'регион', 'столиц', 'населени'],
  Математика: ['математ', 'теорем', 'угол', 'треугол', 'алгебр', 'уравнен', 'катет', 'гипотенуз', 'дроб', 'интеграл', 'корень', 'окружност', 'парабол', 'множител', 'производн', 'геометр'],
  Информатика: ['информатик', 'алгоритм', 'программ', 'интерфейс', 'процессор', 'компьютер', 'кодирован', 'массив', 'данных', 'переменн', 'питон', 'python', 'javascript'],
  'Русский язык': ['глагол', 'наречи', 'орфограф', 'деепричаст', 'существительн', 'прилагательн', 'склонен', 'местоимен', 'падеж', 'сказуем', 'синтаксис'],
  'Английский язык': ['английск', 'past simple', 'present', 'continuous', 'perfect', 'english', 'грамматик'],
  Обществознание: ['общество', 'экономик', 'конституц', 'социальн', 'личност', 'граждан', 'обществознан', 'морал', 'инфляци', 'демократ'],
};

function classify(input: NoteInput) {
  const lower = input.source.toLowerCase();
  const title = input.title.toLowerCase();
  let best = 0, subject = 'Другое';
  for (const [name, stems] of Object.entries(themes)) {
    const score = stems.reduce((n, word) => n + (title.includes(word) ? 3 : 0) + Math.min(2, lower.split(word).length - 1), 0);
    if (score > best) { best = score; subject = name; }
  }
  return subject;
}

function splitSentences(source: string) {
  const splitter = new Intl.Segmenter('ru', { granularity: 'sentence' });
  const result = new Set<string>();
  for (const line of source.split(/\r?\n/u)) {
    let pending = '';
    for (const { segment, index } of splitter.segment(line)) {
      pending += segment;
      if (index + segment.length < line.length && /(?:^|\s)(?:[А-ЯЁA-Z]|гг?|им|т\.\s*е)\.\s*$/u.test(pending)) continue;
      let value = pending.replace(/^\s*(?:[•#*–—-]+|\d{1,2}[.)])\s+/u, '').trim();
      pending = '';
      while (value.length > 330) {
        const part = value.slice(0, 320);
        const end = Math.max(part.lastIndexOf('; '), part.lastIndexOf('. '), part.lastIndexOf(', '));
        const cut = end >= 115 ? end + 1 : part.lastIndexOf(' ');
        if (cut < 1) break;
        result.add(value.slice(0, cut).trim());
        value = value.slice(cut).trim();
      }
      if (value.length > 3 && value.length <= 330 && /[\p{L}\d]/u.test(value)) result.add(value);
    }
  }
  const all = [...result];
  const full = all.filter(s => words(s).length >= 3 || /\d/u.test(s) || definition.test(s));
  const pool = full.length ? full : all;
  return pool.length > 200 ? Array.from({ length: 200 }, (_, i) => pool[Math.round(i * (pool.length - 1) / 199)]) : pool;
}

// TextRank with lexical overlap. Boost definitions, explicit dates and terms from the title.
function ranking(sentences: string[], title: string, lex: Lexicon) {
  const terms = sentences.map(s => new Set(keywords(s).map(word => lex.base(word))));
  const titleWords = new Set(keywords(title).map(word => lex.base(word)));
  const weights = terms.map((a, i) => terms.map((b, j) => {
    if (i === j || !a.size || !b.size) return 0;
    let together = 0;
    for (const word of a) if (b.has(word)) together++;
    return together / Math.sqrt(a.size * b.size);
  }));
  const totals = weights.map(row => row.reduce((n, v) => n + v, 0));
  let ranks = terms.map(() => 1);
  for (let step = 0; step < 12; step++) {
    ranks = weights.map((row, i) => totals[i] ? 0.15 + 0.85 * row.reduce((s, w, j) => w ? s + w * ranks[j] / totals[j] : s, 0) : 0.55);
  }
  return sentences.map((value, i) => {
    const titleScore = [...terms[i]].some(k => titleWords.has(k)) ? 0.6 : 0;
    const cues = definition.test(value) ? 1.2 : /\d{3,4}|важн|основн|результат|поэтому/iu.test(value) ? 0.55 : 0;
    return { value, i, weight: ranks[i] + titleScore + cues + 0.6 / (i + 1) - Math.max(0, value.length - 150) / 150 };
  }).sort((a, b) => b.weight - a.weight);
}

function compact(s: string) {
  const main = s.replace(/^(?:как известно,|таким образом,|следует отметить, что|важно отметить, что|необходимо понимать, что|стоит отметить, что|прежде всего,|в первую очередь,)\s*/iu, '')
    .replace(/\s+(?:—|–|-)\s+это\s+/iu, ' — ').replace(/\s+например,?\s+[^.]{40,}\.?$/iu, '.').trim();
  if (main.length < 6) return s;
  const clipped = main.length > 230 ? main.slice(0, 228).replace(/\s+\S*$/u, '') + '…' : main;
  return capitalize(clipped.replace(/[,;]$/u, '.'));
}

function suggestTitle(first: string, summary: string, subject: string, lex: Lexicon) {
  const header = first.replace(/^[#•*\s]+/u, '').trim();
  if (header.length >= 3 && header.length <= 60 && !/[.?!]$/u.test(header)) return header;
  const phrase = summary.match(definition)?.[1] ?? summary.split(/[:;,!?]/u)[0].replace(/\.$/u, '')
    .replace(/\s+(?:был[аои]?\s+)?в\s+\d{3,4}\s+году$/iu, '');
  if (phrase.length < 3) return subject;
  if (phrase.length <= 57) return phrase;
  const tokens = words(phrase);
  const start = tokens.findIndex(w => w.length > 2 && lex.noun(w, phrase)?.tag.CAse === 'nomn');
  if (start >= 0) {
    const pieces = [tokens[start]];
    for (const w of tokens.slice(start + 1, start + 4)) {
      if (lex.noun(w, phrase)?.tag.CAse === 'gent' || lex.proper(w) || /^[IVX]+$/u.test(w)) pieces.push(w);
      else break;
    }
    const topic = pieces.join(' ');
    if (topic.length >= 4 && topic.length <= 57) return capitalize(topic);
  }
  return phrase.slice(0, 56).replace(/\s+\S*$/u, '') + '…';
}

export async function localAnalysis(input: NoteInput): Promise<Analysis> {
  const lex = await lexicon();
  const sentences = splitSentences(input.source);
  const ranked = ranking(sentences, input.title, lex);
  const subject = input.subject || classify(input);
  const firstLine = input.source.split('\n')[0];
  const main = ranked.find(s => s.i < 3 && definition.test(s.value)) ?? ranked[0];
  const summary = compact(main?.value ?? firstLine);
  const title = input.title || suggestTitle(firstLine, summary, subject, lex);
  const points = ranked.filter(s => s.i !== main?.i && !summary.includes(s.value))
    .slice(0, Math.min(4, Math.ceil((sentences.length - 1) * 0.6))).sort((a, b) => a.i - b.i)
    .map(s => compact(s.value).replace(/^В\s+(\d{3,4})\s+году\s+/u, '$1 год — '));
  const questions = makeQuiz(ranked.map(s => s.value), subject, lex);
  return { title, subject, summary, points, engine: 'local', questions };
}
