// 育博教育系统 · 共享后端数据库 + 实时同步服务器（零外部依赖）
// 支持：
// 1) 双入口路由：学生端 (/ 或 /student.html) 与 老师端 (/teacher 或 /teacher.html)
// 2) 共享持久化数据库 (data/db.json) + 共享媒体存储 (data/media/)
// 3) 按模块原子合并更新 (/api/state/patch, /api/activity, /api/student/pet-action)，防止师生并发写互相覆盖
// 4) SSE 实时推送 (/api/events)，老师改分秒级同步至学生端，学生游玩时长与任务记录秒级同步至老师看板
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const {
  getDeltaOverview,
  getDeltaStudentDetail,
  addDeltaRoster,
  deleteDeltaRoster,
  getShopkeeperOverview
} = require('./integrations');

const PORT = Number(process.env.PORT || 8080);
const HOST = process.env.HOST || '0.0.0.0';
const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, 'data');
const MEDIA_DIR = path.join(DATA_DIR, 'media');
const DB_FILE = path.join(DATA_DIR, 'db.json');

fs.mkdirSync(MEDIA_DIR, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon'
};

// ==================== 共享数据库内存缓存 + 原子落盘 ====================
let dbEnvelope = {
  version: 0,
  updatedAt: 0,
  state: null
};

function inferGradeFromClassName(name = '') {
  const upper = String(name).toUpperCase();
  const mP = upper.match(/(?:^|[^A-Z])(?:P|Y|YEAR)\s*([1-6])(?:\b|$)/);
  if (mP) return 'Y' + mP[1];
  const mF = upper.match(/(?:^|[^A-Z])(?:F|FORM)\s*([1-3])(?:\b|$)/);
  if (mF) return 'F' + mF[1];
  return 'Y4';
}

function encodeStudentEmailServer(grade, name) {
  const cleanGrade = String(grade || '').trim().toLowerCase();
  const cleanName = String(name || '').trim().toLowerCase().replace(/\s+/g, '');
  const hex = Buffer.from(cleanName, 'utf8').toString('hex');
  return `g_${cleanGrade}_${hex}@school.local`;
}

/**
 * 强制同步 classroomDatabase 与 users：
 * - 老师在 page_score.html 新建/改名/删掉学生时，自动补齐 uid 并同步学生登录账号（默认密码 123456）
 * - 自动清理已从班级中删除的残留幽灵学生账号，防止师生端脱节
 */
function reconcileUsersWithClassroomDatabase(st) {
  if (!st || !st.classroomDatabase || !Array.isArray(st.classroomDatabase.classesList)) return;
  st.users = st.users || {};

  const activeUids = new Set();
  const usedEmails = new Set();
  for (const u of Object.values(st.users)) {
    if (u && u.role !== 'student' && u.email) usedEmails.add(u.email);
  }

  for (const cls of st.classroomDatabase.classesList) {
    if (!cls || !cls.id) continue;
    const clsGrade = cls.grade || inferGradeFromClassName(cls.name);
    cls.grade = clsGrade;
    if (!Array.isArray(st.classroomDatabase[cls.id])) st.classroomDatabase[cls.id] = [];

    st.classroomDatabase[cls.id].forEach((stu, idx) => {
      if (!stu || typeof stu !== 'object') return;
      const cleanName = String(stu.name || `学生${idx + 1}`).trim();
      stu.name = cleanName;
      stu.grade = stu.grade || clsGrade;
      if (!stu.id) stu.id = Date.now() + idx;
      if (!stu.uid) {
        stu.uid = `stu_${String(cls.id).replace(/[^a-zA-Z0-9]/g, '')}_${stu.id}`;
      }
      activeUids.add(stu.uid);

      const prev = st.users[stu.uid];
      let email = encodeStudentEmailServer(stu.grade, cleanName);
      if (usedEmails.has(email)) {
        email = encodeStudentEmailServer(stu.grade, `${cleanName}_${idx + 1}`);
      }
      usedEmails.add(email);

      st.users[stu.uid] = {
        uid: stu.uid,
        role: 'student',
        name: cleanName,
        grade: stu.grade,
        classId: cls.id,
        email,
        password: prev?.password || '123456',
        lastLoginAt: prev?.lastLoginAt || 0
      };
    });
  }

  for (const [uid, u] of Object.entries(st.users)) {
    if (u && u.role === 'student' && !activeUids.has(uid)) {
      delete st.users[uid];
    }
  }
}

