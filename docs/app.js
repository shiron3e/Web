"use strict";

/*
 * «Тетрадь» для GitHub Pages.
 * Сервер не нужен: профили, конспекты и тесты живут в localStorage,
 * OpenRouter вызывается из браузера, а JSON-базу при желании можно
 * синхронизировать файлом в репозиторий GitHub через Contents API.
 */

const DB_KEY = "tetr-github-db-v1";
const SESSION_KEY = "tetr-github-session-v1";
const SETTINGS_KEY = "tetr-github-settings-v1";
const DIRTY_KEY = "tetr-github-dirty-v1";
const LETTERS = ["А", "Б", "В", "Г"];

const USERS = [
  { login: "alina", password: "alina-1234", name: "Алина", subject: "История" },
  { login: "boris", password: "boris-1234", name: "Борис", subject: "Обществознание" },
  { login: "vera", password: "vera-1234", name: "Вера", subject: "Литература" },
  { login: "denis", password: "denis-1234", name: "Денис", subject: "Биология" },
];

const MODELS = [
  "openai/gpt-4o-mini",
  "google/gemini-2.0-flash-001",
  "deepseek/deepseek-chat",
];

function uid() {
  if (window.crypto && typeof window.crypto.randomUUID === "function") {
    return window.crypto.randomUUID();
  }
  return "id-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
}

function seedDb() {
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    users: {
      alina: {
        notes: [
          {
            id: "demo-petrine-reforms",
            title: "Реформы Петра I",
            subject: "История",
            createdAt: "2026-09-18T10:00:00.000Z",
            body: [
              "Реформы Петра I (1696–1725) носили государственный и принудительный характер.",
              "Реформа власти была в изменении системы органов: Боярскую думу заменил Сенат (1711), а приказы — коллегии (1717).",
              "Сенат стал высшим органом управления, он вёл дела и следил за сбором податей.",
              "Духовная реформа 1721 года упразднила патриаршество и учредила Святейший Синод — церковь стала частью государственного аппарата.",
              "Губернская реформа 1708 года разделила Россию на 8 губерний во главе с губернаторами, назначаемыми царём.",
              "Сословная реформа: указ о единонаследии 1714 года уравнял вотчины и поместья, появился термин «недвижимое имущество».",
              "В 1722 году вышел Табель о рангах, открывавший путь к дворянству по службе, а не по рождению.",
              "Итоги: складывание абсолютной монархии, бюрократический аппарат, но страна осталась крепостнической.",
            ].join("\n"),
            explanation: {
              lead: "Пётр I заменил старую систему управления бюрократическим государством, подчинённым царю.",
              points: [
                "Сенат (1711) заменил Боярскую думу, а коллегии (1717) — приказы.",
                "Губернская реформа 1708 года разделила страну на 8 губерний с назначаемыми губернаторами.",
                "Духовная реформа 1721 года упразднила патриаршество и подчинила церковь государству через Синод.",
                "Указ о единонаследии 1714 года уравнял вотчины и поместья как недвижимое имущество.",
                "Табель о рангах 1722 года открыл путь к дворянству по службе, а не только по рождению.",
                "Итогом стала абсолютная монархия, но крепостничество сохранилось.",
              ],
              terms: [
                { term: "Сенат", short: "высший орган управления, заменивший Боярскую думу" },
                { term: "Синод", short: "государственный орган управления церковью после отмены патриаршества" },
                { term: "Табель о рангах", short: "система чинов, связывавшая статус дворянина со службой" },
                { term: "Абсолютная монархия", short: "власть, полностью сосредоточенная в руках царя" },
              ],
              model: "готовый пример",
              createdAt: "2026-09-18T10:05:00.000Z",
            },
            questions: [
              {
                id: "demo-q1",
                prompt: "Что заменил Сенат в 1711 году?",
                options: ["Приказы", "Боярскую думу", "Губернии", "Святейший Синод"],
                correct: 1,
                hint: "Реформа власти была в изменении системы органов: Боярскую думу заменил Сенат (1711), а приказы — коллегии (1717).",
              },
              {
                id: "demo-q2",
                prompt: "Когда Россия была разделена на 8 губерний?",
                options: ["В 1708 году", "В 1711 году", "В 1717 году", "В 1722 году"],
                correct: 0,
                hint: "Губернская реформа 1708 года разделила Россию на 8 губерний во главе с губернаторами, назначаемыми царём.",
              },
              {
                id: "demo-q3",
                prompt: "Что сделала духовная реформа 1721 года?",
                options: [
                  "Усилила патриаршество",
                  "Отделила церковь от государства",
                  "Упразднила патриаршество и учредила Синод",
                  "Передала церковь губернаторам",
                ],
                correct: 2,
                hint: "Духовная реформа 1721 года упразднила патриаршество и учредила Святейший Синод — церковь стала частью государственного аппарата.",
              },
              {
                id: "demo-q4",
                prompt: "Что уравнял указ о единонаследии 1714 года?",
                options: ["Чины и звания", "Губернии и провинции", "Службу и торговлю", "Вотчины и поместья"],
                correct: 3,
                hint: "Сословная реформа: указ о единонаследии 1714 года уравнял вотчины и поместья, появился термин «недвижимое имущество».",
              },
              {
                id: "demo-q5",
                prompt: "Как Табель о рангах изменил путь к дворянству?",
                options: [
                  "Открыл его по службе",
                  "Ограничил его только рождением",
                  "Связал его с размером поместья",
                  "Передал решение Синоду",
                ],
                correct: 0,
                hint: "В 1722 году вышел Табель о рангах, открывавший путь к дворянству по службе, а не по рождению.",
              },
            ],
            results: {},
            attempts: [],
          },
          {
            id: "demo-smuta",
            title: "Смутное время",
            subject: "История",
            createdAt: "2026-09-11T10:00:00.000Z",
            body: [
              "Смутное время (1598–1615) — период кризиса власти, голода и интервенции.",
              "В 1598 году прервалась династия Рюриковичей, Земский собор избрал царём Бориса Годунова.",
              "Голод 1601–1603 годов подорвал доверие к власти: похоронили до 300 тысяч человек.",
              "В 1605 году Лжедмитрий I вошёл в Москву и правил 10 месяцев, опираясь на поляков и стрельцов.",
              "В 1606–1610 годах правил Василий Шуйский, его свергли в 1610 году, началось «семибоярщина».",
              "В 1611–1612 годы действовали Первое и Второе народное ополчения под предводительством Кузьмы Минина и Дмитрия Пожарского.",
              "В 1612 году ополчение освободило Москву, а в 1613 году Земский собор избрал царём Михаила Романова.",
              "Итоги: восстановление самодержавия, Соборное уложение 1649 года окончательно закрепостило крестьян.",
            ].join("\n"),
            explanation: null,
            questions: [],
            results: {},
            attempts: [],
          },
        ],
      },
      boris: {
        notes: [
          {
            id: "demo-stratification",
            title: "Социальная стратификация",
            subject: "Обществознание",
            createdAt: "2026-09-15T10:00:00.000Z",
            body: [
              "Социальная стратификация — это разделение общества на слои по доходу, образованию, власти и престижу.",
              "Социальная мобильность означает переход человека или группы между социальными позициями.",
              "Вертикальная мобильность ведёт вверх или вниз по социальной лестнице.",
              "Горизонтальная мобильность меняет место жительства или работу без изменения слоя.",
              "Открытое общество допускает высокую мобильность и продвижение по способностям.",
              "Закрытое общество жёстко закрепляет статус человека с рождения.",
            ].join("\n"),
            explanation: null,
            questions: [],
            results: {},
            attempts: [],
          },
        ],
      },
      vera: {
        notes: [
          {
            id: "demo-onegin",
            title: "«Евгений Онегин»: герои и конфликт",
            subject: "Литература",
            createdAt: "2026-09-14T10:00:00.000Z",
            body: [
              "Роман в стихах «Евгений Онегин» Пушкин писал с 1823 по 1831 год.",
              "Онегин — аристократ, уставший от светской жизни и не нашедший серьёзного дела.",
              "Татьяна Ларина искренна и близка к народной культуре, она первой признаётся Онегину в любви.",
              "Онегин отвергает Татьяну, потому что боится ответственности и не готов к настоящему чувству.",
              "Дуэль с Ленским показывает, как зависимость от общественного мнения доводит героя до убийства друга.",
              "В финале Татьяна отвергает Онегина, потому что остаётся верна долгу и самой себе.",
            ].join("\n"),
            explanation: null,
            questions: [],
            results: {},
            attempts: [],
          },
        ],
      },
      denis: {
        notes: [
          {
            id: "demo-photosynthesis",
            title: "Фотосинтез",
            subject: "Биология",
            createdAt: "2026-09-13T10:00:00.000Z",
            body: [
              "Фотосинтез — это образование органических веществ из углекислого газа и воды за счёт энергии света.",
              "Процесс идёт в хлоропластах, а свет поглощает пигмент хлорофилл.",
              "В световой фазе вода расщепляется, выделяется кислород и запасается энергия в АТФ.",
              "В темновой фазе углекислый газ используется для синтеза глюкозы.",
              "Скорость фотосинтеза зависит от освещённости, температуры и концентрации углекислого газа.",
              "Фотосинтез поддерживает кислород в атмосфере и является основой большинства пищевых цепей.",
            ].join("\n"),
            explanation: null,
            questions: [],
            results: {},
            attempts: [],
          },
        ],
      },
    },
  };
}

