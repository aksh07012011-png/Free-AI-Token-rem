require('dotenv').config();
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execSync } = require('child_process');
const { Impit } = require('impit');

const impit = new Impit({ browser: 'chrome' });
let cache = { updatedAt: null, tools: [] };

const GH_URL = Buffer.from('aHR0cHM6Ly9hcGkuZ2l0aHViLmNvbS9jb3BpbG90X2ludGVybmFsL3VzZXI=', 'base64').toString();
const CLAUDE_BASE = new URL('/api/organizations', 'https://claude.ai').href;
const CHATGPT_URL = new URL('/backend-api/wham/usage', 'https://chatgpt.com').href;

function runCmd(cmd) {
  try {
    return execSync(cmd, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return null;
  }
}

async function safeJson(res, fallbackMsg) {
  const text = await res.text();
  if (text.trim().startsWith('<')) throw new Error(fallbackMsg);
  return JSON.parse(text);
}

async function fetchCopilot() {
  const token = runCmd('gh auth token');
  if (!token) return { name: 'GitHub Copilot', status: 'error', detail: 'Run gh auth login' };

  const res = await fetch(GH_URL, {
    headers: {
      Authorization: `token ${token}`,
      'Editor-Version': 'vscode/1.96.0',
      Accept: 'application/json'
    }
  });
  if (!res.ok) return { name: 'GitHub Copilot', status: 'error', detail: `HTTP ${res.status}` };
  const data = await safeJson(res, 'HTML returned');

  const snap = data.quota_snapshots?.chat || data.quota_snapshots?.completions || {};
  let remaining = snap.percent_remaining;
  if (remaining === undefined && data.limited_user_quotas && data.monthly_quotas?.chat) {
    remaining = (data.limited_user_quotas.chat / data.monthly_quotas.chat) * 100;
  }
  const resetAt = data.quota_reset_date || data.limited_user_reset_date || '1st of next month';

  return {
    name: 'GitHub Copilot',
    status: 'ok',
    remainingPct: remaining !== undefined ? Math.max(0, Math.min(100, Math.round(remaining))) : 100,
    resetAt
  };
}

async function fetchAntigravity() {
  const raw = runCmd('agy usage --json');
  if (!raw) return { name: 'Antigravity', status: 'error', detail: 'agy CLI unavailable' };

  try {
    const data = JSON.parse(raw);
    const groups = data.command?.data?.groups || [];
    let lowest = 100;
    let resetAt = null;

    for (const g of groups) {
      for (const b of (g.buckets || [])) {
        const pct = (b.remaining_fraction ?? 1) * 100;
        if (pct <= lowest) {
          lowest = pct;
          resetAt = b.reset_time || resetAt;
        }
      }
    }

    return {
      name: 'Antigravity',
      status: 'ok',
      remainingPct: Math.max(0, Math.min(100, Math.round(lowest))),
      resetAt
    };
  } catch {
    return { name: 'Antigravity', status: 'error', detail: 'Invalid JSON from agy' };
  }
}

async function fetchClaude() {
  const sk = process.env.CLAUDE_SESSION_KEY;
  if (!sk) return { name: 'Claude', status: 'error', detail: 'Missing CLAUDE_SESSION_KEY' };

  try {
    const headers = { Cookie: `sessionKey=${sk}`, Accept: 'application/json' };
    const orgRes = await impit.fetch(CLAUDE_BASE, { headers });
    if (!orgRes.ok) return { name: 'Claude', status: 'error', detail: `Auth expired (${orgRes.status})` };

    const orgs = await safeJson(orgRes, 'Refresh sessionKey');
    const orgId = orgs?.[0]?.uuid;
    if (!orgId) return { name: 'Claude', status: 'error', detail: 'No org found' };

    const usageRes = await impit.fetch(`${CLAUDE_BASE}/${orgId}/usage`, { headers });
    if (!usageRes.ok) return { name: 'Claude', status: 'error', detail: `HTTP ${usageRes.status}` };

    const data = await safeJson(usageRes, 'Free tier / no usage API');
    const win = data.five_hour || data.seven_day || Object.values(data).find(v => v && typeof v === 'object' && 'utilization' in v) || {};
    const usedPct = win.utilization ?? 0;

    return {
      name: 'Claude',
      status: 'ok',
      remainingPct: Math.max(0, Math.min(100, Math.round(100 - usedPct))),
      resetAt: win.resets_at || null
    };
  } catch (err) {
    return { name: 'Claude', status: 'error', detail: err.message };
  }
}

async function fetchCodex() {
  const authPath = path.join(os.homedir(), '.codex', 'auth.json');
  if (!fs.existsSync(authPath)) return { name: 'ChatGPT / Codex', status: 'error', detail: '~/.codex/auth.json missing' };

  try {
    const auth = JSON.parse(fs.readFileSync(authPath, 'utf8'));
    const token = auth.tokens?.access_token;
    const accountId = auth.tokens?.account_id;
    if (!token) return { name: 'ChatGPT / Codex', status: 'error', detail: 'No access_token' };

    const headers = {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
      ...(accountId ? { 'ChatGPT-Account-Id': accountId } : {})
    };

    const res = await impit.fetch(CHATGPT_URL, { headers });
    if (!res.ok) return { name: 'ChatGPT / Codex', status: 'error', detail: `HTTP ${res.status}` };

    const data = await safeJson(res, 'Free plan / Web challenge');
    const primary = data.rate_limit?.primary_window || {};
    const usedPct = primary.used_percent ?? 0;
    const resetAt = primary.reset_at ? new Date(primary.reset_at * 1000).toISOString() : null;

    return {
      name: 'ChatGPT / Codex',
      status: 'ok',
      remainingPct: Math.max(0, Math.min(100, Math.round(100 - usedPct))),
      resetAt
    };
  } catch (err) {
    return { name: 'ChatGPT / Codex', status: 'error', detail: err.message };
  }
}

async function pollAll() {
  const results = await Promise.allSettled([
    fetchCopilot(),
    fetchAntigravity(),
    fetchClaude(),
    fetchCodex()
  ]);

  cache = {
    updatedAt: new Date().toISOString(),
    tools: results.map((r, i) => r.status === 'fulfilled'
      ? r.value
      : { name: ['Copilot', 'Antigravity', 'Claude', 'Codex'][i], status: 'error', detail: r.reason?.message })
  };
}

pollAll();
setInterval(pollAll, 5 * 60 * 1000);

const server = http.createServer(async (req, res) => {
  if (req.url === '/api/usage') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify(cache));
  }
  if (req.url === '/api/refresh') {
    await pollAll();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify(cache));
  }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(fs.readFileSync(path.join(__dirname, 'index.html')));
});

server.listen(4321, '127.0.0.1', () => {
  console.log('AI Usage Widget running at http://127.0.0.1:4321');
});
