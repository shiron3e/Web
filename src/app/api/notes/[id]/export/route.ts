import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { explanations, notes, questions } from "@/db/schema";
import { requireUser } from "@/lib/auth";

type Params = { params: Promise<{ id: string }> };

/** Markdown-выгрузка конспекта: готова к коммиту в репозиторий на GitHub. */
export async function GET(_req: Request, { params }: Params) {
  const { user, error } = await requireUser();
  if (!user) return error!;
  const id = Number((await params).id);

  const [note] = await db.select().from(notes).where(eq(notes.id, id)).limit(1);
  if (!note || note.userId !== user.id) {
    return Response.json({ error: "Не найдено" }, { status: 404 });
  }
  const [exp] = await db
    .select()
    .from(explanations)
    .where(eq(explanations.noteId, id))
    .limit(1);
  const qs = await db
    .select()
    .from(questions)
    .where(eq(questions.noteId, id))
    .orderBy(asc(questions.ord), asc(questions.id));

  const lines: string[] = [];
  lines.push(`# ${note.title}`);
  lines.push("");
  lines.push(`> Предмет: ${note.subject} · Разбор: ${exp ? exp.model : "не делался"}`);
  lines.push("");
  lines.push("## Конспект");
  lines.push("");
  lines.push(note.body);
  if (exp) {
    lines.push("");
    lines.push("## Краткий разбор");
    lines.push("");
    lines.push(exp.lead);
    lines.push("");
    exp.points.forEach((p) => lines.push(`- ${p}`));
    if (exp.terms.length) {
      lines.push("");
      lines.push("### Термины");
      lines.push("");
      exp.terms.forEach((t) => lines.push(`- **${t.term}** — ${t.short}`));
    }
  }
  if (qs.length) {
    lines.push("");
    lines.push("## Тест");
    lines.push("");
    qs.forEach((q, i) => {
      lines.push(`${i + 1}. ${q.prompt}`);
      q.options.forEach((o, oi) => {
        lines.push(`   - ${String.fromCharCode(65 + oi)}. ${o}${oi === q.correct ? " ✅" : ""}`);
      });
      lines.push(`   - _Подсказка из конспекта:_ «${q.hint}»`);
      lines.push("");
    });
  }
  lines.push("");
  lines.push(`_Выгружено из «Конспект» · ${new Date().toISOString().slice(0, 10)}_`);

  const slug =
    note.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 60) || "konspekt";

  return new Response(lines.join("\n"), {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Content-Disposition": `attachment; filename="${slug}.md"`,
    },
  });
}