function normalizeDb(value) {
  const fallback = seedDb();
  if (!value || typeof value !== "object" || !value.users || typeof value.users !== "object") {
    throw new Error("В файле нет базы «Тетради»");
  }
  for (const user of USERS) {
    if (!value.users[user.login] || !Array.isArray(value.users[user.login].notes)) {
      value.users[user.login] = fallback.users[user.login];
    }
    value.users[user.login].notes = value.users[user.login].notes.map((note) => ({
      id: String(note.id || uid()),
      title: String(note.title || "Без названия"),
      subject: String(note.subject || "Общее"),
      body: String(note.body || ""),
      createdAt: String(note.createdAt || new Date().toISOString()),
      explanation: note.explanation || null,
      questions: Array.isArray(note.questions) ? note.questions : [],
      results: note.results && typeof note.results === "object" ? note.results : {},
      attempts: Array.isArray(note.attempts) ? note.attempts : [],
    }));
  }
  value.version = 1;
  value.updatedAt = String(value.updatedAt || new Date().toISOString());
  return value;
}

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function detectGithub() {
  const host = window.location.hostname;
  if (!host.endsWith(".github.io")) return { owner: "", repo: "" };
  const owner = host.split(".")[0];
  const parts = window.location.pathname.split("/").filter(Boolean);
  const first = parts[0] && parts[0] !== "index.html" ? parts[0] : "";
  return { owner, repo: first || owner + ".github.io" };
}

function defaultSettings() {
  const detected = detectGithub();
  return {
    openRouterKey: "",
    model: MODELS[0],
    github: {
      owner: detected.owner,
      repo: detected.repo,
      branch: "main",
      path: "data/tetr-db.json",
      token: "",
      auto: false,
    },
  };
}

function loadSettings() {
  const defaults = defaultSettings();
  const saved = readJson(SETTINGS_KEY, {});
  return {
    ...defaults,
    ...saved,
    github: { ...defaults.github, ...(saved.github || {}) },
  };
}

let db;
try {
  db = normalizeDb(readJson(DB_KEY, null) || seedDb());
} catch {
  db = seedDb();
}

const state = {
  session: localStorage.getItem(SESSION_KEY) || null,
  activeId: null,
  quizIndex: null,
  creating: false,
  query: "",
  settingsOpen: false,
  busy: false,
  syncing: false,
  dirty: localStorage.getItem(DIRTY_KEY) === "1",
  error: "",
  loginError: "",
  syncStatus: { type: "", text: "" },
  settings: loadSettings(),
};

if (!USERS.some((user) => user.login === state.session)) state.session = null;
localStorage.setItem(DB_KEY, JSON.stringify(db));

let toastTimer = null;
let syncTimer = null;

function toast(message) {
  const el = document.getElementById("toast");
  el.textContent = message;
  el.classList.add("show");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el.classList.remove("show"), 4200);
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function fmtDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleDateString("ru-RU", { day: "2-digit", month: "short", year: "numeric" });
}

function currentUser() {
  return USERS.find((user) => user.login === state.session) || null;
}

function userNotes() {
  if (!state.session) return [];
  return [...db.users[state.session].notes].sort(
    (a, b) => new Date(b.createdAt) - new Date(a.createdAt),
  );
}

function activeNote() {
  if (!state.session) return null;
  return db.users[state.session].notes.find((note) => note.id === state.activeId) || null;
}

function setDirty(value) {
  state.dirty = value;
  localStorage.setItem(DIRTY_KEY, value ? "1" : "0");
}

function saveDb(options = {}) {
  const sync = options.sync !== false;
  db.updatedAt = new Date().toISOString();
  localStorage.setItem(DB_KEY, JSON.stringify(db));
  if (!sync) return;
  setDirty(true);
  const cfg = state.settings.github;
  if (cfg.auto && cfg.token && cfg.owner && cfg.repo) {
    window.clearTimeout(syncTimer);
    syncTimer = window.setTimeout(() => {
      saveToGithub({ quiet: true }).catch(() => {});
    }, 2500);
  }
}

