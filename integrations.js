// 第三方教育游戏云端教师数据聚合模块（服务端只读/受控代理）
// 1) Delta Scholar Ops -> https://delta-scholar-ops.netlify.app (Supabase 云端数据库)
// 2) Shopkeeper Math 2026 -> https://shopkeeper-math-2026.web.app (Firebase Firestore 云端数据库)
const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, 'data');
const SNAPSHOT_FILE = path.join(DATA_DIR, 'shopkeeper_snapshots.json');

const DELTA_CONFIG = {
  baseUrl: process.env.DELTA_API_BASE || 'https://delta-scholar-ops.netlify.app/api',
  siteUrl: 'https://delta-scholar-ops.netlify.app',
  databaseLabel: 'Supabase (delta-scholar-ops)',
  username: process.env.DELTA_TEACHER_USER || 'teacher',
  password: process.env.DELTA_TEACHER_PASSWORD || 'Teacher666.'
};

const SHOPKEEPER_CONFIG = {
  siteUrl: 'https://shopkeeper-math-2026.web.app',
  supabaseUrl: process.env.SUPABASE_URL || 'https://miqqybmwkoojbqqdpzdv.supabase.co',
  supabaseKey: process.env.SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_kep5-CAChp2ifjLnzy12Lg_xIAeD7cq',
  databaseLabel: 'Supabase 统一数据库 (shopkeeper_students)'
};

// ==================== 1. Delta Scholar Ops ====================
let deltaToken = null;
let deltaTokenAt = 0;

