import { runJudge } from './_lib/judge.js';
import { createStore } from './_lib/store.js';

// Vercel cron: GET /api/judge, weekdays after the close (see vercel.json). Vercel sends the CRON_SECRET bearer.
export async function GET(request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const { status, body } = await runJudge({ store: createStore(process.env) });
  return Response.json(body, { status });
}