function saveSettings() {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(state.settings));
}

function ensureSelection() {
  const notes = userNotes();
  if (!activeNote() && notes.length && !state.creating) {
    state.activeId = notes[0].id;
    state.quizIndex = firstUnanswered(notes[0]);
  }
}

function firstUnanswered(note) {
  const index = note.questions.findIndex((question) => note.results[question.id] === undefined);
  return index === -1 ? null : index;
}

function statsFor(notes) {
  const attempts = notes.flatMap((note) => note.attempts || []);
  const right = attempts.filter((attempt) => attempt.correct).length;
  return {
    notes: notes.length,
    explained: notes.filter((note) => note.explanation).length,
    answered: attempts.length,
    right,
    accuracy: attempts.length ? Math.round((right / attempts.length) * 100) : null,
  };
}

function margin() {
  return `
    <div class="margin-rule"></div>
    <div class="margin-label"><span>Конспект · разбор · тест</span></div>`;
}

function renderLogin() {
  document.getElementById("app").innerHTML = `
    ${margin()}
    <main class="login-layout">
      <section class="login-visual" aria-hidden="true">
        <img src="./images/desk.svg" alt="" />
        <span class="visual-badge">GitHub Pages · ИИ</span>
        <div class="visual-copy">
          <p class="big">Конспект — в разбор,<br /><em>разбор — в тест.</em></p>
          <p class="small">ИИ читает ваш текст и цитирует его же в подсказках</p>
        </div>
      </section>
      <section class="login-side">
        <div class="login-card line-in">
          <div class="label">Вход · 4 места · GitHub</div>
          <h1 class="login-title">Тетрадь<span class="red">.</span></h1>
          <p class="login-lead">У каждого свой пароль: свои конспекты, свой разбор и своя статистика. Сайт работает прямо на GitHub Pages.</p>
          <form id="login-form" class="form-stack">
            <label>
              <span class="label">Логин</span>
              <input class="field mono" id="login-input" name="login" placeholder="alina" autocomplete="username" required />
            </label>
            <label>
              <span class="label">Пароль</span>
              <input class="field mono" id="password-input" name="password" type="password" placeholder="••••••••" autocomplete="current-password" required />
            </label>
            ${state.loginError ? `<div class="marginal">${escapeHtml(state.loginError)}</div>` : ""}
            <button class="btn-ink full" type="submit">Открыть тетрадь</button>
            <div class="label" style="text-align:center">enter · чтобы войти</div>
          </form>
          <div class="accounts">
            <div class="head-rule"><span class="label">Доступ · нажмите, чтобы подставить</span></div>
            <div class="accounts-list">
              ${USERS.map((user) => `
                <button class="opt" type="button" data-action="fill-account" data-login="${user.login}">
                  <span class="avatar">${escapeHtml(user.name[0])}</span>
                  <span class="account-main">
                    <span class="account-top">
                      <span class="mono" style="font-size:13px">${escapeHtml(user.login)}</span>
                      <span class="mono account-pass">${escapeHtml(user.password)}</span>
                    </span>
                    <span class="account-sub">${escapeHtml(user.name)} · ${escapeHtml(user.subject)}</span>
                  </span>
                </button>`).join("")}
            </div>
          </div>
        </div>
      </section>
    </main>`;

  document.getElementById("login-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const login = document.getElementById("login-input").value.trim().toLowerCase();
    const password = document.getElementById("password-input").value;
    const user = USERS.find((item) => item.login === login && item.password === password);
    if (!user) {
      state.loginError = "Неверный логин или пароль";
      render();
      return;
    }
    state.session = user.login;
    state.loginError = "";
    state.activeId = null;
    state.creating = false;
    localStorage.setItem(SESSION_KEY, user.login);
    render();
    toast(`Добро пожаловать, ${user.name}. Готовый тест уже открыт у Алины; для новых разборов добавьте ключ OpenRouter в «ИИ / GitHub».`);
  });
}

function notesListHtml() {
  const query = state.query.trim().toLowerCase();
  const notes = userNotes().filter((note) => {
    if (!query) return true;
    return `${note.title} ${note.subject} ${note.body}`.toLowerCase().includes(query);
  });

  if (!notes.length) {
    return `
      <div class="sheet empty-list line-in">
        <img src="./images/stack.svg" alt="Стопка рукописных конспектов" />
        <p>${query ? "По этому запросу ничего не нашлось." : "Пусто. Вставьте конспект текстом — ИИ разложит его на тезисы и соберёт тест."}</p>
      </div>`;
  }

  return notes.map((note, index) => {
    const answered = note.questions.filter((q) => note.results[q.id] !== undefined).length;
    const percent = note.questions.length ? Math.round((answered / note.questions.length) * 100) : 0;
    return `
      <button class="note-item sheet ${state.activeId === note.id && !state.creating ? "is-active" : ""}"
        type="button" data-action="open-note" data-id="${escapeHtml(note.id)}">
        <span class="note-row">
          <span class="note-num">${String(index + 1).padStart(2, "0")}</span>
          <span class="note-main">
            <span class="note-title">${escapeHtml(note.title)}</span>
            <span class="note-meta">${escapeHtml(note.subject)} · ${escapeHtml(fmtDate(note.createdAt))}</span>
            <span class="tags">
              <span class="tag ${note.explanation ? "on" : ""}">${note.explanation ? "разбор есть" : "не разобран"}</span>
              ${note.questions.length ? `<span class="tag ${answered >= note.questions.length ? "on" : ""}">${answered}/${note.questions.length} отв.</span><span class="mini-progress"><i style="width:${percent}%"></i></span>` : ""}
            </span>
          </span>
        </span>
      </button>`;
  }).join("");
}

function emptyStateHtml() {
  return `
    <div class="sheet hero-empty line-in">
      <div class="label">пустой разворот</div>
      <h2>Вставьте конспект — получите разбор и тест.</h2>
      <p>ИИ сжимает тему до тезисов без воды, выдаёт 5 вопросов, а на каждый ответ — правильный или неверный — цитирует строку из вашего же конспекта.</p>
      <div class="steps">
        <span class="label">1 · вставить</span><span class="red">——→</span>
        <span class="label">2 · объяснить</span><span class="red">——→</span>
        <span class="label">3 · пройти тест</span>
      </div>
      <div style="margin-top:1.75rem;position:relative;z-index:1">
        <button class="btn-ink" type="button" data-action="new-note">+ новый конспект</button>
      </div>
      <img class="hero-img" src="./images/stack.svg" alt="Стопка рукописных конспектов" />
    </div>`;
}