async function getDeltaToken(forceRefresh = false) {
  if (!forceRefresh && deltaToken && Date.now() - deltaTokenAt < 45 * 60 * 1000) {
    return deltaToken;
  }
  const res = await fetch(`${DELTA_CONFIG.baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: DELTA_CONFIG.username, password: DELTA_CONFIG.password })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.token) {
    throw new Error(data.error || `Delta Scholar Ops 教师认证失败 (HTTP ${res.status})`);
  }
  deltaToken = data.token;
  deltaTokenAt = Date.now();
  return deltaToken;
}

async function deltaRequest(endpoint, options = {}, retried = false) {
  const token = await getDeltaToken(retried);
  const res = await fetch(`${DELTA_CONFIG.baseUrl}${endpoint}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(options.headers || {})
    }
  });
  if (res.status === 401 && !retried) {
    return deltaRequest(endpoint, options, true);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Delta API 错误 (HTTP ${res.status})`);
  }
  return data;
}

async function getDeltaOverview() {
  const [overview, rosterRes] = await Promise.all([
    deltaRequest('/teacher/overview'),
    deltaRequest('/teacher/roster').catch(() => ({ students: [] }))
  ]);
  return {
    ok: true,
    source: DELTA_CONFIG.siteUrl,
    database: DELTA_CONFIG.databaseLabel,
    overview,
    roster: rosterRes.students || [],
    syncedAt: Date.now()
  };
}

function computeDeltaTrend(recentSessions = []) {
  if (!Array.isArray(recentSessions) || recentSessions.length < 2) {
    return { status: 'new', label: '🆕 局数较少，持续观察', deltaAccuracy: 0 };
  }
  // recentSessions 通常按时间倒序（最新在前），按时间正序排一下再分前后半段对比
  const ordered = [...recentSessions].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  const mid = Math.floor(ordered.length / 2);
  const earlier = ordered.slice(0, mid);
  const recent = ordered.slice(mid);
  const avg = (arr) => arr.reduce((sum, s) => sum + (Number(s.accuracy) || 0), 0) / (arr.length || 1);
  const earlierAvg = Math.round(avg(earlier) * 100);
  const recentAvg = Math.round(avg(recent) * 100);
  const delta = recentAvg - earlierAvg;

  if (delta >= 5) {
    return { status: 'up', label: `📈 进步明显 (+${delta}%)`, deltaAccuracy: delta, earlierAvg, recentAvg };
  }
  if (delta <= -5) {
    return { status: 'down', label: `📉 正确率回落 (${delta}%)`, deltaAccuracy: delta, earlierAvg, recentAvg };
  }
  return { status: 'flat', label: `➡️ 发挥稳定 (${delta >= 0 ? '+' : ''}${delta}%)`, deltaAccuracy: delta, earlierAvg, recentAvg };
}

async function getDeltaStudentDetail(studentId) {
  const detail = await deltaRequest(`/teacher/students/${encodeURIComponent(studentId)}`);
  return {
    ok: true,
    source: DELTA_CONFIG.siteUrl,
    database: DELTA_CONFIG.databaseLabel,
    trend: computeDeltaTrend(detail.recentSessions || []),
    detail,
    syncedAt: Date.now()
  };
}

async function addDeltaRoster(names = []) {
  return deltaRequest('/teacher/roster', {
    method: 'POST',
    body: JSON.stringify({ names })
  });
}

async function deleteDeltaRoster(studentId) {
  return deltaRequest(`/teacher/roster/${encodeURIComponent(studentId)}`, {
    method: 'DELETE'
  });
}

// ==================== 2. Shopkeeper Math 2026 (统一 Supabase shopkeeper_students 表) ====================
function loadShopkeeperSnapshots() {
  try {
    if (fs.existsSync(SNAPSHOT_FILE)) {
      return JSON.parse(fs.readFileSync(SNAPSHOT_FILE, 'utf8'));
    }
  } catch {}
  return { byStudent: {} };
}

function saveShopkeeperSnapshots(data) {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(SNAPSHOT_FILE, JSON.stringify(data, null, 2), 'utf8');
  } catch {}
}

function getTodayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

async function getShopkeeperOverview() {
  const res = await fetch(
    `${SHOPKEEPER_CONFIG.supabaseUrl}/rest/v1/shopkeeper_students?select=*&order=cleared_count.desc,total_stars.desc&limit=500`,
    {
      headers: {
        apikey: SHOPKEEPER_CONFIG.supabaseKey,
        Authorization: `Bearer ${SHOPKEEPER_CONFIG.supabaseKey}`
      }
    }
  );
  const rows = await res.json().catch(() => []);
  if (!res.ok || !Array.isArray(rows)) {
    throw new Error((rows && rows.message) || `Supabase 读取 shopkeeper_students 失败 (HTTP ${res.status})`);
  }

  const today = getTodayKey();
  const snap = loadShopkeeperSnapshots();
  let snapChanged = false;

  const students = rows
    .filter(r => r && r.name)
    .map(r => {
      const uid = r.student_key || r.username;
      const clearedCount = Number(r.cleared_count) || 0;
      const totalStars = Number(r.total_stars) || 0;
      const timedBestCorrect = Number(r.timed_best_correct) || 0;
      const timedLowestLoss = Number(r.timed_lowest_loss) || 0;
      const totalExp = Number(r.total_exp) || 0;

      const prev = snap.byStudent[uid];
      let deltaCleared = 0;
      let deltaStars = 0;
      let deltaBestCorrect = 0;
      let trendLabel = '🆕 首次收录';

      if (!prev) {
        snap.byStudent[uid] = {
          baselineDate: today,
          baselineCleared: clearedCount,
          baselineStars: totalStars,
          baselineBestCorrect: timedBestCorrect,
          lastCleared: clearedCount,
          lastStars: totalStars,
          lastBestCorrect: timedBestCorrect
        };
        snapChanged = true;
      } else {
        if (prev.baselineDate !== today) {
          prev.baselineDate = today;
          prev.baselineCleared = prev.lastCleared ?? clearedCount;
          prev.baselineStars = prev.lastStars ?? totalStars;
          prev.baselineBestCorrect = prev.lastBestCorrect ?? timedBestCorrect;
          snapChanged = true;
        }
        deltaCleared = clearedCount - (prev.baselineCleared ?? clearedCount);
        deltaStars = totalStars - (prev.baselineStars ?? totalStars);
        deltaBestCorrect = timedBestCorrect - (prev.baselineBestCorrect ?? timedBestCorrect);

        if (prev.lastCleared !== clearedCount || prev.lastStars !== totalStars || prev.lastBestCorrect !== timedBestCorrect) {
          prev.lastCleared = clearedCount;
          prev.lastStars = totalStars;
          prev.lastBestCorrect = timedBestCorrect;
          snapChanged = true;
        }

        if (deltaCleared > 0 || deltaStars > 0 || deltaBestCorrect > 0) {
          const parts = [];
          if (deltaCleared > 0) parts.push(`+${deltaCleared} 关`);
          if (deltaStars > 0) parts.push(`+${deltaStars} ⭐`);
          if (deltaBestCorrect > 0) parts.push(`连对 +${deltaBestCorrect}`);
          trendLabel = `📈 今日进步 (${parts.join(' / ')})`;
        } else {
          trendLabel = '➡️ 今日暂无新进度';
        }
      }

      return {
        uid,
        username: r.username || '',
        name: r.name || r.username || '未命名学生',
        clearedCount,
        totalStars,
        totalExp,
        coins: Number(r.coins) || 0,
        diamonds: Number(r.diamonds) || 0,
        timedBestCorrect,
        timedLowestLoss,
        timedDigitLevel: Number(r.timed_digit_level) || 1,
        timedShopId: r.timed_shop_id || 'breakfast',
        clearedShopStages: r.cleared_shop_stages || {},
        updatedAt: r.updated_at || r.created_at || null,
        deltaCleared,
        deltaStars,
        deltaBestCorrect,
        trendLabel
      };
    })
    .sort((a, b) => (b.clearedCount - a.clearedCount) || (b.totalStars - a.totalStars));

  if (snapChanged) saveShopkeeperSnapshots(snap);

  const summary = {
    totalStudents: students.length,
    totalClearedAll: students.reduce((sum, s) => sum + s.clearedCount, 0),
    totalStarsAll: students.reduce((sum, s) => sum + s.totalStars, 0),
    topTimedBest: students.reduce((mx, s) => Math.max(mx, s.timedBestCorrect), 0),
    progressedToday: students.filter(s => s.deltaCleared > 0 || s.deltaStars > 0 || s.deltaBestCorrect > 0).length
  };

  return {
    ok: true,
    source: SHOPKEEPER_CONFIG.siteUrl,
    database: SHOPKEEPER_CONFIG.databaseLabel,
    summary,
    students,
    syncedAt: Date.now()
  };
}

module.exports = {
  getDeltaOverview,
  getDeltaStudentDetail,
  addDeltaRoster,
  deleteDeltaRoster,
  getShopkeeperOverview
};
