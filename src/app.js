import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(__dirname, '..', 'public');

export function createApp(env = process.env) {
  const app = express();
  const environment = env.APP_ENV || 'development';
  const revision = env.APP_REVISION || 'local';

  app.get('/health', (req, res) => {
    res.json({
      status: 'ok',
      revision,
      uptimeSeconds: Math.floor(process.uptime())
    });
  });

  app.get('/api/hello', (req, res) => {
    res.json({
      message: 'Hello from Shipcheck!',
      environment,
      revision
    });
  });

  app.use(express.static(publicDir));

  app.use((req, res) => {
    res.status(404).json({ error: 'Not found' });
  });

  return app;
}