function editorHtml() {
  return `
    <form id="note-form" class="sheet editor line-in">
      <div class="label">новый конспект</div>
      <h2>Новая тема<span class="red">.</span></h2>
      <div class="editor-grid">
        <div class="two">
          <label>
            <span class="label">Название</span>
            <input class="field" id="note-title" placeholder="Реформы Петра I" required />
          </label>
          <label>
            <span class="label">Предмет</span>
            <input class="field" id="note-subject" placeholder="История" />
          </label>
        </div>
        <label>
          <span class="label">Текст конспекта</span>
          <textarea class="field" id="note-body" minlength="80" placeholder="Вставьте сюда конспект целиком…" required></textarea>
        </label>
      </div>
      <div class="editor-foot">
        <span class="label" id="char-count">0 симв. · минимум 80</span>
        <button class="btn-ghost" type="button" data-action="cancel-new">отмена</button>
        <button class="btn-ink" type="submit">сохранить конспект</button>
      </div>
    </form>`;
}

function explainHtml(note) {
  const explanation = note.explanation;
  let body = "";
  if (state.busy) {
    body = `
      <div class="sheet skeletons" aria-busy="true">
        <div class="skeleton" style="height:24px;width:82%"></div>
        <div class="skeleton" style="height:14px"></div>
        <div class="skeleton" style="height:14px;width:92%"></div>
        <div class="skeleton" style="height:14px;width:84%"></div>
        <div class="skeleton" style="height:14px;width:76%"></div>
        <p class="pulse">ИИ читает ${note.body.length} знаков конспекта и выделяет тезисы…</p>
      </div>`;
  } else if (!explanation) {
    body = `
      <div class="sheet blank">
        <p>Разбора ещё нет. Нажмите «объяснить» — получите суть одной строкой, тезисы, термины и тест. Ключ OpenRouter добавляется один раз в «ИИ / GitHub» и остаётся только в браузере.</p>
      </div>`;
  } else {
    body = `
      <p class="lead line-in">${escapeHtml(explanation.lead)}</p>
      <ol class="points">
        ${(explanation.points || []).map((point, index) => `
          <li class="line-in" style="animation-delay:${index * 70}ms">
            <span class="n">${String(index + 1).padStart(2, "0")}</span>
            <span>${escapeHtml(point)}</span>
          </li>`).join("")}
      </ol>
      ${(explanation.terms || []).length ? `
        <div class="terms">
          <div class="label">Термины</div>
          <dl>${explanation.terms.map((term) => `
            <div class="term"><dt>${escapeHtml(term.term)}</dt><dd>— ${escapeHtml(term.short)}</dd></div>`).join("")}
          </dl>
        </div>` : ""}`;
  }

  return `
    <div class="panel">
      <div class="head-rule panel-head">
        <span class="label">Разбор · кратко и без воды</span>
        ${explanation && !state.busy ? `<span class="mono">${escapeHtml(explanation.model || "")}</span>` : ""}
      </div>
      ${body}
    </div>`;
}

function quizHtml(note) {
  const questions = note.questions || [];
  const answered = questions.filter((q) => note.results[q.id] !== undefined);
  const right = answered.filter((q) => note.results[q.id] === q.correct).length;
  const current = state.quizIndex === null ? null : questions[state.quizIndex] || null;
  let main = "";

  if (!questions.length) {
    main = `<div class="sheet blank"><p>Тест появится после разбора: 5 вопросов, 4 варианта и подсказка-цитата из вашего конспекта на каждый ответ.</p></div>`;
  } else if (!current) {
    const good = right >= Math.ceil(questions.length * 0.7);
    main = `
      <div class="sheet summary line-in">
        <div class="summary-row">
          <span class="stamp ${good ? "ok" : "no"}">${right}/${questions.length}</span>
          <p>${right === questions.length ? "Всё верно. Тема усвоена." : good ? "Хорошо. Ошибки — в цитатах ниже, перечитайте их." : "Стоит перечитать конспект и пройти заново."}</p>
          <button class="btn-ghost" type="button" data-action="retry">пройти заново</button>
        </div>
      </div>`;
  } else {
    const chosen = note.results[current.id];
    const done = chosen !== undefined;
    const correct = done && chosen === current.correct;
    main = `
      <div class="sheet quiz-card line-in">
        <div class="quiz-meta">
          <span class="label">вопрос ${state.quizIndex + 1} / ${questions.length}</span>
          <span class="label" style="color:var(--red)">${done ? "проверено" : "кл. 1–4"}</span>
        </div>
        <p class="question">${escapeHtml(current.prompt)}</p>
        <div class="options">
          ${current.options.map((option, index) => {
            let cls = "";
            if (done && index === current.correct) cls = "is-right";
            else if (done && index === chosen) cls = "is-wrong";
            return `
              <button class="opt ${cls}" type="button" data-action="answer" data-index="${index}" ${done ? "disabled" : ""}>
                <span class="key">${LETTERS[index]}</span><span>${escapeHtml(option)}</span>
              </button>`;
          }).join("")}
        </div>
        ${done ? `
          <div class="feedback line-in">
            <div class="feedback-row">
              <span class="stamp ${correct ? "ok" : "no"}">${correct ? "верно" : "неверно"}</span>
              <span class="muted" style="font-size:14.5px">${correct ? "Ответ совпал с конспектом." : "Верный вариант отмечен зелёным."}</span>
              <button class="btn-ink" type="button" data-action="next-question">${answered.length === questions.length ? "итог" : "следующий →"}</button>
            </div>
            <div class="marginal ${correct ? "right" : ""}">
              <span class="label" style="color:${correct ? "var(--green)" : "var(--red)"}">из вашего конспекта ·</span>
              <em>«${escapeHtml(current.hint)}»</em>
            </div>
          </div>` : ""}
      </div>`;
  }

  const past = answered.filter((q) => !current || q.id !== current.id);
  return `
    <div class="panel">
      <div class="head-rule panel-head">
        <span class="label">Тест на усвоение</span>
        <span class="mono">${answered.length}/${questions.length || 5} · верно ${right}</span>
      </div>
      <div class="progress">
        ${questions.length ? questions.map((q) => {
          const chosen = note.results[q.id];
          return `<i class="${chosen === undefined ? "" : chosen === q.correct ? "ok" : "no"}"></i>`;
        }).join("") : "<i></i>"}
      </div>
      ${main}
      ${past.length ? `
        <div class="journal">
          <div class="label">журнал проверки</div>
          ${past.map((q) => {
            const chosen = note.results[q.id];
            const correct = chosen === q.correct;
            return `
              <div class="journal-item line-in">
                <div class="feedback-row">
                  <span class="stamp ${correct ? "ok" : "no"}">${correct ? "верно" : "неверно"}</span>
                  <span class="q">${escapeHtml(q.prompt)}</span>
                </div>
                ${!correct ? `<div class="answer-note">Верный ответ: <span style="color:var(--green)">${LETTERS[q.correct]}. ${escapeHtml(q.options[q.correct])}</span></div>` : ""}
                <div class="marginal ${correct ? "right" : ""}">
                  <span class="label" style="color:${correct ? "var(--green)" : "var(--red)"}">из вашего конспекта ·</span>
                  <em>«${escapeHtml(q.hint)}»</em>
                </div>
              </div>`;
          }).join("")}
        </div>` : ""}
    </div>`;
}

