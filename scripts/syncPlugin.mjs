function mergeIncident(existing, incoming) {
  const indicators = [...new Set([...(existing.severityIndicators || []), ...(incoming.severityIndicators || [])])];
  const merged = { ...existing };
  for (const key of ['type', 'title', 'description', 'area', 'location', 'locationAccuracy', 'locationTimestamp', 'battery', 'profile', 'contact', 'image', 'affectedPeople', 'suggestedPriority']) {
    if (incoming[key] !== undefined && incoming[key] !== null && incoming[key] !== '') merged[key] = incoming[key];
  }
  merged.severityIndicators = indicators;
  if (incoming.status === 'Cancelled' && existing.status === 'Reported') merged.status = 'Cancelled';
  if (existing.transmissionStatus !== 'Responder acknowledged') merged.transmissionStatus = 'Demo received';
  merged.updatedAt = Math.max(existing.updatedAt || 0, incoming.updatedAt || Date.now());
  return merged;
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', chunk => {
      data += chunk;
      if (data.length > 5_000_000) reject(new Error('Payload too large'));
    });
    req.on('end', () => {
      try { resolve(data ? JSON.parse(data) : {}); }
      catch (e) { reject(e); }
    });
    req.on('error', reject);
  });
}

export function lanSyncPlugin() {
  let serverState = null;
  let version = 0;
  const clients = new Set();

  function broadcast() {
    const msg = `data: ${JSON.stringify({ version })}\n\n`;
    for (const res of clients) {
      try { res.write(msg); } catch { clients.delete(res); }
    }
  }

  function sendJson(res, status, obj) {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify(obj));
  }

  function attachMiddleware(middlewares) {
    middlewares.use(async (req, res, next) => {
      const url = (req.url || '').split('?')[0];
      if (!url.startsWith('/api/sync/')) return next();

      try {
        if (req.method === 'GET' && url === '/api/sync/events') {
          res.writeHead(200, {
            'Content-Type': 'text/event-stream',
            'Cache-Control': 'no-cache, no-transform',
            Connection: 'keep-alive'
          });
          res.write(`data: ${JSON.stringify({ version })}\n\n`);
          clients.add(res);
          const ping = setInterval(() => {
            try { res.write(': ping\n\n'); } catch { clearInterval(ping); clients.delete(res); }
          }, 25000);
          req.on('close', () => { clearInterval(ping); clients.delete(res); });
          return;
        }

        if (req.method === 'GET' && url === '/api/sync/state') {
          return sendJson(res, 200, { version, state: serverState });
        }

        if (req.method === 'POST' && url === '/api/sync/init') {
          const body = await readBody(req);
          if (!serverState && body.state) {
            serverState = body.state;
            version++;
            broadcast();
          }
          return sendJson(res, 200, { version, state: serverState });
        }

        if (req.method === 'POST' && url === '/api/sync/incident') {
          const body = await readBody(req);
          const inc = body.incident;
          if (!inc || !inc.id) return sendJson(res, 400, { error: 'Invalid incident' });
          if (!serverState) return sendJson(res, 200, { version, state: null });
          const incoming = {
            ...inc,
            transmissionStatus: inc.transmissionStatus === 'Responder acknowledged' ? 'Responder acknowledged' : 'Demo received'
          };
          const idx = serverState.incidents.findIndex(x => x.id === incoming.id);
          if (idx >= 0) serverState.incidents[idx] = mergeIncident(serverState.incidents[idx], incoming);
          else serverState.incidents.unshift(incoming);
          version++;
          broadcast();
          return sendJson(res, 200, { version, state: serverState });
        }

        if (req.method === 'POST' && url === '/api/sync/state') {
          const body = await readBody(req);
          if (!body.state) return sendJson(res, 400, { error: 'Missing state' });
          if (body.reset || !serverState) {
            serverState = body.state;
          } else {
            const incomingIds = new Set(body.state.incidents.map(x => x.id));
            const extraFromOtherDevices = serverState.incidents.filter(
              x => !incomingIds.has(x.id) && x.source !== 'Simulation' && x.createdAt >= (body.state.seededAt || 0)
            );
            serverState = {
              ...body.state,
              incidents: [...extraFromOtherDevices, ...body.state.incidents]
            };
          }
          version++;
          broadcast();
          return sendJson(res, 200, { version, state: serverState });
        }

        return sendJson(res, 404, { error: 'Unknown sync route' });
      } catch (err) {
        return sendJson(res, 500, { error: err instanceof Error ? err.message : String(err) });
      }
    });
  }

  return {
    name: 'survivex-lan-sync',
    configureServer(server) { attachMiddleware(server.middlewares); },
    configurePreviewServer(server) { attachMiddleware(server.middlewares); }
  };
}
