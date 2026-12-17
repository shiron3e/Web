import { PublicError } from '@/server/auth';
import { runCommand } from '@/server/workspace';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  if (request.headers.get('x-kratko') !== '1' || !request.headers.get('content-type')?.startsWith('application/json')) {
    return Response.json({ error: 'Проверь формат запроса.' }, { status: 403 });
  }
  try {
    if (Number(request.headers.get('content-length')) > 300_000) throw new PublicError('Слишком большой запрос.', 413);
    const data = await request.json().catch(() => null);
    if (!data || typeof data !== 'object') throw new PublicError('Проверь формат запроса.');
    const result = await runCommand(request, data.actor, data.revision, data.command);
    return Response.json(result, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    if (error instanceof PublicError) return Response.json({ error: error.message }, { status: error.status });
    console.error('Workspace request failed', error instanceof Error ? error.name : 'unknown error');
    return Response.json({ error: 'Не удалось сохранить изменения. Повтори попытку чуть позже.' }, { status: 500 });
  }
}