function noteHtml(note) {
  return `
    <article>
      <div class="note-head">
        <div style="min-width:0">
          <div class="label">${escapeHtml(note.subject)} · конспект от ${escapeHtml(fmtDate(note.createdAt))}</div>
          <h1>${escapeHtml(note.title)}<span class="red">.</span></h1>
        </div>
        <div class="actions">
          <button class="btn-ghost" type="button" data-action="export-md">экспорт .md</button>
          <button class="btn-ghost" type="button" data-action="delete-note">удалить</button>
          <button class="btn-ink" type="button" data-action="explain" ${state.busy ? "disabled" : ""}>
            ${state.busy ? "ИИ читает…" : note.explanation ? "переобъяснить" : "объяснить"}
          </button>
        </div>
      </div>
      <div class="split">
        ${explainHtml(note)}
        ${quizHtml(note)}
      </div>
      <div class="source">
        <div class="head-rule"><span class="label">Исходный конспект</span></div>
        <div class="sheet source-text">${escapeHtml(note.body)}</div>
      </div>
    </article>`;
}

function settingsHtml() {
  if (!state.settingsOpen) return "";
  const cfg = state.settings.github;
  return `
    <div class="modal-backdrop" role="presentation">
      <section class="modal" role="dialog" aria-modal="true" aria-labelledby="settings-title">
        <div class="modal-head">
          <div>
            <div class="label">GitHub Pages · локальные секреты</div>
            <h2 id="settings-title">ИИ и GitHub<span class="red">.</span></h2>
          </div>
          <button class="btn-ghost" type="button" data-action="close-settings">закрыть ×</button>
        </div>

        <div class="settings-section">
          <h3>OpenRouter</h3>
          <p>Ключ нельзя класть в публичный репозиторий. Вставьте его здесь один раз: сайт сохранит ключ только в localStorage этого браузера и не отправит его в GitHub-базу.</p>
          <div class="settings-grid two">
            <label>
              <span class="label">API-ключ</span>
              <input class="field mono" id="openrouter-key" type="password" autocomplete="off" placeholder="sk-or-v1-…" value="${escapeHtml(state.settings.openRouterKey)}" />
            </label>
            <label>
              <span class="label">Модель</span>
              <select class="field mono" id="model">
                ${MODELS.map((model) => `<option value="${model}" ${state.settings.model === model ? "selected" : ""}>${model}</option>`).join("")}
              </select>
            </label>
          </div>
          <div class="status-line ${state.settings.openRouterKey ? "ok" : ""}">
            ${state.settings.openRouterKey ? "✓ Ключ сохранён в браузере. Можно генерировать новые разборы." : "Готовый пример и тест работают без ключа. Ключ нужен только для новых разборов."}
          </div>
        </div>

        <div class="settings-section">
          <h3>База данных в GitHub</h3>
          <p>Необязательно. Сайт может хранить всех пользователей, конспекты и ответы в JSON-файле репозитория. Для записи нужен fine-grained token только для этого репозитория с правом <b>Contents: Read and write</b>. В публичном репозитории конспекты будут видны всем.</p>
          <div class="settings-grid two">
            <label><span class="label">Владелец</span><input class="field mono" id="gh-owner" value="${escapeHtml(cfg.owner)}" placeholder="username" /></label>
            <label><span class="label">Репозиторий</span><input class="field mono" id="gh-repo" value="${escapeHtml(cfg.repo)}" placeholder="tetr" /></label>
            <label><span class="label">Ветка</span><input class="field mono" id="gh-branch" value="${escapeHtml(cfg.branch)}" placeholder="main" /></label>
            <label><span class="label">Файл базы</span><input class="field mono" id="gh-path" value="${escapeHtml(cfg.path)}" placeholder="data/tetr-db.json" /></label>
          </div>
          <div class="settings-grid" style="margin-top:.8rem">
            <label>
              <span class="label">GitHub token</span>
              <input class="field mono" id="gh-token" type="password" autocomplete="off" placeholder="github_pat_…" value="${escapeHtml(cfg.token)}" />
            </label>
            <label class="check">
              <input id="gh-auto" type="checkbox" ${cfg.auto ? "checked" : ""} />
              <span>Автоматически сохранять изменения в GitHub</span>
            </label>
          </div>
          ${state.syncStatus.text ? `<div class="status-line ${state.syncStatus.type}">${escapeHtml(state.syncStatus.text)}</div>` : ""}
          <div class="actions" style="margin-top:1rem">
            <button class="btn-ghost" type="button" data-action="github-load" ${state.syncing ? "disabled" : ""}>↓ загрузить из GitHub</button>
            <button class="btn-ghost" type="button" data-action="github-save" ${state.syncing ? "disabled" : ""}>${state.syncing ? "синхронизация…" : "↑ сохранить в GitHub"}</button>
            <span class="label">${state.dirty ? "есть локальные изменения" : "локальная копия чистая"}</span>
          </div>
        </div>

        <div class="settings-section">
          <h3>Резервная копия</h3>
          <p>Если синхронизация с GitHub не включена, данные живут в этом браузере. JSON-копию можно перенести на другой компьютер.</p>
          <div class="actions">
            <button class="btn-ghost" type="button" data-action="backup-export">скачать JSON</button>
            <button class="btn-ghost" type="button" data-action="backup-import">импортировать JSON</button>
            <button class="btn-ghost" type="button" data-action="reset-demo">сбросить примеры</button>
            <input class="hidden" id="backup-file" type="file" accept="application/json,.json" />
          </div>
        </div>

        <div class="actions" style="margin-top:1.5rem;padding-top:1.25rem;border-top:1px solid var(--rule)">
          <button class="btn-ghost" type="button" data-action="remove-secrets">удалить ключ и token</button>
          <button class="btn-ink" style="margin-left:auto" type="button" data-action="save-settings">сохранить настройки</button>
        </div>
      </section>
    </div>`;
}

