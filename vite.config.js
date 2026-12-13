import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

// Dev only: serve POST /api/scan with the same handler Vercel runs, key read from an untracked .env.
const apiScanDev = (mode) => ({
  name: 'api-scan-dev',
  configureServer(server) {
    server.middlewares.use('/api/scan', async (req, res) => {
      if (req.method !== 'POST') {
        res.statusCode = 405;
        return res.end();
      }
      const { runScan } = await server.ssrLoadModule('/api/_lib/scan.js');
      // '' prefix loads non-VITE_ vars too; they stay in this Node process, never the client bundle
      const { GEMINI_API_KEY } = loadEnv(mode, process.cwd(), '');
      const { status, body } = await runScan({ geminiKey: GEMINI_API_KEY });
      res.statusCode = status;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(body));
    });
  },
})

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [react(), apiScanDev(mode)],
}))
