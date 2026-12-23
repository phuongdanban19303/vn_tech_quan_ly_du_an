import http from 'node:http';
import crypto from 'node:crypto';
import { loadConfig } from './config.js';
import { createLanguageModel } from './provider.js';
import { createBackendClient } from './tools/backendClient.js';
import { createTelegramAiAgent } from './agent.js';

function secretsEqual(provided, expected) {
  if (!expected || typeof provided !== 'string') return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function sendJson(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

function readJsonBody(req, maxBytes = 64 * 1024) {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve(text ? JSON.parse(text) : {});
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

const config = loadConfig();
const hasApiKey = Boolean(config.apiKey);
const model = hasApiKey ? createLanguageModel(config) : null;
const backendClient = createBackendClient({
  baseUrl: config.backendInternalUrl,
  internalSecret: config.internalSecret,
  timeoutMs: config.backendTimeoutMs
});
const agent = model ? createTelegramAiAgent({ config, model, backendClient }) : null;

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://localhost:${config.port}`);

  if (req.method === 'GET' && url.pathname === '/health') {
    return sendJson(res, 200, {
      ok: true,
      configured: Boolean(agent && config.internalSecret),
      provider: config.provider,
      model: config.model
    });
  }

  if (!secretsEqual(req.headers['x-internal-secret'], config.internalSecret)) {
    return sendJson(res, 401, { error: 'Unauthorized internal request' });
  }

  if (req.method === 'GET' && url.pathname === '/v1/usage') {
    return sendJson(res, 200, agent ? agent.getUsageSnapshot() : { day: '', globalTurns: 0, globalTokens: 0 });
  }

  if (req.method === 'POST' && url.pathname === '/v1/agent/turn') {
    if (!agent) {
      return sendJson(res, 503, {
        decision: 'error',
        replyText: 'AI Bot chưa được cấu hình AI_API_KEY trên máy chủ.',
        pendingAction: null
      });
    }
    try {
      const body = await readJsonBody(req);
      const outcome = await agent.handleTurn(body);
      return sendJson(res, 200, outcome);
    } catch (err) {
      return sendJson(res, 400, { error: err?.message || 'Bad request' });
    }
  }

  return sendJson(res, 404, { error: 'Not found' });
});

server.listen(config.port, '0.0.0.0', () => {
  console.log(JSON.stringify({
    tag: 'AI_AGENT_BOOT',
    port: config.port,
    provider: config.provider,
    model: config.model,
    configured: Boolean(agent && config.internalSecret)
  }));
});