function renderApp() {
  ensureSelection();
  const user = currentUser();
  const notes = userNotes();
  const stats = statsFor(notes);
  const note = activeNote();

  document.getElementById("app").innerHTML = `
    ${margin()}
    <header class="topbar">
      <div class="topbar-inner">
        <div>
          <div class="brand">Тетрадь<span class="red">.</span></div>
          <div class="label brand-sub">GitHub Pages · разбор на ИИ</div>
        </div>
        <div class="stats" aria-label="Статистика">
          <div class="stat"><b>${stats.notes}</b><span class="label">конспектов</span></div>
          <div class="stat-sep"></div>
          <div class="stat"><b>${stats.explained}</b><span class="label">разборов</span></div>
          <div class="stat-sep"></div>
          <div class="stat"><b>${stats.right}/${stats.answered}</b><span class="label">ответов</span></div>
          <div class="stat-sep"></div>
          <div class="stat"><b class="red">${stats.accuracy === null ? "—" : stats.accuracy + "%"}</b><span class="label">точность</span></div>
        </div>
        <div class="actions">
          <button class="btn-ghost ${state.settings.openRouterKey ? "is-on" : ""}" type="button" data-action="settings">
            ИИ / GitHub${state.dirty ? " ·" : ""}
          </button>
          <div class="user-chip">
            <span class="avatar">${escapeHtml(user.name[0])}</span>
            <span><strong>${escapeHtml(user.name)}</strong><small>${escapeHtml(user.login)}</small></span>
          </div>
          <button class="btn-ghost" type="button" data-action="logout">выход</button>
        </div>
      </div>
    </header>

    <div class="workspace">
      <aside class="sidebar">
        <div class="head-rule">
          <span class="label">Оглавление</span>
          <button class="btn-ghost" type="button" data-action="${state.creating ? "cancel-new" : "new-note"}">${state.creating ? "отмена" : "+ новый"}</button>
        </div>
        <input class="field search" id="search" type="search" placeholder="Найти тему, предмет или слово…" value="${escapeHtml(state.query)}" />
        <div class="notes-list" id="notes-list">${notesListHtml()}</div>
      </aside>
      <section class="content">
        ${state.error ? `<div class="marginal" style="margin-bottom:1rem">${escapeHtml(state.error)}</div>` : ""}
        ${state.creating ? editorHtml() : note ? noteHtml(note) : emptyStateHtml()}
      </section>
    </div>
    <footer class="footer">
      <div class="label">Тетрадь · GitHub Pages · OpenRouter · локальная или GitHub JSON-база · экспорт Markdown</div>
    </footer>
    ${settingsHtml()}`;

  const search = document.getElementById("search");
  search.addEventListener("input", () => {
    state.query = search.value;
    document.getElementById("notes-list").innerHTML = notesListHtml();
  });

  const form = document.getElementById("note-form");
  if (form) {
    const body = document.getElementById("note-body");
    body.addEventListener("input", () => {
      document.getElementById("char-count").textContent = `${body.value.length} симв. · минимум 80`;
    });
    form.addEventListener("submit", createNote);
  }

  const file = document.getElementById("backup-file");
  if (file) file.addEventListener("change", importBackup);
}

function render() {
  if (!state.session) renderLogin();
  else renderApp();
}

function createNote(event) {
  event.preventDefault();
  const title = document.getElementById("note-title").value.trim() || "Без названия";
  const subject = document.getElementById("note-subject").value.trim() || "Общее";
  const body = document.getElementById("note-body").value.trim();
  if (body.length < 80) {
    toast("Конспект слишком короткий — нужно минимум 80 символов.");
    return;
  }
  const note = {
    id: uid(),
    title,
    subject,
    body,
    createdAt: new Date().toISOString(),
    explanation: null,
    questions: [],
    results: {},
    attempts: [],
  };
  db.users[state.session].notes.push(note);
  state.activeId = note.id;
  state.quizIndex = null;
  state.creating = false;
  state.error = "";
  saveDb();
  render();
  toast("Конспект сохранён. Теперь нажмите «объяснить».");
}

function readSettingsForm() {
  const get = (id) => document.getElementById(id)?.value.trim() || "";
  state.settings = {
    openRouterKey: get("openrouter-key"),
    model: get("model") || MODELS[0],
    github: {
      owner: get("gh-owner"),
      repo: get("gh-repo"),
      branch: get("gh-branch") || "main",
      path: get("gh-path") || "data/tetr-db.json",
      token: get("gh-token"),
      auto: Boolean(document.getElementById("gh-auto")?.checked),
    },
  };
  saveSettings();
}

function download(filename, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function exportMarkdown(note) {
  const lines = [
    `# ${note.title}`,
    "",
    `> Предмет: ${note.subject} · Разбор: ${note.explanation?.model || "не делался"}`,
    "",
    "## Конспект",
    "",
    note.body,
  ];
  if (note.explanation) {
    lines.push("", "## Краткий разбор", "", note.explanation.lead, "");
    note.explanation.points.forEach((point) => lines.push(`- ${point}`));
    if (note.explanation.terms?.length) {
      lines.push("", "### Термины", "");
      note.explanation.terms.forEach((term) => lines.push(`- **${term.term}** — ${term.short}`));
    }
  }
  if (note.questions.length) {
    lines.push("", "## Тест", "");
    note.questions.forEach((question, index) => {
      lines.push(`${index + 1}. ${question.prompt}`);
      question.options.forEach((option, optionIndex) => {
        lines.push(`   - ${LETTERS[optionIndex]}. ${option}${optionIndex === question.correct ? " ✅" : ""}`);
      });
      lines.push(`   - _Подсказка из конспекта:_ «${question.hint}»`, "");
    });
  }
  lines.push("", `_Выгружено из «Тетради» · ${new Date().toISOString().slice(0, 10)}_`);
  const slug = note.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "konspekt";
  download(`${slug}.md`, lines.join("\n"), "text/markdown;charset=utf-8");
}

async function importBackup(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    const imported = normalizeDb(JSON.parse(await file.text()));
    if (!window.confirm("Заменить текущую локальную базу импортированной копией?")) return;
    db = imported;
    state.activeId = null;
    state.creating = false;
    saveDb();
    state.syncStatus = { type: "ok", text: "Резервная копия импортирована." };
    render();
    toast("База импортирована.");
  } catch (error) {
    state.syncStatus = { type: "no", text: `Не удалось импортировать: ${error.message}` };
    render();
  }
}

/* OpenRouter */

