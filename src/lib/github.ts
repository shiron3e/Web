/**
 * Хранилище «на базе GitHub»: конспекты живут как markdown-файлы
 * в репозитории через GitHub Contents API, а PostgreSQL держит локальную
 * реплику (пользователи, пароли, попытки). Токен читается только на сервере.
 */

const API = "https://api.github.com";

export type PushedNote = {
  id: number;
  title: string;
  subject: string;
  sourceText: string;
  owner: string;
};

export type PulledNote = {
  id: number | null;
  title: string;
  subject: string;
  sourceText: string;
  path: string;
};

export function githubStatus() {
  const token = process.env.GITHUB_TOKEN;
  const repo = process.env.GITHUB_REPO;
  return {
    configured: Boolean(token && repo),
    repo: repo || null,
    hasToken: Boolean(token),
  };
}

function headers(extra: Record<string, string> = {}) {
  return {
    Accept: "application/vnd.github+json",
    Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "pole-notes",
    ...extra,
  };
}

async function gh(path: string, init: RequestInit = {}): Promise<Response> {
  return fetch(`${API}${path}`, { ...init, headers: headers((init.headers as Record<string, string>) || {}), cache: "no-store" });
}

function encodeMarkdown(n: PushedNote): string {
  const front = [
    "---",
    `id: ${n.id}`,
    `title: ${n.title.replace(/[\r\n]+/g, " ")}`,
    `subject: ${n.subject.replace(/[\r\n]+/g, " ")}`,
    `owner: ${n.owner}`,
    `updated: ${new Date().toISOString()}`,
    "---",
    "",
  ].join("\n");
  return front + n.sourceText.trim() + "\n";
}

function parseFrontmatter(raw: string): { data: Record<string, string>; body: string } {
  const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!m) return { data: {}, body: raw.trim() };
  const data: Record<string, string> = {};
  for (const line of m[1].split(/\r?\n/)) {
    const i = line.indexOf(":");
    if (i > 0) data[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  return { data, body: raw.slice(m[0].length).trim() };
}

export async function pushNotes(notes: PushedNote[]) {
  const st = githubStatus();
  if (!st.configured) {
    return {
      ok: false as const,
      pushed: 0,
      message: "Не заданы GITHUB_TOKEN и GITHUB_REPO — конспекты хранятся в локальной реплике PostgreSQL.",
    };
  }
  const repo = process.env.GITHUB_REPO!;
  let pushed = 0;
  const errors: string[] = [];

  for (const n of notes) {
    const path = `notes/note-${n.id}.md`;
    try {
      const content = Buffer.from(encodeMarkdown(n), "utf8").toString("base64");
      const check = await gh(`/repos/${repo}/contents/${path}`);
      let sha: string | undefined;
      if (check.ok) {
        const existing = (await check.json()) as { sha?: string };
        sha = existing.sha;
      }
      const res = await gh(`/repos/${repo}/contents/${path}`, {
        method: "PUT",
        body: JSON.stringify({
          message: `pole: обновлён конспект «${n.title}»`,
          content,
          ...(sha ? { sha } : {}),
        }),
      });
      if (res.ok) pushed++;
      else errors.push(`note-${n.id}: ${res.status}`);
    } catch (e) {
      errors.push(`note-${n.id}: ${(e as Error).message}`);
    }
  }

  return {
    ok: errors.length === 0,
    pushed,
    message: errors.length
      ? `Отправлено ${pushed} из ${notes.length}. Ошибки: ${errors.slice(0, 3).join(", ")}`
      : `Отправлено ${pushed} конспект(ов) в ${repo}/notes/`,
  };
}

export async function pullNotes(): Promise<{ ok: boolean; notes: PulledNote[]; message: string }> {
  const st = githubStatus();
  if (!st.configured) {
    return { ok: false, notes: [], message: "Репозиторий не подключён: укажите GITHUB_TOKEN и GITHUB_REPO в .env" };
  }
  const repo = process.env.GITHUB_REPO!;
  try {
    const listRes = await gh(`/repos/${repo}/contents/notes`);
    if (listRes.status === 404) {
      return { ok: false, notes: [], message: `В ${repo} нет папки notes/ — сначала отправьте конспекты.` };
    }
    if (!listRes.ok) return { ok: false, notes: [], message: `GitHub ответил ${listRes.status}` };
    const files = (await listRes.json()) as { name: string; path: string; type: string }[];
    const md = files.filter((f) => f.type === "file" && f.name.endsWith(".md")).slice(0, 40);

    const out: PulledNote[] = [];
    for (const f of md) {
      const res = await gh(`/repos/${repo}/contents/${f.path}`, {
        headers: headers({ Accept: "application/vnd.github.raw" }),
      });
      if (!res.ok) continue;
      const raw = await res.text();
      const { data, body } = parseFrontmatter(raw);
      if (!body) continue;
      out.push({
        id: data.id && Number.isFinite(Number(data.id)) ? Number(data.id) : null,
        title: data.title || f.name.replace(/\.md$/, ""),
        subject: data.subject || "Общее",
        sourceText: body,
        path: f.path,
      });
    }
    return { ok: true, notes: out, message: `Прочитано ${out.length} файл(ов) из ${repo}/notes/` };
  } catch (e) {
    return { ok: false, notes: [], message: `Ошибка доступа к GitHub: ${(e as Error).message}` };
  }
}
