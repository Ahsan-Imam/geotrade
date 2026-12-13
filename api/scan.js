import { runScan } from './_lib/scan.js';
import { createStore } from './_lib/store.js';

// Vercel function: POST /api/scan. Single-user app: the endpoint is unlisted, not authenticated.
export async function POST() {
  const { status, body } = await runScan({ geminiKey: process.env.GEMINI_API_KEY, store: createStore(process.env) });
  return Response.json(body, { status });
}