function loadDbFromDisk() {
  if (!fs.existsSync(DB_FILE)) return;
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (parsed && parsed.state && typeof parsed.state === 'object') {
      reconcileUsersWithClassroomDatabase(parsed.state);
      dbEnvelope = {
        version: Number(parsed.version) || 1,
        updatedAt: Number(parsed.updatedAt) || Date.now(),
        state: parsed.state
      };
      saveDbToDisk();
    }
  } catch (err) {
    console.error('[DB] Failed to load data/db.json:', err.message);
  }
}

function saveDbToDisk() {
  const tmpFile = DB_FILE + '.tmp';
  fs.writeFileSync(tmpFile, JSON.stringify(dbEnvelope, null, 2), 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
}

loadDbFromDisk();

// ==================== SSE 实时广播 ====================
const sseClients = new Set();

function broadcastUpdate(meta = {}) {
  const payload = JSON.stringify({
    version: dbEnvelope.version,
    updatedAt: dbEnvelope.updatedAt,
    clientId: meta.clientId || '',
    changedSections: meta.changedSections || ['all']
  });
  const msg = `event: state_update\ndata: ${payload}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(msg);
    } catch {
      sseClients.delete(res);
    }
  }
}

setInterval(() => {
  for (const res of sseClients) {
    try {
      res.write(': ping\n\n');
    } catch {
      sseClients.delete(res);
    }
  }
}, 25000);

// ==================== 工具函数 ====================
function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*'
  });
  res.end(body);
}

function readJsonBody(req, maxBytes = 25 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const str = Buffer.concat(chunks).toString('utf8');
        resolve(str ? JSON.parse(str) : {});
      } catch (e) {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function getTodayStr(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function ensureStudentStats(st, uid, now) {
  st.gameStats = st.gameStats || {};
  if (!st.gameStats[uid]) {
    st.gameStats[uid] = {
      lastLoginAt: now,
      dailyActiveDates: {},
      readMaterialIds: {},
      completedTasks: {},
      games: {}
    };
  }
  const g = st.gameStats[uid];
  g.dailyActiveDates = g.dailyActiveDates || {};
  g.readMaterialIds = g.readMaterialIds || {};
  g.completedTasks = g.completedTasks || {};
  g.games = g.games || {};
  return g;
}

function appendActivityLog(st, entry) {
  st.activityLogs = Array.isArray(st.activityLogs) ? st.activityLogs : [];
  st.activityLogs.unshift({
    id: `act_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    at: Date.now(),
    ...entry
  });
  if (st.activityLogs.length > 500) {
    st.activityLogs.length = 500;
  }
}

function bumpAndBroadcast(clientId, changedSections) {
  dbEnvelope.version = (dbEnvelope.version || 0) + 1;
  dbEnvelope.updatedAt = Date.now();
  saveDbToDisk();
  broadcastUpdate({ clientId, changedSections });
}

