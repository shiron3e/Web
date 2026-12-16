import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

class Element {
  constructor() {
    this.innerHTML = "";
    this.textContent = "";
    this.value = "";
    this.checked = false;
    this.dataset = {};
    this.style = {};
    this.classList = { add() {}, remove() {} };
  }
  addEventListener() {}
  querySelector() {
    return new Element();
  }
  focus() {}
  click() {}
}

const elements = new Map();
const storage = new Map();
const documentHandlers = {};
const context = {
  console,
  TextEncoder,
  TextDecoder,
  atob,
  btoa,
  Blob,
  URL,
  fetch,
  localStorage: {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, String(value)),
    removeItem: (key) => storage.delete(key),
  },
  document: {
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, new Element());
      return elements.get(id);
    },
    addEventListener(type, handler) {
      documentHandlers[type] = handler;
    },
    createElement: () => new Element(),
    body: { appendChild() {} },
  },
  window: {
    crypto,
    location: {
      hostname: "student.github.io",
      pathname: "/tetr/",
      href: "https://student.github.io/tetr/",
    },
    clearTimeout,
    setTimeout,
    confirm: () => true,
  },
};
context.globalThis = context;

const source = await readFile(new URL("../docs/app.js", import.meta.url), "utf8");
vm.runInNewContext(
  source +
    `\n;globalThis.__test = {
      USERS, seedDb, normalizeDb, matchSource, parseAiJson,
      encodeBase64Utf8, decodeBase64Utf8, detectGithub,
      state, render, getDb: () => db
    };`,
  context,
  { filename: "docs/app.js" },
);

const app = context.__test;
const db = app.seedDb();
const demo = db.users.alina.notes[0];

assert.equal(app.USERS.length, 4, "должно быть четыре профиля");
assert.equal(new Set(app.USERS.map((user) => user.password)).size, 4, "пароли должны различаться");
assert.equal(demo.questions.length, 5, "готовый пример должен содержать пять вопросов");
assert.ok(demo.questions.every((question) => question.options.length === 4));
assert.ok(
  demo.questions.every((question) => demo.body.includes(question.hint)),
  "каждая подсказка примера должна дословно входить в конспект",
);
assert.equal(
  app.matchSource("Сенат заменил Боярскую думу в 1711 году", demo.body),
  "Реформа власти была в изменении системы органов: Боярскую думу заменил Сенат (1711), а приказы — коллегии (1717).",
  "пересказ ИИ должен заменяться точной строкой конспекта",
);
assert.equal(
  JSON.stringify(app.parseAiJson('```json\n{"lead":"Суть","quiz":[]}\n```')),
  JSON.stringify({ lead: "Суть", quiz: [] }),
);
const russianJson = JSON.stringify({ title: "Реформы Петра I", hint: "Боярскую думу заменил Сенат" });
assert.equal(app.decodeBase64Utf8(app.encodeBase64Utf8(russianJson)), russianJson);
assert.equal(
  JSON.stringify(app.detectGithub()),
  JSON.stringify({ owner: "student", repo: "tetr" }),
);

const repaired = app.normalizeDb({ users: { alina: { notes: [] } } });
assert.ok(repaired.users.boris.notes.length, "недостающие профили должны восстанавливаться");
assert.match(elements.get("app").innerHTML, /Тетрадь/);
assert.match(elements.get("app").innerHTML, /alina-1234/);
assert.doesNotMatch(source, /sk-or-v1-[a-z0-9]{20,}/i, "ключ OpenRouter нельзя хранить в docs");

// Реальный сценарий: профиль → неверный ответ → точная цитата → следующий вопрос.
app.state.session = "alina";
app.render();
assert.match(elements.get("app").innerHTML, /Реформы Петра I/);
assert.match(elements.get("app").innerHTML, /Что заменил Сенат/);

async function click(action, dataset = {}) {
  const button = { dataset: { action, ...dataset }, disabled: false };
  await documentHandlers.click({ target: { closest: () => button } });
}

await click("answer", { index: "0" });
assert.match(elements.get("app").innerHTML, /неверно/);
assert.match(
  elements.get("app").innerHTML,
  /Реформа власти была в изменении системы органов: Боярскую думу заменил Сенат/,
);
assert.equal(app.getDb().users.alina.notes[0].attempts.length, 1);

await click("next-question");
assert.match(elements.get("app").innerHTML, /вопрос 2 \/ 5/);

await click("settings");
assert.match(elements.get("app").innerHTML, /OpenRouter/);
assert.match(elements.get("app").innerHTML, /База данных в GitHub/);

console.log("GitHub Pages app tests passed");
