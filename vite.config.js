import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

// Dev only: serve /api/* with the same _lib functions Vercel runs; secrets read from an untracked .env.
// /api/judge skips the CRON_SECRET check here so it can be triggered by hand: curl localhost:5173/api/judge
const ROUTES = {
  '/api/scan':    { method: 'POST', run: (lib, env, store) => lib.scan.runScan({ geminiKey: env.GEMINI_API_KEY, store }) },
  '/api/judge':   { method: 'GET',  run: (lib, env, store) => lib.judge.runJudge({ store }) },
  '/api/results': { method: 'GET',  run: (lib, env, store) => lib.judge.getResults({ store }) },
}

const apiDev = (mode) => ({
  name: 'api-dev',
  configureServer(server) {
    for (const [path, route] of Object.entries(ROUTES)) {
      server.middlewares.use(path, async (req, res) => {
        if (req.method !== route.method) {
          res.statusCode = 405;
          return res.end();
        }
        let status, body;
        try {
          const lib = {
            scan: await server.ssrLoadModule('/api/_lib/scan.js'),
            judge: await server.ssrLoadModule('/api/_lib/judge.js'),
            store: await server.ssrLoadModule('/api/_lib/store.js'),
          };
          // '' prefix loads non-VITE_ vars too; they stay in this Node process, never the client bundle
          const env = loadEnv(mode, process.cwd(), '');
          ({ status, body } = await route.run(lib, env, lib.store.createStore(env)));
        } catch (err) {
          status = 500;
          body = { error: err.message };
        }
        res.statusCode = status;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify(body));
      });
    }
  },
})

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [react(), apiDev(mode)],
}))
