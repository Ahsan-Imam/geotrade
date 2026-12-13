import { getResults } from './_lib/judge.js';
import { createStore } from './_lib/store.js';

// GET /api/results for the Weekly page. Single-user app: unlisted, not authenticated, like /api/scan.
export async function GET() {
  const { status, body } = await getResults({ store: createStore(process.env) });
  return Response.json(body, { status });
}