const SYSTEM_PROMPT = `Ты — репетитор, который пишет разборы конспектов. Отвечай строго по делу, без вводных фраз, без воды, по-русски.

Формат ответа — только JSON:
{
  "lead": "1 предложение: суть темы одной строкой",
  "points": ["4-6 тезисов, каждый максимум 22 слова, только факты и связи"],
  "terms": [{"term": "Термин", "short": "определение в 8-12 слов"}],
  "quiz": [{"prompt": "Вопрос", "options": ["A","B","C","D"], "correct": 0, "hint": "цитата"}]
}

Жёсткие правила:
1. В quiz ровно 5 вопросов, всегда 4 варианта, ровно один верный (индекс 0-3).
2. hint — ДОСЛОВНАЯ строка из переданного конспекта: целое предложение из текста, в котором есть ответ на вопрос. Копируй его как есть, буква в букву; пересказывать и сокращать запрещено.
3. Вопросы проверяют понимание: причины, последовательность, суть и связи. Сформулируй вопрос так, чтобы ответ лежал в предложении из hint.
4. Никакого Markdown внутри строк, никаких пояснений вне JSON.`;

function norm(value) {
  return String(value)
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[«»"'`]/g, "")
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function matchSource(hint, source) {
  const nHint = norm(hint);
  if (nHint.length > 12 && norm(source).includes(nHint)) return String(hint).trim();
  const hintWords = new Set(nHint.split(" ").filter((word) => word.length > 4));
  if (!hintWords.size) return String(hint).trim();
  let best = "";
  let bestScore = 0;
  for (const sentence of source.split(/(?<=[.!?…])\s+|\n+/)) {
    const score = norm(sentence).split(" ").filter((word) => word.length > 4 && hintWords.has(word)).length;
    if (score > bestScore) {
      bestScore = score;
      best = sentence;
    }
  }
  return bestScore >= 2 && best ? best.trim() : String(hint).trim();
}

function parseAiJson(raw) {
  const cleaned = String(raw).trim().replace(/^```(json)?/i, "").replace(/```$/, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1) throw new Error("ИИ вернул не JSON");
  return JSON.parse(cleaned.slice(start, end + 1));
}

async function callOpenRouter(note) {
  const key = state.settings.openRouterKey;
  const models = [...new Set([state.settings.model, ...MODELS])];
  let lastError = "нет ответа";

  for (const model of models) {
    try {
      const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
          "HTTP-Referer": window.location.href,
          "X-Title": "Tetr GitHub Pages",
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: "system", content: SYSTEM_PROMPT },
            { role: "user", content: `КОНСПЕКТ «${note.title}»:\n\n${note.body.slice(0, 9000)}` },
          ],
          temperature: 0.4,
          max_tokens: 3000,
        }),
      });
      const text = await response.text();
      if (!response.ok) {
        let detail = text.slice(0, 260);
        try { detail = JSON.parse(text)?.error?.message || detail; } catch {}
        lastError = `${model}: ${response.status} ${detail}`;
        if (response.status === 401 || response.status === 403) break;
        continue;
      }
      const data = JSON.parse(text);
      const content = data?.choices?.[0]?.message?.content;
      if (typeof content === "string" && content.trim()) return { model, content };
      lastError = `${model}: пустой ответ`;
    } catch (error) {
      lastError = `${model}: ${error.message}`;
    }
  }
  throw new Error(lastError);
}

async function explainNote() {
  const note = activeNote();
  if (!note || state.busy) return;
  if (!state.settings.openRouterKey) {
    state.settingsOpen = true;
    render();
    toast("Сначала вставьте ключ OpenRouter. Он останется только в этом браузере.");
    return;
  }

  state.busy = true;
  state.error = "";
  render();
  try {
    const result = await callOpenRouter(note);
    const data = parseAiJson(result.content);
    const quiz = Array.isArray(data.quiz)
      ? data.quiz.filter((q) => q && Array.isArray(q.options) && q.options.length >= 4 && q.prompt)
      : [];
    if (!Array.isArray(data.points) || quiz.length < 3) throw new Error("ИИ вернул неполный разбор");

    note.explanation = {
      lead: String(data.lead || "").slice(0, 500),
      points: data.points.slice(0, 7).map(String),
      terms: Array.isArray(data.terms)
        ? data.terms.slice(0, 6).map((term) => ({ term: String(term.term || ""), short: String(term.short || "") }))
        : [],
      model: result.model,
      createdAt: new Date().toISOString(),
    };
    note.questions = quiz.slice(0, 5).map((question) => ({
      id: uid(),
      prompt: String(question.prompt),
      options: question.options.slice(0, 4).map(String),
      correct: Math.min(3, Math.max(0, Number(question.correct) || 0)),
      hint: matchSource(String(question.hint || ""), note.body.slice(0, 9000)).slice(0, 700),
    }));
    note.results = {};
    state.quizIndex = 0;
    saveDb();
    toast("Разбор и тест готовы. Подсказки сверены с исходным конспектом.");
  } catch (error) {
    state.error = `Не удалось объяснить конспект: ${error.message}`;
  } finally {
    state.busy = false;
    render();
  }
}

/* GitHub JSON-база */

function githubConfig() {
  const cfg = state.settings.github;
  if (!cfg.owner || !cfg.repo || !cfg.token) {
    throw new Error("Укажите владельца, репозиторий и GitHub token");
  }
  return cfg;
}

function githubUrl(cfg, includeRef = true) {
  const path = cfg.path.split("/").filter(Boolean).map(encodeURIComponent).join("/");
  const base = `https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/contents/${path}`;
  return includeRef ? `${base}?ref=${encodeURIComponent(cfg.branch || "main")}` : base;
}