// ==================== API 路由处理 ====================
async function handleApi(req, res, urlPath) {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    });
    return res.end();
  }

  // ==================== 外部游戏云端学情聚合 API ====================
  if (req.method === 'GET' && urlPath === '/api/integrations/delta/overview') {
    const data = await getDeltaOverview();
    return sendJson(res, 200, data);
  }
  if (req.method === 'GET' && urlPath.startsWith('/api/integrations/delta/students/')) {
    const studentId = urlPath.slice('/api/integrations/delta/students/'.length);
    const data = await getDeltaStudentDetail(studentId);
    return sendJson(res, 200, data);
  }
  if (req.method === 'POST' && urlPath === '/api/integrations/delta/roster') {
    const body = await readJsonBody(req);
    const data = await addDeltaRoster(Array.isArray(body.names) ? body.names : []);
    return sendJson(res, 200, { ok: true, ...data });
  }
  if (req.method === 'DELETE' && urlPath.startsWith('/api/integrations/delta/roster/')) {
    const studentId = urlPath.slice('/api/integrations/delta/roster/'.length);
    const data = await deleteDeltaRoster(studentId);
    return sendJson(res, 200, { ok: true, ...data });
  }
  if (req.method === 'GET' && urlPath === '/api/integrations/shopkeeper/overview') {
    const data = await getShopkeeperOverview();
    return sendJson(res, 200, data);
  }

  // 健康检查
  if (req.method === 'GET' && urlPath === '/api/health') {
    return sendJson(res, 200, {
      ok: true,
      mode: 'server',
      version: dbEnvelope.version,
      updatedAt: dbEnvelope.updatedAt,
      initialized: Boolean(dbEnvelope.state)
    });
  }

  // SSE 实时推送
  if (req.method === 'GET' && urlPath === '/api/events') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'Access-Control-Allow-Origin': '*'
    });
    res.write(`event: connected\ndata: ${JSON.stringify({ version: dbEnvelope.version, updatedAt: dbEnvelope.updatedAt })}\n\n`);
    sseClients.add(res);
    req.on('close', () => sseClients.delete(res));
    return;
  }

  // 获取完整共享状态
  if (req.method === 'GET' && urlPath === '/api/state') {
    return sendJson(res, 200, {
      ok: true,
      version: dbEnvelope.version,
      updatedAt: dbEnvelope.updatedAt,
      state: dbEnvelope.state
    });
  }

  // 仅当数据库为空时初始化种子数据（避免覆盖已有真实数据）
  if (req.method === 'POST' && urlPath === '/api/state/init') {
    const body = await readJsonBody(req);
    if (!dbEnvelope.state && body.state && typeof body.state === 'object') {
      dbEnvelope.state = body.state;
      dbEnvelope.state.activityLogs = Array.isArray(dbEnvelope.state.activityLogs) ? dbEnvelope.state.activityLogs : [];
      reconcileUsersWithClassroomDatabase(dbEnvelope.state);
      bumpAndBroadcast(body.clientId, ['all']);
    }
    return sendJson(res, 200, {
      ok: true,
      version: dbEnvelope.version,
      updatedAt: dbEnvelope.updatedAt,
      state: dbEnvelope.state
    });
  }

  // 按模块原子合并更新（老师改分、管账号、管游戏、管笔记、重置等）
  if (req.method === 'POST' && urlPath === '/api/state/patch') {
    const body = await readJsonBody(req);
    const { patch, replaceAll, clientId } = body || {};
    if (replaceAll && patch && typeof patch === 'object') {
      dbEnvelope.state = patch;
      dbEnvelope.state.activityLogs = Array.isArray(dbEnvelope.state.activityLogs) ? dbEnvelope.state.activityLogs : [];
      reconcileUsersWithClassroomDatabase(dbEnvelope.state);
      bumpAndBroadcast(clientId, ['all']);
      return sendJson(res, 200, { ok: true, version: dbEnvelope.version, updatedAt: dbEnvelope.updatedAt });
    }
    if (!dbEnvelope.state) {
      return sendJson(res, 409, { ok: false, error: 'Database not initialized' });
    }
    if (!patch || typeof patch !== 'object') {
      return sendJson(res, 400, { ok: false, error: 'Missing patch object' });
    }

    const allowedKeys = [
      'users',
      'classroomDatabase',
      'gamesAndTools',
      'materials',
      'gameStats',
      'activityLogs',
      'platformRules',
      'lastDailySettleDate'
    ];
    const changedSections = [];
    for (const key of allowedKeys) {
      if (Object.prototype.hasOwnProperty.call(patch, key)) {
        dbEnvelope.state[key] = patch[key];
        changedSections.push(key);
      }
    }
    if (changedSections.includes('classroomDatabase')) {
      reconcileUsersWithClassroomDatabase(dbEnvelope.state);
      if (!changedSections.includes('users')) changedSections.push('users');
    }
    if (changedSections.length > 0) {
      bumpAndBroadcast(clientId, changedSections);
    }
    return sendJson(res, 200, { ok: true, version: dbEnvelope.version, updatedAt: dbEnvelope.updatedAt });
  }

  // 原子记录学生行为：登录、进入游戏、累计游戏时长、阅读笔记、完成任务
  if (req.method === 'POST' && urlPath === '/api/activity') {
    const body = await readJsonBody(req);
    if (!dbEnvelope.state) return sendJson(res, 409, { ok: false, error: 'Database not initialized' });
    const { uid, type, gameId, gameTitle, deltaSeconds, materialId, materialTitle, taskId, taskTitle, detail, clientId } = body || {};
    if (!uid || !type) return sendJson(res, 400, { ok: false, error: 'Missing uid or type' });

    const st = dbEnvelope.state;
    const now = Date.now();
    const today = getTodayStr(new Date(now));
    const user = st.users?.[uid];
    const stuName = user?.name || uid;
    const stats = ensureStudentStats(st, uid, now);
    stats.dailyActiveDates[today] = true;

    if (type === 'login') {
      if (user) user.lastLoginAt = now;
      stats.lastLoginAt = now;
      appendActivityLog(st, { uid, studentName: stuName, type: 'login', title: '登录学生端', detail: '进入育博教育系统' });
    } else if (type === 'game_enter' && gameId) {
      if (!stats.games[gameId]) stats.games[gameId] = { plays: 0, totalSeconds: 0, lastPlayedAt: 0 };
      stats.games[gameId].plays += 1;
      stats.games[gameId].lastPlayedAt = now;
      appendActivityLog(st, {
        uid,
        studentName: stuName,
        type: 'game_enter',
        gameId,
        title: `开始游玩《${gameTitle || gameId}》`,
        detail: `第 ${stats.games[gameId].plays} 次游玩`
      });
    } else if (type === 'game_seconds' && gameId && Number(deltaSeconds) > 0) {
      const addSec = Math.round(Number(deltaSeconds));
      if (!stats.games[gameId]) stats.games[gameId] = { plays: 1, totalSeconds: 0, lastPlayedAt: now };
      stats.games[gameId].totalSeconds += addSec;
      stats.games[gameId].lastPlayedAt = now;
      if (body.isFinalFlush && Number(body.sessionSeconds) > 0) {
        appendActivityLog(st, {
          uid,
          studentName: stuName,
          type: 'game_finish',
          gameId,
          title: `完成游玩《${gameTitle || gameId}》`,
          detail: detail || `本次有效时长 ${Math.round(Number(body.sessionSeconds))} 秒`
        });
      }
    } else if (type === 'material_read' && materialId) {
      stats.readMaterialIds[materialId] = now;
      appendActivityLog(st, {
        uid,
        studentName: stuName,
        type: 'material_read',
        materialId,
        title: `阅读复习笔记《${materialTitle || materialId}》`,
        detail: '已记录复习进度'
      });
    } else if (type === 'task_complete' && taskId) {
      const key = `${today}:${taskId}`;
      stats.completedTasks[key] = {
        taskId,
        title: taskTitle || taskId,
        date: today,
        completedAt: now
      };
      appendActivityLog(st, {
        uid,
        studentName: stuName,
        type: 'task_complete',
        taskId,
        title: `完成学习任务《${taskTitle || taskId}》`,
        detail: detail || `${today} 打卡完成`
      });
    }

    bumpAndBroadcast(clientId, ['gameStats', 'activityLogs', 'users']);
    return sendJson(res, 200, { ok: true, version: dbEnvelope.version, updatedAt: dbEnvelope.updatedAt });
  }

  // 原子更新单个学生的宠物操作（喂食/买食物/更换展示宠物），避免覆盖老师对其他学生的改分
  if (req.method === 'POST' && urlPath === '/api/student/pet-action') {
    const body = await readJsonBody(req);
    if (!dbEnvelope.state) return sendJson(res, 409, { ok: false, error: 'Database not initialized' });
    const { uid, classId, studentPatch, logTitle, logDetail, clientId } = body || {};
    if (!uid || !classId || !studentPatch) {
      return sendJson(res, 400, { ok: false, error: 'Missing uid, classId, or studentPatch' });
    }
    const st = dbEnvelope.state;
    const arr = st.classroomDatabase?.[classId];
    if (!Array.isArray(arr)) return sendJson(res, 404, { ok: false, error: 'Class not found' });
    const target = arr.find(s => s.uid === uid);
    if (!target) return sendJson(res, 404, { ok: false, error: 'Student not found' });

    Object.assign(target, studentPatch);
    const now = Date.now();
    const stats = ensureStudentStats(st, uid, now);
    stats.dailyActiveDates[getTodayStr(new Date(now))] = true;
    if (logTitle) {
      appendActivityLog(st, {
        uid,
        studentName: target.name || uid,
        type: 'pet_action',
        title: logTitle,
        detail: logDetail || ''
      });
    }

    bumpAndBroadcast(clientId, ['classroomDatabase', 'gameStats', 'activityLogs']);
    return sendJson(res, 200, { ok: true, version: dbEnvelope.version, updatedAt: dbEnvelope.updatedAt });
  }

  // 共享图片媒体上传（老师上传封面/笔记后，学生端跨设备直接可见）
  if (req.method === 'POST' && urlPath === '/api/media') {
    const body = await readJsonBody(req);
    const { id, dataUrl } = body || {};
    if (!id || !dataUrl || typeof dataUrl !== 'string') {
      return sendJson(res, 400, { ok: false, error: 'Missing id or dataUrl' });
    }
    const safeId = String(id).replace(/[^a-zA-Z0-9_-]/g, '');
    const m = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
    if (!m) return sendJson(res, 400, { ok: false, error: 'Invalid base64 dataUrl' });
    const mime = m[1];
    const ext = mime.includes('webp') ? '.webp' : mime.includes('png') ? '.png' : mime.includes('jpeg') ? '.jpg' : '.bin';
    const fileName = `${safeId}${ext}`;
    fs.writeFileSync(path.join(MEDIA_DIR, fileName), Buffer.from(m[2], 'base64'));
    return sendJson(res, 200, { ok: true, url: `/api/media/${fileName}` });
  }

  if (req.method === 'GET' && urlPath.startsWith('/api/media/')) {
    const fileName = path.basename(urlPath.slice('/api/media/'.length));
    const fullPath = path.join(MEDIA_DIR, fileName);
    if (!fs.existsSync(fullPath)) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Media not found');
    }
    const ext = path.extname(fileName).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': 'public, max-age=31536000'
    });
    return fs.createReadStream(fullPath).pipe(res);
  }

  return sendJson(res, 404, { ok: false, error: 'API route not found: ' + urlPath });
}

