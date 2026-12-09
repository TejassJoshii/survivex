import type { IncomingMessage, ServerResponse } from 'node:http';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

interface SyncState {
  seq: number;
  incidents: Record<string, Record<string, unknown>>;
  resources: Record<string, Record<string, unknown>>;
  messages: Record<string, Record<string, unknown>>;
  broadcasts: Record<string, Record<string, unknown>>;
  shelters: Record<string, Record<string, unknown>>;
  hazards: Record<string, Record<string, unknown>>;
  roadGraph: Record<string, unknown> | null;
}

function createEmptySyncState(): SyncState {
  return {
    seq: 0,
    incidents: {},
    resources: {},
    messages: {},
    broadcasts: {},
    shelters: {},
    hazards: {},
    roadGraph: null
  };
}

function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += String(chunk);
    });
    req.on('end', () => {
      if (!body) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(body) as Record<string, unknown>);
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function survivexLanSyncPlugin(): Plugin {
  let state = createEmptySyncState();
  const sseClients = new Set<ServerResponse>();

  const broadcastState = () => {
    const payload = `data: ${JSON.stringify(state)}\n\n`;
    for (const res of sseClients) {
      try {
        res.write(payload);
      } catch {
        sseClients.delete(res);
      }
    }
  };

  return {
    name: 'survivex-lan-sync',
    configureServer(server) {
      server.middlewares.use('/__aegis_sync', async (req, res, next) => {
        const url = req.url ?? '/';

        if (req.method === 'GET' && url.startsWith('/stream')) {
          res.writeHead(200, {
            'Content-Type': 'text/event-stream',
            'Cache-Control': 'no-cache',
            Connection: 'keep-alive',
            'Access-Control-Allow-Origin': '*'
          });
          res.write(`data: ${JSON.stringify(state)}\n\n`);
          sseClients.add(res);
          req.on('close', () => {
            sseClients.delete(res);
          });
          return;
        }

        if (req.method === 'GET' && url.startsWith('/state')) {
          res.writeHead(200, {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
          });
          res.end(JSON.stringify(state));
          return;
        }

        if (req.method === 'POST' && url.startsWith('/mutate')) {
          try {
            const patch = await readJsonBody(req);
            if (patch.reset === true) {
              state = createEmptySyncState();
            } else {
              const mergeBucket = (
                target: Record<string, Record<string, unknown>>,
                incoming: unknown
              ) => {
                if (!Array.isArray(incoming)) return;
                for (const item of incoming) {
                  if (item && typeof item === 'object' && 'id' in item) {
                    const rec = item as Record<string, unknown>;
                    const id = String(rec.id);
                    const prev = target[id];
                    const prevVer = typeof prev?.version === 'number' ? prev.version : 0;
                    const nextVer = typeof rec.version === 'number' ? rec.version : 0;
                    const prevTime = typeof prev?.updatedAt === 'string' ? prev.updatedAt : '';
                    const nextTime = typeof rec.updatedAt === 'string' ? rec.updatedAt : '';
                    if (!prev || nextVer >= prevVer || nextTime >= prevTime) {
                      target[id] = rec;
                    }
                  }
                }
              };

              mergeBucket(state.incidents, patch.incidents);
              mergeBucket(state.resources, patch.resources);
              mergeBucket(state.messages, patch.messages);
              mergeBucket(state.broadcasts, patch.broadcasts);
              mergeBucket(state.shelters, patch.shelters);
              mergeBucket(state.hazards, patch.hazards);
              if (patch.roadGraph && typeof patch.roadGraph === 'object') {
                state.roadGraph = patch.roadGraph as Record<string, unknown>;
              }
            }

            state.seq += 1;
            broadcastState();
            res.writeHead(200, {
              'Content-Type': 'application/json',
              'Access-Control-Allow-Origin': '*'
            });
            res.end(JSON.stringify({ ok: true, seq: state.seq }));
          } catch {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: false }));
          }
          return;
        }

        next();
      });
    }
  };
}

export default defineConfig({
  plugins: [react(), survivexLanSyncPlugin()],
  server: {
    host: true,
    port: 5173
  },
  build: {
    outDir: 'dist',
    sourcemap: true
  }
});