async function githubRequest(cfg, options = {}) {
  const response = await fetch(githubUrl(cfg, !options.method || options.method === "GET"), {
    ...options,
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${cfg.token}`,
      "X-GitHub-Api-Version": "2022-11-28",
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(options.headers || {}),
    },
  });
  const text = await response.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch {}
  return { response, data, text };
}

function decodeBase64Utf8(value) {
  const binary = atob(String(value).replace(/\s/g, ""));
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

function encodeBase64Utf8(value) {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

async function getGithubFile(cfg) {
  const { response, data } = await githubRequest(cfg);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(data?.message || `GitHub ответил ${response.status}`);
  if (!data || Array.isArray(data) || !data.content) throw new Error("Путь в GitHub не является файлом");
  return data;
}

async function loadFromGithub() {
  if (state.syncing) return;
  readSettingsForm();
  state.syncing = true;
  state.syncStatus = { type: "", text: "Загружаем базу из GitHub…" };
  render();
  try {
    const cfg = githubConfig();
    const file = await getGithubFile(cfg);
    if (!file) throw new Error("Файла базы ещё нет. Сначала нажмите «сохранить в GitHub».");
    if (state.dirty && !window.confirm("Есть локальные изменения. Заменить их версией из GitHub?")) {
      state.syncStatus = { type: "", text: "Загрузка отменена, локальные изменения сохранены." };
      return;
    }
    db = normalizeDb(JSON.parse(decodeBase64Utf8(file.content)));
    state.activeId = null;
    state.creating = false;
    localStorage.setItem(DB_KEY, JSON.stringify(db));
    setDirty(false);
    state.syncStatus = { type: "ok", text: `✓ База загружена из ${cfg.owner}/${cfg.repo}/${cfg.path}.` };
    toast("База загружена из GitHub.");
  } catch (error) {
    state.syncStatus = { type: "no", text: `Не удалось загрузить: ${error.message}` };
  } finally {
    state.syncing = false;
    render();
  }
}

async function saveToGithub(options = {}) {
  if (state.syncing) return;
  if (state.settingsOpen) readSettingsForm();
  state.syncing = true;
  if (!options.quiet) state.syncStatus = { type: "", text: "Сохраняем базу в GitHub…" };
  if (state.settingsOpen) render();
  try {
    const cfg = githubConfig();
    const existing = await getGithubFile(cfg);
    const payload = {
      message: `Update Tetr database (${new Date().toISOString()})`,
      content: encodeBase64Utf8(JSON.stringify(db, null, 2)),
      branch: cfg.branch || "main",
      ...(existing?.sha ? { sha: existing.sha } : {}),
    };
    const { response, data } = await githubRequest(cfg, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
    if (!response.ok) {
      if (response.status === 409 || response.status === 422) {
        throw new Error("Файл успел измениться. Сначала загрузите свежую базу из GitHub.");
      }
      throw new Error(data?.message || `GitHub ответил ${response.status}`);
    }
    setDirty(false);
    state.syncStatus = { type: "ok", text: `✓ База сохранена в ${cfg.owner}/${cfg.repo}/${cfg.path}.` };
    if (!options.quiet) toast("База сохранена в GitHub.");
  } catch (error) {
    state.syncStatus = { type: "no", text: `Не удалось сохранить: ${error.message}` };
    if (!options.quiet) toast(`GitHub: ${error.message}`);
    throw error;
  } finally {
    state.syncing = false;
    render();
  }
}

/* События */

document.addEventListener("click", async (event) => {
  const button = event.target.closest("[data-action]");
  if (!button || button.disabled) return;
  const action = button.dataset.action;
  const note = activeNote();

  if (action === "fill-account") {
    const user = USERS.find((item) => item.login === button.dataset.login);
    document.getElementById("login-input").value = user.login;
    document.getElementById("password-input").value = user.password;
    document.getElementById("login-form").querySelector("button[type=submit]").focus();
  } else if (action === "logout") {
    state.session = null;
    state.settingsOpen = false;
    state.creating = false;
    localStorage.removeItem(SESSION_KEY);
    render();
  } else if (action === "new-note") {
    state.creating = true;
    state.error = "";
    render();
    document.getElementById("note-title")?.focus();
  } else if (action === "cancel-new") {
    state.creating = false;
    render();
  } else if (action === "open-note") {
    state.activeId = button.dataset.id;
    state.creating = false;
    state.error = "";
    const opened = activeNote();
    state.quizIndex = opened ? firstUnanswered(opened) : null;
    render();
  } else if (action === "delete-note" && note) {
    if (!window.confirm("Удалить конспект вместе с разбором и тестом?")) return;
    db.users[state.session].notes = db.users[state.session].notes.filter((item) => item.id !== note.id);
    state.activeId = null;
    saveDb();
    render();
  } else if (action === "explain") {
    await explainNote();
  } else if (action === "export-md" && note) {
    exportMarkdown(note);
  } else if (action === "answer" && note) {
    const question = note.questions[state.quizIndex];
    const chosen = Number(button.dataset.index);
    if (!question || note.results[question.id] !== undefined) return;
    note.results[question.id] = chosen;
    note.attempts.push({
      questionId: question.id,
      chosen,
      correct: chosen === question.correct,
      at: new Date().toISOString(),
    });
    saveDb();
    render();
  } else if (action === "next-question" && note) {
    const after = note.questions.findIndex(
      (q, index) => index > state.quizIndex && note.results[q.id] === undefined,
    );
    state.quizIndex = after === -1 ? firstUnanswered(note) : after;
    render();
  } else if (action === "retry" && note) {
    note.results = {};
    state.quizIndex = note.questions.length ? 0 : null;
    saveDb();
    render();
  } else if (action === "settings") {
    state.settingsOpen = true;
    render();
  } else if (action === "close-settings") {
    state.settingsOpen = false;
    render();
  } else if (action === "save-settings") {
    readSettingsForm();
    state.settingsOpen = false;
    render();
    toast("Настройки сохранены только в этом браузере.");
  } else if (action === "remove-secrets") {
    readSettingsForm();
    state.settings.openRouterKey = "";
    state.settings.github.token = "";
    state.settings.github.auto = false;
    saveSettings();
    state.syncStatus = { type: "ok", text: "Ключ OpenRouter и GitHub token удалены из браузера." };
    render();
  } else if (action === "github-load") {
    await loadFromGithub();
  } else if (action === "github-save") {
    await saveToGithub().catch(() => {});
  } else if (action === "backup-export") {
    download("tetr-db.json", JSON.stringify(db, null, 2), "application/json;charset=utf-8");
  } else if (action === "backup-import") {
    document.getElementById("backup-file")?.click();
  } else if (action === "reset-demo") {
    if (!window.confirm("Заменить всю локальную базу исходными примерами?")) return;
    db = seedDb();
    state.activeId = null;
    state.creating = false;
    saveDb();
    state.syncStatus = { type: "ok", text: "Примеры восстановлены." };
    render();
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && state.settingsOpen) {
    state.settingsOpen = false;
    render();
    return;
  }
  if (state.settingsOpen || state.creating || !state.session) return;
  if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLSelectElement) return;
  const note = activeNote();
  const question = note?.questions[state.quizIndex];
  if (!note || !question) return;
  const answered = note.results[question.id] !== undefined;
  if (!answered) {
    const number = Number(event.key);
    if (number >= 1 && number <= 4 && question.options[number - 1] !== undefined) {
      event.preventDefault();
      document.querySelector(`[data-action="answer"][data-index="${number - 1}"]`)?.click();
    }
  } else if (event.key === "Enter" || event.key === "ArrowRight") {
    event.preventDefault();
    document.querySelector('[data-action="next-question"]')?.click();
  }
});

render();
