import { eq } from "drizzle-orm";
import { db } from "@/db";
import { explanations, notes, questions } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { chatJson, parseJson } from "@/lib/ai";

type Params = { params: Promise<{ id: string }> };

type Payload = {
  lead: string;
  points: string[];
  terms: { term: string; short: string }[];
  quiz: {
    prompt: string;
    options: string[];
    correct: number;
    hint: string;
  }[];
};

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[«»"'`]/g, "")
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Если цитата ИИ дословно есть в конспекте — оставляем, иначе берём ближайшую строку конспекта. */
function matchSource(hint: string, source: string) {
  const nHint = norm(hint);
  const nSource = norm(source);
  if (nHint.length > 12 && nSource.includes(nHint)) return hint.trim();

  const hintWords = new Set(nHint.split(" ").filter((w) => w.length > 4));
  if (hintWords.size === 0) return hint.trim();

  let best = "";
  let bestScore = 0;
  for (const sentence of source.split(/(?<=[.!?…])\s+|\n+/)) {
    const words = norm(sentence).split(" ");
    const score = words.filter((w) => w.length > 4 && hintWords.has(w)).length;
    if (score > bestScore) {
      bestScore = score;
      best = sentence;
    }
  }
  return bestScore >= 2 && best ? best.trim() : hint.trim();
}

const SYSTEM = `Ты — репетитор, который пишет разборы конспектов. Отвечай строго по делу, без вводных фраз, без воды, по-русски.

Формат ответа — только JSON:
{
  "lead": "1 предложение: суть темы одной строкой",
  "points": ["4-6 тезисов, каждый максимум 22 слова, только факты и связи"],
  "terms": [{"term": "Термин", "short": "определение в 8-12 слов"}],
  "quiz": [{"prompt": "Вопрос", "options": ["A","B","C","D"], "correct": 0, "hint": "цитата"}]
}

Жёсткие правила:
1. В quiz ровно 5 вопросов, всегда 4 варианта, ровно один верный (индекс 0-3), все варианты одинаковой длины по смыслу.
2. hint — ДОСЛОВНАЯ строка из переданного конспекта: целое предложение из текста, в котором есть ответ на вопрос. Копируй его как есть, буква в букву, сохраняя формулировку; пересказывать и сокращать запрещено. Не пересказывай, не сочиняй: бер строку из текста, сохраняй формулировку.
3. Вопросы проверяют понимание, а не заучивание: причины, последовательность, суть реформ, даты-связи. Сформулируй вопрос так, чтобы ответ лежал в предложении из hint.
4. Никакого Markdown внутри строк, никаких пояснений вне JSON.`;

export async function POST(_req: Request, { params }: Params) {
  const { user, error } = await requireUser();
  if (!user) return error!;
  const id = Number((await params).id);

  const [note] = await db.select().from(notes).where(eq(notes.id, id)).limit(1);
  if (!note || note.userId !== user.id) {
    return Response.json({ error: "Конспект не найден" }, { status: 404 });
  }

  const source = note.body.slice(0, 9000);
  let model = "";
  let data: Payload;
  try {
    const res = await chatJson(
      SYSTEM,
      `КОНСПЕКТ «${note.title}»:\n\n${source}`,
      3000,
    );
    model = res.model;
    data = parseJson<Payload>(res.text);
    if (!Array.isArray(data.points) || !Array.isArray(data.quiz) || data.quiz.length < 3) {
      throw new Error("неполный ответ");
    }
  } catch (e) {
    return Response.json(
      { error: `Не удалось объяснить конспект: ${(e as Error).message}` },
      { status: 502 },
    );
  }

  // Подсказка обязана быть строкой из самого конспекта: сверяем и заменяем.
  data.quiz = data.quiz.map((q) => ({ ...q, hint: matchSource(q.hint, source) }));

  // Один живой разбор на конспект: старый убираем.
  await db.delete(explanations).where(eq(explanations.noteId, id));

  const [exp] = await db
    .insert(explanations)
    .values({
      noteId: id,
      userId: user.id,
      lead: String(data.lead ?? "").slice(0, 400),
      points: data.points.slice(0, 7).map((p) => String(p)),
      terms: (data.terms ?? []).slice(0, 6).map((t) => ({
        term: String(t.term),
        short: String(t.short),
      })),
      model,
    })
    .returning();

  const rows = data.quiz.slice(0, 6).map((q, i) => ({
    explanationId: exp.id,
    noteId: id,
    userId: user.id,
    prompt: String(q.prompt),
    options: (q.options ?? []).slice(0, 4).map(String),
    correct: Math.min(3, Math.max(0, Number(q.correct) || 0)),
    hint: String(q.hint ?? "").slice(0, 500),
    ord: i,
  }));

  const inserted = await db.insert(questions).values(rows).returning();

  return Response.json({ explanation: exp, questions: inserted, model });
}
