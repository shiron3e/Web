import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { notes } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { buildSummary } from "@/lib/ai";

type Mode = "short" | "normal" | "detailed";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ ok: false, error: "Сессия истекла." }, { status: 401 });
  const { id } = await ctx.params;
  const noteId = Number(id);

  try {
    const body = (await req.json().catch(() => ({}))) as { mode?: Mode };
    const rows = await db
      .select()
      .from(notes)
      .where(and(eq(notes.id, noteId), eq(notes.userId, user.id)))
      .limit(1);
    const note = rows[0];
    if (!note) return Response.json({ ok: false, error: "Конспект не найден." }, { status: 404 });

    const summary = buildSummary(note.sourceText);
    await db.update(notes).set({ summary, updatedAt: new Date() }).where(eq(notes.id, note.id));

    const mode: Mode = body.mode === "short" || body.mode === "detailed" ? body.mode : "normal";
    const shaped =
      mode === "short"
        ? { ...summary, bullets: summary.bullets.slice(0, 2), defs: summary.defs.slice(0, 2) }
        : mode === "detailed"
          ? summary
          : { ...summary, bullets: summary.bullets.slice(0, 4), defs: summary.defs.slice(0, 3) };

    return Response.json({ ok: true, summary: shaped, mode });
  } catch (e) {
    return Response.json({ ok: false, error: `Не удалось пересобрать: ${(e as Error).message}` }, { status: 500 });
  }
}
