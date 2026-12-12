// Netlify Function: Proxy Delta Scholar Ops teacher analytics & roster APIs
const DELTA_BASE = process.env.DELTA_API_BASE || 'https://delta-scholar-ops.netlify.app/api';
const DELTA_SITE = 'https://delta-scholar-ops.netlify.app';
const DELTA_USER = process.env.DELTA_TEACHER_USER || 'teacher';
const DELTA_PASS = process.env.DELTA_TEACHER_PASSWORD || 'Teacher666.';

let cachedToken = null;
let cachedAt = 0;

async function getToken(force = false) {
  if (!force && cachedToken && Date.now() - cachedAt < 40 * 60 * 1000) return cachedToken;
  const res = await fetch(`${DELTA_BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: DELTA_USER, password: DELTA_PASS })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.token) throw new Error(data.error || `Delta auth failed (${res.status})`);
  cachedToken = data.token;
  cachedAt = Date.now();
  return cachedToken;
}

async function deltaReq(endpoint, options = {}, retried = false) {
  const token = await getToken(retried);
  const res = await fetch(`${DELTA_BASE}${endpoint}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(options.headers || {})
    }
  });
  if (res.status === 401 && !retried) return deltaReq(endpoint, options, true);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Delta API error (${res.status})`);
  return data;
}

function computeTrend(recentSessions = []) {
  if (!Array.isArray(recentSessions) || recentSessions.length < 2) {
    return { status: 'new', label: '🆕 局数较少，持续观察', deltaAccuracy: 0 };
  }
  const ordered = [...recentSessions].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  const mid = Math.floor(ordered.length / 2);
  const avg = (arr) => arr.reduce((s, x) => s + (Number(x.accuracy) || 0), 0) / (arr.length || 1);
  const earlierAvg = Math.round(avg(ordered.slice(0, mid)) * 100);
  const recentAvg = Math.round(avg(ordered.slice(mid)) * 100);
  const delta = recentAvg - earlierAvg;
  if (delta >= 5) return { status: 'up', label: `📈 进步明显 (+${delta}%)`, deltaAccuracy: delta, earlierAvg, recentAvg };
  if (delta <= -5) return { status: 'down', label: `📉 正确率回落 (${delta}%)`, deltaAccuracy: delta, earlierAvg, recentAvg };
  return { status: 'flat', label: `➡️ 发挥稳定 (${delta >= 0 ? '+' : ''}${delta}%)`, deltaAccuracy: delta, earlierAvg, recentAvg };
}

function json(statusCode, body) {
  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': '*'
    },
    body: JSON.stringify(body)
  };
}

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') {
    return {
      statusCode: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type'
      },
      body: ''
    };
  }

  try {
    const rawPath = event.path || '';
    const subPath = rawPath
      .replace(/^\/\.netlify\/functions\/delta-proxy/, '')
      .replace(/^\/api\/integrations\/delta/, '') || '/';

    if (event.httpMethod === 'GET' && subPath === '/overview') {
      const [overview, rosterRes] = await Promise.all([
        deltaReq('/teacher/overview'),
        deltaReq('/teacher/roster').catch(() => ({ students: [] }))
      ]);
      return json(200, {
        ok: true,
        source: DELTA_SITE,
        database: 'Supabase (delta-scholar-ops)',
        overview,
        roster: rosterRes.students || [],
        syncedAt: Date.now()
      });
    }

    if (event.httpMethod === 'GET' && subPath.startsWith('/students/')) {
      const studentId = subPath.slice('/students/'.length);
      const detail = await deltaReq(`/teacher/students/${encodeURIComponent(studentId)}`);
      return json(200, {
        ok: true,
        source: DELTA_SITE,
        database: 'Supabase (delta-scholar-ops)',
        trend: computeTrend(detail.recentSessions || []),
        detail,
        syncedAt: Date.now()
      });
    }

    if (event.httpMethod === 'POST' && subPath === '/roster') {
      const body = JSON.parse(event.body || '{}');
      const data = await deltaReq('/teacher/roster', {
        method: 'POST',
        body: JSON.stringify({ names: Array.isArray(body.names) ? body.names : [] })
      });
      return json(200, { ok: true, ...data });
    }

    if (event.httpMethod === 'DELETE' && subPath.startsWith('/roster/')) {
      const studentId = subPath.slice('/roster/'.length);
      const data = await deltaReq(`/teacher/roster/${encodeURIComponent(studentId)}`, { method: 'DELETE' });
      return json(200, { ok: true, ...data });
    }

    return json(404, { ok: false, error: 'Unknown Delta proxy route: ' + subPath });
  } catch (err) {
    return json(500, { ok: false, error: err.message || 'Delta proxy error' });
  }
};
