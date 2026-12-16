import { count, eq, and, sql } from "drizzle-orm";
import { db } from "@/db";
import { attempts, explanations, notes, questions } from "@/db/schema";
import { currentUser } from "@/lib/auth";

export async function GET() {
  const user = await currentUser();
  if (!user) return Response.json({ user: null });

  const [noteCount] = await db
    .select({ n: count() })
    .from(notes)
    .where(eq(notes.userId, user.id));
  const [expCount] = await db
    .select({ n: count() })
    .from(explanations)
    .where(eq(explanations.userId, user.id));
  const [answered] = await db
    .select({
      total: count(),
      right: sql<number>`coalesce(sum(case when ${attempts.correct} then 1 else 0 end), 0)`,
    })
    .from(attempts)
    .where(eq(attempts.userId, user.id));

  return Response.json({
    user: { id: user.id, login: user.login, name: user.name },
    stats: {
      notes: noteCount?.n ?? 0,
      explained: expCount?.n ?? 0,
      answered: answered?.total ?? 0,
      right: Number(answered?.right ?? 0),
    },
  });
}
