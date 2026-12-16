import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { verifyPassword, createSession } from "@/lib/auth";
import { ensureSeed } from "@/db/seed";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { username?: string; password?: string };
    const username = (body.username || "").trim().toLowerCase();
    const password = body.password || "";
    if (!username || !password) {
      return Response.json({ ok: false, error: "Введите логин и пароль." }, { status: 400 });
    }

    await ensureSeed();

    const rows = await db.select().from(users).where(eq(users.username, username)).limit(1);
    const user = rows[0];
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return Response.json({ ok: false, error: "Неверный логин или пароль." }, { status: 401 });
    }

    await createSession(user.id);
    return Response.json({ ok: true, user: { id: user.id, username: user.username, fullName: user.fullName } });
  } catch (e) {
    return Response.json({ ok: false, error: `Ошибка входа: ${(e as Error).message}` }, { status: 500 });
  }
}
