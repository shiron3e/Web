import Az, { type Parse } from 'az';

// A few semantic sets supplement the vocabulary extracted from the current note.
// They are only used as *incorrect* options, never to supply a fact or an answer.
const groups = [
  'Париж Лондон Берлин Рим Москва Пекин Токио Мадрид Вена Прага Лиссабон Киев Минск Варшава Брюссель Афины Анкара Астана Стокгольм Хельсинки Дели Будапешт Тбилиси Амстердам',
  'Россия Великобритания Франция Испания Италия Германия Китай Япония Индия Австрия Бразилия Португалия Греция Швеция Канада Турция',
  'Африка Австралия Антарктида Евразия Азия Европа Америка',
  'Марс Юпитер Сатурн Венера Земля Нептун Уран Меркурий Луна Солнце',
  'гора впадина возвышенность равнина низменность долина плоскогорье',
  'океан озеро река море пролив залив водохранилище',
  'мантия кора ядро литосфера астеносфера гидросфера атмосфера',
  'Сенат Синод Совет Приказ Магистрат Дума Министерство Коллегия Земство Управа Канцелярия Ведомство',
  'монархия республика империя федерация конфедерация королевство',
  'князь король император царь герцог президент канцлер',
  'реформа революция указ манифест закон договор конституция',
  'Пётр Иван Александр Николай Павел Фёдор Алексей Михаил Евгений Владимир Константин',
  'Татьяна Ольга Мария Елена Наталья Елизавета Екатерина Софья Анна Лиза',
  'Онегин Ленский Ларин Чацкий Печорин Базаров Обломов',
  'сила тяжести|сила трения|сила упругости|сила Архимеда|сила реакции опоры',
  'ионная связь|ковалентная связь|металлическая связь|водородная связь',
  'земная кора|верхняя мантия|внешнее ядро|внутреннее ядро',
  'клеточная мембрана|клеточная стенка|цитоплазма|клеточное ядро',
  'митохондрия хлоропласт рибосома вакуоль лизосома ядро пластид',
  'мембрана оболочка стенка цитоплазма строма',
  'клетка ткань орган организм',
  'фотосинтез дыхание испарение брожение окисление диффузия',
  'хлорофилл каротин ксантофилл меланин антоциан',
  'лист стебель корень цветок плод семя',
  'кислород водород азот гелий углерод аргон озон',
  'электрон протон нейтрон позитрон фотон',
  'алюминий железо медь золото серебро платина олово',
  'атом ион молекула кристалл',
  'сила масса инерция скорость энергия работа мощность плотность ускорение давление импульс напряжение сопротивление',
  'притяжение отталкивание трение тяготение упругость',
  'Ньютон Эйнштейн Галилей Кеплер Архимед Паскаль Фарадей Коперник',
  'квадрат куб сумма разность корень произведение частное',
  'катет гипотенуза медиана высота диагональ биссектриса',
  'круг овал квадрат ромб прямоугольник треугольник трапеция параллелограмм',
  'теорема аксиома лемма доказательство гипотеза',
  'глагол существительное прилагательное наречие местоимение числительное',
  'подлежащее сказуемое определение дополнение обстоятельство',
  'роман повесть рассказ стихотворение поэма пьеса драма эпос басня',
  'Пушкин Толстой Достоевский Чехов Лермонтов Гоголь Тургенев Булгаков Горький',
  'переменная функция метод процедура объект класс структура массив список словарь',
];
const key = (s: string) => s.toLowerCase().replace(/ё/g, 'е');
const alternatives = new Map<string, string[]>();
for (const row of groups) {
  const items = row.split(row.includes('|') ? '|' : ' ');
  for (const name of items) if (!alternatives.has(key(name))) alternatives.set(key(name), items);
}

let prepared: Promise<boolean> | undefined;
export async function lexicon() {
  // The 12 MB OpenCorpora dictionary is loaded once per process. Lookups of
  // individual words from a user's notes are cached only for this one analysis.
  prepared ??= new Promise<boolean>(resolve => {
    try { Az.Morph.init(err => resolve(!err)); } catch { resolve(false); }
  });
  return new Lexicon(await prepared);
}

export class Lexicon {
  private cache = new Map<string, Parse[]>();
  constructor(private ready: boolean) {}

  private parses(word: string): Parse[] {
    if (!this.ready || !/^[а-яё]{2,35}$/iu.test(word)) return [];
    const cached = this.cache.get(word);
    if (cached) return cached;
    try {
      const result = Az.Morph(word, { typos: 0, stutter: 0 });
      this.cache.set(word, result);
      return result;
    } catch { return []; }
  }

  base(word: string) {
    const first = this.parses(word)[0];
    return key(first?.normalize()?.word ?? word);
  }

  noun(word: string, quote: string) {
    const forms = this.parses(word).filter(p => p.tag.POS === 'NOUN');
    if (!forms.length) return null;
    const before = quote.slice(0, quote.indexOf(word)).trimEnd().toLowerCase();
    // Frequent ambiguities in short lecture notes (e.g. «реформы» is either
    // genitive singular or nominative plural) can be resolved from a preposition.
    const hint = !before ? 'nomn' : /(?:^|\s)(из|до|для|от|без|после|около|результате|часть|во время|типа|формы|процесс|основа)$/u.test(before) ? 'gent' :
      /(?:^|\s)(по|к|благодаря)$/u.test(before) ? 'datv' : /(?:^|\s)(при|на|в|о|об)$/u.test(before) ? 'loct' :
      /(?:^|\s)(с|над|между|под)$/u.test(before) ? 'ablt' : undefined;
    if (hint) return forms.find(p => p.tag.CAse === hint) ?? forms[0];
    if (/(?:лись|или|али|ены|аны|ются|ятся)$/u.test(before)) return forms.find(p => p.tag.NMbr === 'plur' && p.tag.CAse === 'nomn') ?? forms[0];
    return forms[0];
  }

  peers(word: string) {
    return alternatives.get(this.base(word)) ?? alternatives.get(key(word)) ?? [];
  }

  proper(word: string) {
    const tag = this.parses(word)[0]?.tag;
    return !!(tag?.Name || tag?.Surn || tag?.Geox || tag?.Abbr || /^[А-ЯЁ]{2,}$/u.test(word));
  }

  agree(other: string, target: Parse | null) {
    if (!target) return other;
    const noun = this.parses(other).find(p => p.tag.POS === 'NOUN');
    const { CAse, NMbr } = target.tag;
    if (!noun || !CAse || !NMbr) return other;
    return noun.inflect({ CAse, NMbr })?.word ?? other;
  }
}
