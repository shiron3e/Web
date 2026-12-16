import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { createSession, verifyPassword } from "@/lib/auth";

export async function POST(req: Request) {
  const { login, password } = await req.json().catch(() => ({}));
  if (typeof login !== "string" || typeof password !== "string") {
    return Response.json({ error: "Укажите логин и пароль" }, { status: 400 });
  }
  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.login, login.trim().toLowerCase()))
    .limit(1);
  if (!user || !verifyPassword(password, user.passSalt, user.passHash)) {
    return Response.json({ error: "Неверный логин или пароль" }, { status: 401 });
  }
  await createSession(user.id);
  return Response.json({ id: user.id, login: user.login, name: user.name });
}