// ==================== 主 HTTP 服务 ====================
const server = http.createServer(async (req, res) => {
  const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);

  if (urlPath.startsWith('/api/')) {
    try {
      await handleApi(req, res, urlPath);
    } catch (err) {
      console.error('[API Error]', urlPath, err);
      sendJson(res, 500, { ok: false, error: err.message || 'Internal Server Error' });
    }
    return;
  }

  // 友好双端路由映射
  let mappedPath = urlPath;
  if (mappedPath === '/' || mappedPath === '/student' || mappedPath === '/student/') {
    mappedPath = '/student.html';
  } else if (mappedPath === '/teacher' || mappedPath === '/teacher/') {
    mappedPath = '/teacher.html';
  }

  const safePath = path.normalize(mappedPath).replace(/^(\.\.[/\\])+/, '');
  let filePath = path.join(ROOT, safePath);
  if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
    filePath = path.join(filePath, 'index.html');
  }
  if (!fs.existsSync(filePath)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('404 Not Found: ' + urlPath);
  }
  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Cache-Control': 'no-cache'
  });
  fs.createReadStream(filePath).pipe(res);
});

function getLanIps() {
  const ips = [];
  const ifaces = os.networkInterfaces();
  for (const list of Object.values(ifaces)) {
    for (const info of (list || [])) {
      if (info.family === 'IPv4' && !info.internal) ips.push(info.address);
    }
  }
  return ips;
}

server.listen(PORT, HOST, () => {
  console.log(`\n✅ 育博教育系统 · 共享后端服务器已启动 (Port ${PORT})`);
  console.log(`   🎓 学生端链接 (本机): http://localhost:${PORT}/student.html`);
  console.log(`   👩‍🏫 老师端链接 (本机): http://localhost:${PORT}/teacher.html`);
  const lans = getLanIps();
  if (lans.length > 0) {
    console.log(`   📱 学生端链接 (局域网): http://${lans[0]}:${PORT}/student.html`);
    console.log(`   💻 老师端链接 (局域网): http://${lans[0]}:${PORT}/teacher.html`);
  }
  console.log(`   💾 共享数据库文件: ${DB_FILE}\n`);
});
