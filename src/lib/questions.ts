import { randomInt } from 'node:crypto';
import type { Lexicon } from './russian';
import type { Question } from './study';

export const definition = /^([\p{L}][\p{L}\s-]{2,45}?)\s+(?:[-—–]\s+(?:это\s+)?|это\s+|называется\s+)(.+)/iu;
export const capitalize = (s: string) => s.slice(0, 1).toUpperCase() + s.slice(1);
export const words = (s: string) => s.match(/[\p{L}]+(?:[-’'][\p{L}]+)*/gu) ?? [];
const stop = new Set(('это как что чтобы также или где его для нее него при был были будет была было стал может могут есть если когда через время эта этот эти такой этой после перед так даже можно должен которые который которых которой своих между самый самая самое только собой другой часто именно зависит образуется является являются процессе году года год лет век века более среди всех дает начала имеет составляет происходит главным таким образом основная часть данных здесь the are and that this with from which into').split(' '));
export const keywords = (s: string) => words(s).filter(w => w.length <= 40 && (w.length >= 4 || /^[А-ЯЁA-Z]{2,}$/u.test(w)) && !stop.has(w.toLowerCase()));
const generic = new Set(['результат', 'основа', 'процесс', 'время', 'страна', 'пример', 'случай', 'основа', 'термин', 'название', 'система', 'начало', 'функция', 'значение', 'место', 'конец', 'главный', 'помощь', 'форма']);
const bank: Record<string, string[]> = {
  История: ['реформа', 'указ', 'империя', 'совет', 'династия', 'монархия'],
  Биология: ['деление', 'дыхание', 'клетка', 'обмен веществ', 'фотосинтез', 'эволюция'],
  Физика: ['ускорение', 'импульс', 'масса', 'инерция', 'энергия', 'скорость'],
  Литература: ['повесть', 'эпос', 'стихотворение', 'роман', 'поэма'],
  Химия: ['атом', 'ион', 'молекула', 'кислород', 'раствор'],
  География: ['климат', 'экватор', 'геосфера', 'рельеф', 'биосфера'],
  Математика: ['теорема', 'аксиома', 'функция', 'число', 'формула'],
  Информатика: ['алгоритм', 'переменная', 'таблица', 'массив', 'память'],
};
const fallback = ['метод', 'процесс', 'термин', 'признак', 'свойство', 'структура'];

function shuffle<T>(values: T[]) {
  const list = [...values];
  for (let i = list.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

const numbersIn = (s: string) => s.match(/(?<![\p{L}\d])\d{1,9}(?:[.,]\d{1,6})?(?!\d)/gu) ?? [];
const year = (s: string) => /^\d{3,4}$/u.test(s) && Number(s) < 2200;
function numberChoices(value: string, numbers: string[]) {
  const sep = value.includes(',') ? ',' : '.';
  const precision = value.split(sep)[1]?.length ?? 0;
  const base = parseFloat(value.replace(',', '.'));
  const variants = year(value) ? [-10, -5, -2, 3, 5, 8] : [-3, -2, -1, 1, 2, 3, 4];
  const nearby = variants.map(n => base + n / Math.pow(10, precision)).filter(n => n > 0)
    .map(n => n.toFixed(precision).replace('.', sep));
  return [...shuffle(numbers.filter(n => n.length === value.length && n !== value)).slice(0, 2), ...shuffle(nearby)];
}

function questionText(quote: string, answer: string, lex: Lexicon) {
  const safe = answer.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const masked = quote.replace(new RegExp(`(?<![\\p{L}\\d])${safe}(?![\\p{L}\\d])`, 'giu'), '_____');
  const plain = masked.replace(/[,.!?;]+$/u, '');
  if (year(answer)) {
    const prefix = plain.match(/^во?\s+_____\s*(?:году|г\.)\s+(.+)/iu);
    if (prefix) return `В каком году ${prefix[1]}?`;
    const suffix = plain.match(/^(.+?)\s+во?\s+_____\s*(?:году|г)$/iu);
    if (suffix) {
      let event = suffix[1];
      if (!lex.proper(words(event)[0] ?? '')) event = event[0].toLowerCase() + event.slice(1);
      const past = event.match(/^(.+?)\s+(был[аои]?(?:\s+[а-яё]+[нт][аои]?)?|произошл[аои]|состоял(?:ась|ся|ись)|начал(?:ась|ся|ись))$/iu);
      return `В каком году ${past ? `${past[2]} ${past[1]}` : event}?`;
    }
    const timeline = plain.match(/^_____\s*(?:год|г\.?)?\s*[—–:-]\s*(.+)$/iu);
    if (timeline) return `К какому году относится событие «${timeline[1]}»?`;
  }
  const pair = quote.match(definition);
  if (pair?.[1] === answer && pair[2].length > 12 && !pair[2].toLowerCase().includes(answer.toLowerCase())) {
    return `Что в конспекте описано так: «${pair[2].replace(/[,.!?;]+$/u, '')}»?`;
  }
  return masked;
}

function wordChoices(value: string, quote: string, lex: Lexicon, vocabulary: string[], terms: string[], topic: string[]) {
  const target = lex.noun(value, quote);
  const peers = lex.peers(value);
  const candidates = vocabulary.filter(v => !quote.toLowerCase().includes(v.toLowerCase()) && lex.noun(v, v));
  const sameGender = candidates.filter(v => lex.noun(v, v)?.tag.GNdr === target?.tag.GNdr);
  const isPhrase = value.includes(' ');
  const matchingTerms = terms.filter(t => t.includes(' ') === isPhrase);
  const sameForm = shuffle(candidates).map(v => isPhrase ? lex.base(v) : v);
  const stock = [...shuffle(peers), ...shuffle(matchingTerms), ...(isPhrase ? shuffle(topic) : shuffle(sameGender)), ...sameForm, ...shuffle(topic), ...shuffle(fallback)];
  const options: string[] = [];
  const seen = new Set([lex.base(value)]);
  for (const word of stock) {
    if (options.length === 3) break;
    if (seen.has(lex.base(word))) continue;
    const agreed = lex.agree(word, target);
    const preferred = /^[А-ЯЁA-Z]/u.test(value) ? capitalize(agreed) : agreed.toLowerCase();
    if (quote.toLowerCase().includes(preferred.toLowerCase()) || options.includes(preferred)) continue;
    seen.add(lex.base(word));
    options.push(preferred);
  }
  return options;
}

// Local tests ask for a fact, a definition, or the exact missing word. The original
// sentence always doubles as the explanation after the learner has answered.
export function makeQuiz(sentences: string[], subject: string, lex: Lexicon): Question[] {
  const questions: Question[] = [];
  const used = new Set<string>();
  const terms = sentences.map(s => s.match(definition)?.[1]).filter((t): t is string => !!t && words(t).length <= 2);
  const numbers = [...new Set(sentences.flatMap(numbersIn))];
  const vocabulary = [...new Set(sentences.flatMap(keywords))].slice(0, 180);
  const frequency = new Map<string, number>();
  for (const s of sentences) for (const w of keywords(s)) frequency.set(lex.base(w), (frequency.get(lex.base(w)) ?? 0) + 1);

  const candidates = sentences.slice(0, 40).map((quote, rank) => {
    const digits = numbersIn(quote);
    const date = digits.find(year);
    const phrase = quote.match(definition)?.[1];
    const term = phrase && terms.includes(phrase) && !generic.has(lex.base(phrase)) ? phrase : null;
    const options = keywords(quote).map(w => {
      const form = lex.noun(w, quote);
      const importance = (form ? 2 : 0) + (lex.peers(w).length ? 3 : 0) + (lex.proper(w) ? 1 : 0) +
        (form?.tag.CAse === 'nomn' ? 0.8 : 0) + Math.min(1, (frequency.get(lex.base(w)) ?? 0) / 3) - (generic.has(lex.base(w)) ? 4 : 0);
      return { w, importance };
    }).sort((a, b) => b.importance - a.importance);
    const weight = (date ? 10 : term ? 9 : digits.length ? 8 : (options[0]?.importance ?? 0)) - rank / 3;
    return { quote, weight, targets: [date, term, ...digits, ...options.map(o => o.w), ...words(quote).filter(w => w.length >= 3 && !stop.has(w.toLowerCase()))] };
  }).sort((a, b) => b.weight - a.weight);

  for (const { quote, targets } of candidates) {
    if (questions.length === 6) break;
    const answer = targets.find(w => w && w.length <= 45 && !used.has(lex.base(w)));
    if (!answer) continue;
    const numeric = /^\d/u.test(answer);
    const wrong = numeric ? numberChoices(answer, numbers) : wordChoices(answer, quote, lex, vocabulary, terms, Object.hasOwn(bank, subject) ? bank[subject] : fallback);
    const options = shuffle([...new Set([answer, ...wrong])].slice(0, 4));
    const text = questionText(quote, answer, lex);
    if (options.length < 2 || text === quote || text.replace(/[_\s.,;:!?]+/gu, '').length < 2) continue;
    used.add(lex.base(answer));
    questions.push({ text, quote, options, correct: options.indexOf(answer) });
  }
  return questions;
}
