// 共享后端实时同步存储适配层：
// - 优先连接共享后端数据库 (/api/state + /api/events SSE)，师生双端跨设备/跨标签实时同步
// - 若后端不可达自动降级为本地 localStorage + IndexedDB
// - 严禁连接旧版线上生产库 pokemon-classroom-2
import {
  PLATFORM_CONFIG,
  encodeStudentEmail,
  encodeStaffEmail,
  getTodayStr,
  getNextGrade,
  buildPetDatabase
} from './config.js';
import { createInitialSeedData, buildImportedClassroomState } from './seed-data.js';

const STORAGE_KEY = 'PKM_LEARNING_PLATFORM_STATE_V2';
const LEGACY_DB_KEY = 'classroom_multi_accounts_v1';
const SESSION_KEY_STUDENT = 'PKM_PORTAL_SESSION_STUDENT_V2';
const SESSION_KEY_TEACHER = 'PKM_PORTAL_SESSION_TEACHER_V2';
const IDB_NAME = 'PKM_PLATFORM_MEDIA_DB';
const IDB_STORE = 'images';

const CLIENT_ID = `cli_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

let state = null;
let backendConnected = false;
let supabaseConnected = false;
let lastSyncedVersion = 0;
let sbSectionVersions = {};
let lastStudentHashes = {};
let lastMetaHash = '';
let eventSource = null;
let sbRealtimeClient = null;
let pullInFlight = false;
const listeners = new Set();

const META_SECTION_KEYS = [
  'classroomMeta',
  'gamesAndTools',
  'materials',
  'platformRules',
  'lastDailySettleDate'
];

function getSbConfig() {
  const cfg = PLATFORM_CONFIG.supabaseConfig || {};
  if (PLATFORM_CONFIG.DATA_MODE === 'supabase' && cfg.url && cfg.publishableKey) {
    return cfg;
  }
  return null;
}

function sbHeaders(extra = {}) {
  const cfg = getSbConfig();
  return {
    apikey: cfg.publishableKey,
    Authorization: `Bearer ${cfg.publishableKey}`,
    'Content-Type': 'application/json',
    ...extra
  };
}

function buildStudentRowFromState(s, uid, classIdHint = '') {
  const u = s.users?.[uid];
  let classId = classIdHint || u?.classId || '';
  let stu = null;
  if (classId && Array.isArray(s.classroomDatabase?.[classId])) {
    stu = s.classroomDatabase[classId].find(x => x.uid === uid);
  }
  if (!stu) {
    for (const cls of (s.classroomDatabase?.classesList || [])) {
      const found = (s.classroomDatabase[cls.id] || []).find(x => x.uid === uid);
      if (found) {
        stu = found;
        classId = cls.id;
        break;
      }
    }
  }
  if (!stu) return null;
  const st = s.gameStats?.[uid] || {};
  return {
    uid: stu.uid,
    student_num: Number(stu.id) || Date.now(),
    class_id: classId,
    name: stu.name || u?.name || '未命名',
    grade: stu.grade || u?.grade || 'Y4',
    email: u?.email || encodeStudentEmail(stu.grade || 'Y4', stu.name || '未命名'),
    password: u?.password || '123456',
    score: Number(stu.score) || 0,
    exp: Number(stu.exp) || 0,
    hp: typeof stu.hp === 'number' ? stu.hp : 100,
    fullness: typeof stu.fullness === 'number' ? stu.fullness : 100,
    pet_type_id: stu.petTypeId || null,
    showcase_pet_id: stu.showcasePetId || stu.petTypeId || null,
    showcase_stage: typeof stu.showcaseStage === 'number' ? stu.showcaseStage : 0,
    display_stage: typeof stu.displayStage === 'number' ? stu.displayStage : 0,
    inventory: stu.inventory || {},
    codex: stu.codex || {},
    daily_active_dates: st.dailyActiveDates || {},
    read_material_ids: st.readMaterialIds || {},
    completed_tasks: st.completedTasks || {},
    last_login_at: Number(st.lastLoginAt || u?.lastLoginAt || 0)
  };
}

function hashRow(row) {
  return JSON.stringify(row);
}

function getClassroomMetaPayload(s) {
  const db = s.classroomDatabase || {};
  // 注意：绝不同步 currentClass 到云端，避免多位老师互相顶掉对方当前正在查看的班级页面！
  return {
    classesList: db.classesList || [],
    customShopItems: db.customShopItems || []
  };
}

function snapshotRowHashes(s) {
  const next = {};
  for (const cls of (s.classroomDatabase?.classesList || [])) {
    for (const stu of (s.classroomDatabase[cls.id] || [])) {
      if (!stu?.uid) continue;
      const row = buildStudentRowFromState(s, stu.uid, cls.id);
      if (row) next[stu.uid] = hashRow(row);
    }
  }
  lastStudentHashes = next;
  lastMetaHash = JSON.stringify(getClassroomMetaPayload(s));
}

function applyStudentRowToState(s, row) {
  if (!s || !row || !row.uid) return;
  const uid = row.uid;
  const targetClassId = row.class_id;

  // 1. 更新 users
  s.users = s.users || {};
  s.users[uid] = {
    uid,
    role: 'student',
    name: row.name,
    grade: row.grade || 'Y4',
    classId: targetClassId,
    email: row.email || encodeStudentEmail(row.grade || 'Y4', row.name),
    password: row.password || '123456',
    lastLoginAt: Number(row.last_login_at) || 0
  };

  // 2. 更新 classroomDatabase（先从其他班级移除，再更新或插入目标班级）
  const db = s.classroomDatabase;
  if (db) {
    for (const cls of (db.classesList || [])) {
      if (cls.id === targetClassId) continue;
      const arr = db[cls.id];
      if (Array.isArray(arr)) {
        const idx = arr.findIndex(x => x.uid === uid);
        if (idx >= 0) arr.splice(idx, 1);
      }
    }
    if (!Array.isArray(db[targetClassId])) db[targetClassId] = [];
    const stuObj = {
      id: Number(row.student_num) || Date.now(),
      uid,
      name: row.name,
      grade: row.grade || 'Y4',
      score: Number(row.score) || 0,
      exp: Number(row.exp) || 0,
      hp: typeof row.hp === 'number' ? row.hp : 100,
      fullness: typeof row.fullness === 'number' ? row.fullness : 100,
      petTypeId: row.pet_type_id || null,
      showcasePetId: row.showcase_pet_id || row.pet_type_id || null,
      showcaseStage: typeof row.showcase_stage === 'number' ? row.showcase_stage : 0,
      displayStage: typeof row.display_stage === 'number' ? row.display_stage : 0,
      inventory: {
        bread: 0, pizza: 0, potion: 0, biscuit: 0, snackVoucher: 0, gameCard: 0, doubleBuff: 0,
        ...(row.inventory || {})
      },
      codex: row.codex || {}
    };
    const arr = db[targetClassId];
    const existIdx = arr.findIndex(x => x.uid === uid);
    if (existIdx >= 0) arr[existIdx] = stuObj;
    else arr.push(stuObj);
    // 固定按 student_num (id) 升序排列，防止更新积分后 Postgres 返回顺序变化导致学生卡片跳来跳去
    arr.sort((a, b) => (Number(a.id) || 0) - (Number(b.id) || 0) || String(a.uid || '').localeCompare(String(b.uid || '')));
  }

  // 3. 更新 gameStats 元数据（保留 games 映射）
  const st = ensureLocalStudentStats(s, uid, Number(row.last_login_at) || 0);
  st.lastLoginAt = Number(row.last_login_at) || st.lastLoginAt || 0;
  st.dailyActiveDates = row.daily_active_dates || st.dailyActiveDates || {};
  st.readMaterialIds = row.read_material_ids || st.readMaterialIds || {};
  st.completedTasks = row.completed_tasks || st.completedTasks || {};

  const normalizedRow = buildStudentRowFromState(s, uid, targetClassId);
  if (normalizedRow) lastStudentHashes[uid] = hashRow(normalizedRow);
}

function removeStudentFromState(s, uid) {
  if (!s || !uid) return;
  if (s.users?.[uid]?.role === 'student') delete s.users[uid];
  for (const cls of (s.classroomDatabase?.classesList || [])) {
    const arr = s.classroomDatabase[cls.id];
    if (Array.isArray(arr)) {
      const idx = arr.findIndex(x => x.uid === uid);
      if (idx >= 0) arr.splice(idx, 1);
    }
  }
  delete lastStudentHashes[uid];
}

async function sbUpsertMetaSections(keys, { keepalive = false } = {}) {
  const cfg = getSbConfig();
  if (!cfg || !supabaseConnected || !state) return false;
  const rows = [];
  const nowIso = new Date().toISOString();
  for (const k of keys) {
    if (!META_SECTION_KEYS.includes(k)) continue;
    const payload = k === 'classroomMeta' ? getClassroomMetaPayload(state) : state[k];
    if (payload === undefined) continue;
    const nextVer = (sbSectionVersions[k] || 0) + 1;
    sbSectionVersions[k] = nextVer;
    rows.push({
      section_key: k,
      payload,
      version: nextVer,
      updated_by: CLIENT_ID,
      updated_at: nowIso
    });
  }
  if (!rows.length) return true;
  try {
    const res = await fetch(`${cfg.url}/rest/v1/yubo_platform_sections?on_conflict=section_key`, {
      method: 'POST',
      headers: sbHeaders({ Prefer: 'resolution=merge-duplicates,return=minimal' }),
      body: JSON.stringify(rows),
      keepalive
    });
    return res.ok;
  } catch (err) {
    console.warn('[Supabase] meta upsert failed:', err?.message);
    return false;
  }
}

async function sbUpsertSingleStudent(uid, { keepalive = false } = {}) {
  const cfg = getSbConfig();
  if (!cfg || !supabaseConnected || !state) return false;
  const row = buildStudentRowFromState(state, uid);
  if (!row) return false;
  lastStudentHashes[uid] = hashRow(row);
  try {
    const res = await fetch(`${cfg.url}/rest/v1/yubo_students?on_conflict=uid`, {
      method: 'POST',
      headers: sbHeaders({ Prefer: 'resolution=merge-duplicates,return=minimal' }),
      body: JSON.stringify({ ...row, updated_by: CLIENT_ID, updated_at: new Date().toISOString() }),
      keepalive
    });
    return res.ok;
  } catch (err) {
    console.warn('[Supabase] single student upsert failed:', err?.message);
    return false;
  }
}

async function sbSyncDirtyStudentsAndMeta() {
  const cfg = getSbConfig();
  if (!cfg || !supabaseConnected || !state) return false;
  const nowIso = new Date().toISOString();
  const dirtyRows = [];
  const currentUids = new Set();

  for (const cls of (state.classroomDatabase?.classesList || [])) {
    for (const stu of (state.classroomDatabase[cls.id] || [])) {
      if (!stu?.uid) continue;
      currentUids.add(stu.uid);
      const row = buildStudentRowFromState(state, stu.uid, cls.id);
      if (!row) continue;
      const h = hashRow(row);
      if (lastStudentHashes[stu.uid] !== h) {
        dirtyRows.push({ ...row, updated_by: CLIENT_ID, updated_at: nowIso });
        lastStudentHashes[stu.uid] = h;
      }
    }
  }

  const deletedUids = Object.keys(lastStudentHashes).filter(uid => !currentUids.has(uid));
  for (const uid of deletedUids) delete lastStudentHashes[uid];

  const metaPayload = getClassroomMetaPayload(state);
  const metaHash = JSON.stringify(metaPayload);
  const metaDirty = metaHash !== lastMetaHash;
  if (metaDirty) lastMetaHash = metaHash;

  const jobs = [];
  if (dirtyRows.length > 0) {
    jobs.push(
      fetch(`${cfg.url}/rest/v1/yubo_students?on_conflict=uid`, {
        method: 'POST',
        headers: sbHeaders({ Prefer: 'resolution=merge-duplicates,return=minimal' }),
        body: JSON.stringify(dirtyRows)
      })
    );
  }
  if (deletedUids.length > 0) {
    jobs.push(
      fetch(`${cfg.url}/rest/v1/yubo_students?uid=in.(${deletedUids.map(encodeURIComponent).join(',')})`, {
        method: 'DELETE',
        headers: sbHeaders({ Prefer: 'return=minimal' })
      })
    );
  }
  if (metaDirty) {
    jobs.push(sbUpsertMetaSections(['classroomMeta']));
  }
  try {
    await Promise.all(jobs);
    return true;
  } catch (err) {
    console.warn('[Supabase] diff sync failed:', err?.message);
    return false;
  }
}

async function sbRecordGameStatAtomic(uid, gameId, addPlays, addSeconds, playedAt, { keepalive = false } = {}) {
  const cfg = getSbConfig();
  if (!cfg || !supabaseConnected) return false;
  try {
    const res = await fetch(`${cfg.url}/rest/v1/rpc/yubo_record_game_stat`, {
      method: 'POST',
      headers: sbHeaders(),
      body: JSON.stringify({
        p_uid: uid,
        p_game_id: gameId,
        p_add_plays: addPlays || 0,
        p_add_seconds: addSeconds || 0,
        p_played_at: playedAt || Date.now()
      }),
      keepalive
    });
    return res.ok;
  } catch (err) {
    console.warn('[Supabase] rpc yubo_record_game_stat failed:', err?.message);
    return false;
  }
}

async function sbInsertActivityLog(entry, { keepalive = false } = {}) {
  const cfg = getSbConfig();
  if (!cfg || !supabaseConnected || !entry) return false;
  try {
    const res = await fetch(`${cfg.url}/rest/v1/yubo_activity_logs?on_conflict=id`, {
      method: 'POST',
      headers: sbHeaders({ Prefer: 'resolution=merge-duplicates,return=minimal' }),
      body: JSON.stringify({
        id: entry.id,
        uid: entry.uid || '',
        student_name: entry.studentName || '',
        log_type: entry.type || 'activity',
        game_id: entry.gameId || null,
        material_id: entry.materialId || null,
        task_id: entry.taskId || null,
        title: entry.title || '',
        detail: entry.detail || '',
        created_at_ms: Number(entry.at) || Date.now()
      }),
      keepalive
    });
    return res.ok;
  } catch (err) {
    console.warn('[Supabase] activity log insert failed:', err?.message);
    return false;
  }
}

async function sbLoadFullStateFromTables() {
  const cfg = getSbConfig();
  if (!cfg) return null;
  const h = sbHeaders();
  const [metaRes, stuRes, gsRes, logRes] = await Promise.all([
    fetch(`${cfg.url}/rest/v1/yubo_platform_sections?select=section_key,payload,version,updated_by`, { headers: h, cache: 'no-store' }),
    fetch(`${cfg.url}/rest/v1/yubo_students?select=*&order=student_num.asc,uid.asc&limit=1000`, { headers: h, cache: 'no-store' }),
    fetch(`${cfg.url}/rest/v1/yubo_game_stats?select=*&limit=5000`, { headers: h, cache: 'no-store' }),
    fetch(`${cfg.url}/rest/v1/yubo_activity_logs?select=*&order=created_at_ms.desc&limit=250`, { headers: h, cache: 'no-store' })
  ]);
  if (!metaRes.ok || !stuRes.ok) return null;

  const [metaRows, stuRows, gsRows, logRows] = await Promise.all([
    metaRes.json(),
    stuRes.json(),
    gsRes.ok ? gsRes.json() : [],
    logRes.ok ? logRes.json() : []
  ]);

  if (!Array.isArray(stuRows) || stuRows.length === 0) return null;

  const assembled = createInitialSeedData();
  // 先清空默认学生，用 yubo_students 真实行重建
  for (const [uid, u] of Object.entries(assembled.users)) {
    if (u && u.role === 'student') delete assembled.users[uid];
  }
  assembled.gameStats = {};
  assembled.activityLogs = [];

  for (const row of (Array.isArray(metaRows) ? metaRows : [])) {
    if (!row?.section_key) continue;
    sbSectionVersions[row.section_key] = Number(row.version) || 1;
    if (row.section_key === 'classroomMeta' && row.payload) {
      const localPreferred = localStorage.getItem('local_selected_class');
      const classesList = Array.isArray(row.payload.classesList) ? row.payload.classesList : [];
      const resolvedCurrent = (localPreferred && classesList.some(c => c.id === localPreferred))
        ? localPreferred
        : (classesList[0]?.id || '');
      assembled.classroomDatabase = {
        currentClass: resolvedCurrent,
        classesList,
        customShopItems: Array.isArray(row.payload.customShopItems) ? row.payload.customShopItems : []
      };
      for (const cls of assembled.classroomDatabase.classesList) {
        assembled.classroomDatabase[cls.id] = [];
      }
    } else if (META_SECTION_KEYS.includes(row.section_key)) {
      assembled[row.section_key] = row.payload;
    }
  }

  for (const sRow of stuRows) {
    applyStudentRowToState(assembled, sRow);
  }

  for (const gRow of (Array.isArray(gsRows) ? gsRows : [])) {
    if (!gRow?.uid || !gRow?.game_id) continue;
    const st = ensureLocalStudentStats(assembled, gRow.uid, Number(gRow.last_played_at) || 0);
    st.games[gRow.game_id] = {
      plays: Number(gRow.plays) || 0,
      totalSeconds: Number(gRow.total_seconds) || 0,
      lastPlayedAt: Number(gRow.last_played_at) || 0
    };
  }

  assembled.activityLogs = (Array.isArray(logRows) ? logRows : []).map(l => ({
    id: l.id,
    uid: l.uid,
    studentName: l.student_name,
    type: l.log_type,
    gameId: l.game_id || undefined,
    materialId: l.material_id || undefined,
    taskId: l.task_id || undefined,
    title: l.title,
    detail: l.detail,
    at: Number(l.created_at_ms) || Date.now()
  }));

  snapshotRowHashes(assembled);
  return assembled;
}

let sbRealtimeChannel = null;
let sbVisibilityBound = false;
let lastFullPullAt = 0;
let lastRankPullAt = 0;

async function sbPullSections() {
  if (!supabaseConnected || pullInFlight) return false;
  pullInFlight = true;
  try {
    const fresh = await sbLoadFullStateFromTables();
    if (fresh) {
      lastFullPullAt = Date.now();
      lastRankPullAt = lastFullPullAt;
      state = fresh;
      saveLocalCacheOnly();
      notifyAll({ fromRemote: true, changedSections: ['all'] });
      return true;
    }
    return false;
  } catch (err) {
    console.warn('[Supabase] pull failed:', err?.message);
    return false;
  } finally {
    pullInFlight = false;
  }
}

export async function refreshLeaderboardData(force = false) {
  const cfg = getSbConfig();
  if (!cfg || !supabaseConnected || !state) return false;
  const now = Date.now();
  if (!force && now - lastRankPullAt < 15000) return false;
  lastRankPullAt = now;
  try {
    const h = sbHeaders();
    const [stuRes, gsRes] = await Promise.all([
      fetch(`${cfg.url}/rest/v1/yubo_students?select=*&order=student_num.asc,uid.asc&limit=1000`, { headers: h, cache: 'no-store' }),
      fetch(`${cfg.url}/rest/v1/yubo_game_stats?select=*&limit=5000`, { headers: h, cache: 'no-store' })
    ]);
    if (!stuRes.ok) return false;
    const [stuRows, gsRows] = await Promise.all([
      stuRes.json(),
      gsRes.ok ? gsRes.json() : []
    ]);
    if (Array.isArray(stuRows)) {
      for (const sRow of stuRows) applyStudentRowToState(state, sRow);
    }
    if (Array.isArray(gsRows)) {
      for (const gRow of gsRows) {
        if (!gRow?.uid || !gRow?.game_id) continue;
        const st = ensureLocalStudentStats(state, gRow.uid, Number(gRow.last_played_at) || 0);
        st.games[gRow.game_id] = {
          plays: Number(gRow.plays) || 0,
          totalSeconds: Number(gRow.total_seconds) || 0,
          lastPlayedAt: Number(gRow.last_played_at) || 0
        };
      }
    }
    saveLocalCacheOnly();
    return true;
  } catch (err) {
    console.warn('[Supabase] refreshLeaderboardData failed:', err?.message);
    return false;
  }
}

function bindSupabaseRealtimeChannel() {
  if (!sbRealtimeClient || !supabaseConnected) return;
  if (sbRealtimeChannel) {
    try { sbRealtimeClient.removeChannel(sbRealtimeChannel); } catch {}
    sbRealtimeChannel = null;
  }

  const portal = getPortalMode();
  const studentUid = portal === 'student'
    ? (sessionStorage.getItem(SESSION_KEY_STUDENT) || localStorage.getItem(SESSION_KEY_STUDENT) || '')
    : '';

  let ch = sbRealtimeClient.channel(`yubo-sync-${portal}-${studentUid || 'all'}`);

  const handleStudentPayload = (payload) => {
    if (payload.eventType === 'DELETE') {
      const oldUid = payload.old?.uid;
      if (oldUid) {
        removeStudentFromState(state, oldUid);
        saveLocalCacheOnly();
        notifyAll({ fromRemote: true, changedSections: ['classroomDatabase', 'users'], changedUid: oldUid });
      }
      return;
    }
    const row = payload.new;
    if (!row || !row.uid || row.updated_by === CLIENT_ID) return;
    applyStudentRowToState(state, row);
    saveLocalCacheOnly();
    notifyAll({ fromRemote: true, changedSections: ['classroomDatabase', 'users'], changedUid: row.uid });
  };

  if (portal === 'student') {
    // 学生端仅订阅自己的学生行 + 平台配置（游戏/笔记/规则），彻底杜绝 50 人广播风暴
    if (studentUid) {
      ch = ch.on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'yubo_students',
        filter: `uid=eq.${studentUid}`
      }, handleStudentPayload);
    }
  } else {
    // 老师端订阅全校实时变更（学生、游戏时长、行为流水）
    ch = ch
      .on('postgres_changes', { event: '*', schema: 'public', table: 'yubo_students' }, handleStudentPayload)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'yubo_game_stats' }, (payload) => {
        const row = payload.new;
        if (!row || !row.uid || !row.game_id) return;
        const st = ensureLocalStudentStats(state, row.uid, Number(row.last_played_at) || 0);
        st.games[row.game_id] = {
          plays: Number(row.plays) || 0,
          totalSeconds: Number(row.total_seconds) || 0,
          lastPlayedAt: Number(row.last_played_at) || 0
        };
        saveLocalCacheOnly();
        notifyAll({ fromRemote: true, changedSections: ['gameStats'], changedUid: row.uid });
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'yubo_activity_logs' }, (payload) => {
        const l = payload.new;
        if (!l || !l.id) return;
        state.activityLogs = Array.isArray(state.activityLogs) ? state.activityLogs : [];
        if (!state.activityLogs.some(x => x.id === l.id)) {
          state.activityLogs.unshift({
            id: l.id,
            uid: l.uid,
            studentName: l.student_name,
            type: l.log_type,
            gameId: l.game_id || undefined,
            materialId: l.material_id || undefined,
            taskId: l.task_id || undefined,
            title: l.title,
            detail: l.detail,
            at: Number(l.created_at_ms) || Date.now()
          });
          if (state.activityLogs.length > 250) state.activityLogs.length = 250;
          saveLocalCacheOnly();
          notifyAll({ fromRemote: true, changedSections: ['activityLogs'], changedUid: l.uid });
        }
      });
  }

  // 师生双端均订阅平台低频配置（游戏改名/换图标/分区、笔记、规则）
  ch = ch.on('postgres_changes', { event: '*', schema: 'public', table: 'yubo_platform_sections' }, (payload) => {
    const row = payload.new;
    if (!row || !row.section_key || row.updated_by === CLIENT_ID) return;
    if (!META_SECTION_KEYS.includes(row.section_key)) return;
    sbSectionVersions[row.section_key] = Number(row.version) || 1;
    if (row.section_key === 'classroomMeta' && row.payload) {
      // 只更新班级列表和商城商品，绝不覆盖本地老师正在查看的 currentClass！
      state.classroomDatabase.classesList = row.payload.classesList || state.classroomDatabase.classesList;
      state.classroomDatabase.customShopItems = row.payload.customShopItems || state.classroomDatabase.customShopItems;
      lastMetaHash = JSON.stringify(getClassroomMetaPayload(state));
    } else {
      state[row.section_key] = row.payload;
    }
    saveLocalCacheOnly();
    notifyAll({ fromRemote: true, changedSections: [row.section_key] });
  });

  sbRealtimeChannel = ch.subscribe();
}

export function refreshSupabaseRealtime() {
  if (!supabaseConnected || !sbRealtimeClient) return;
  bindSupabaseRealtimeChannel();
}

async function connectSupabaseRealtime() {
  const cfg = getSbConfig();
  if (!cfg || !supabaseConnected) return;

  try {
    const mod = await import('https://esm.sh/@supabase/supabase-js@2.49.1');
    if (mod && typeof mod.createClient === 'function') {
      sbRealtimeClient = mod.createClient(cfg.url, cfg.publishableKey, {
        auth: { persistSession: false, autoRefreshToken: false }
      });
      bindSupabaseRealtimeChannel();
    }
  } catch (err) {
    console.warn('[Supabase Realtime] init warning:', err?.message);
  }

  // 切回页面时节流对齐（至少间隔 45 秒才全量重拉，避免频繁息屏浪费流量）
  if (!sbVisibilityBound) {
    sbVisibilityBound = true;
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && Date.now() - lastFullPullAt > 45000) {
        void sbPullSections();
      }
    });
  }
}

export function getPortalMode() {
  if (window.PORTAL_MODE === 'teacher' || window.PORTAL_MODE === 'student') {
    return window.PORTAL_MODE;
  }
  const p = (window.location.pathname || '').toLowerCase();
  if (p.includes('teacher')) return 'teacher';
  return 'student';
}

export function getBackendStatus() {
  return {
    connected: supabaseConnected || backendConnected,
    mode: supabaseConnected ? 'supabase' : (backendConnected ? 'server' : 'local'),
    version: lastSyncedVersion
  };
}

function openMediaDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(IDB_STORE)) {
        req.result.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function saveMediaBlobLocal(id, dataUrl) {
  try {
    const db = await openMediaDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(dataUrl, id);
      tx.oncomplete = () => resolve(`idb://${id}`);
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    return dataUrl;
  }
}

export async function resolveMediaUrl(url) {
  if (!url || !url.startsWith('idb://')) return url;
  const id = url.slice(6);
  try {
    const db = await openMediaDB();
    return new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(id);
      req.onsuccess = () => resolve(req.result || '');
      req.onerror = () => resolve('');
    });
  } catch {
    return '';
  }
}

function inferGradeFromClassNameLocal(name = '') {
  const upper = String(name).toUpperCase();
  const mP = upper.match(/(?:^|[^A-Z])(?:P|Y|YEAR)\s*([1-6])(?:\b|$)/);
  if (mP) return 'Y' + mP[1];
  const mF = upper.match(/(?:^|[^A-Z])(?:F|FORM)\s*([1-3])(?:\b|$)/);
  if (mF) return 'F' + mF[1];
  return 'Y4';
}

function reconcileUsersWithClassroomDatabase(s) {
  if (!s || !s.classroomDatabase || !Array.isArray(s.classroomDatabase.classesList)) return;
  s.users = s.users || {};

  const activeUids = new Set();
  const usedEmails = new Set();
  for (const u of Object.values(s.users)) {
    if (u && u.role !== 'student' && u.email) usedEmails.add(u.email);
  }

  for (const cls of s.classroomDatabase.classesList) {
    if (!cls || !cls.id) continue;
    const clsGrade = cls.grade || inferGradeFromClassNameLocal(cls.name);
    cls.grade = clsGrade;
    if (!Array.isArray(s.classroomDatabase[cls.id])) s.classroomDatabase[cls.id] = [];

    s.classroomDatabase[cls.id].forEach((stu, idx) => {
      if (!stu || typeof stu !== 'object') return;
      const cleanName = String(stu.name || `学生${idx + 1}`).trim();
      stu.name = cleanName;
      stu.grade = stu.grade || clsGrade;
      if (!stu.id) stu.id = Date.now() + idx;
      if (!stu.uid) {
        stu.uid = `stu_${String(cls.id).replace(/[^a-zA-Z0-9]/g, '')}_${stu.id}`;
      }
      activeUids.add(stu.uid);

      const prev = s.users[stu.uid];
      let email = encodeStudentEmail(stu.grade, cleanName);
      if (usedEmails.has(email)) {
        email = encodeStudentEmail(stu.grade, `${cleanName}_${idx + 1}`);
      }
      usedEmails.add(email);

      s.users[stu.uid] = {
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

  for (const [uid, u] of Object.entries(s.users)) {
    if (u && u.role === 'student' && !activeUids.has(uid)) {
      delete s.users[uid];
    }
  }
}

function normalizeStateShape(s) {
  if (!s || typeof s !== 'object') return createInitialSeedData();
  if (!Array.isArray(s.activityLogs)) s.activityLogs = [];
  if (!s.gameStats || typeof s.gameStats !== 'object') s.gameStats = {};
  reconcileUsersWithClassroomDatabase(s);
  return s;
}

function ensureLocalStudentStats(s, uid, now = Date.now()) {
  s.gameStats = s.gameStats || {};
  if (!s.gameStats[uid]) {
    s.gameStats[uid] = {
      lastLoginAt: now,
      dailyActiveDates: {},
      readMaterialIds: {},
      completedTasks: {},
      games: {}
    };
  }
  const st = s.gameStats[uid];
  st.dailyActiveDates = st.dailyActiveDates || {};
  st.readMaterialIds = st.readMaterialIds || {};
  st.completedTasks = st.completedTasks || {};
  st.games = st.games || {};
  return st;
}

function appendLocalActivityLog(s, entry) {
  s.activityLogs = Array.isArray(s.activityLogs) ? s.activityLogs : [];
  s.activityLogs.unshift({
    id: `act_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    at: Date.now(),
    ...entry
  });
  if (s.activityLogs.length > 500) s.activityLogs.length = 500;
}

function saveLocalCacheOnly() {
  if (!state) return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    localStorage.setItem(LEGACY_DB_KEY, JSON.stringify(state.classroomDatabase));
  } catch (e) {
    console.warn('[Storage] localStorage cache write skipped:', e?.message);
  }
}

async function postJson(url, payload, { keepalive = false } = {}) {
  if (!backendConnected) return null;
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, clientId: CLIENT_ID }),
      keepalive
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (data && typeof data.version === 'number') {
      lastSyncedVersion = Math.max(lastSyncedVersion, data.version);
    }
    return data;
  } catch (err) {
    console.warn('[Backend Sync] POST failed:', url, err?.message);
    return null;
  }
}

export async function pullLatestStateFromServer(changedSections = ['all']) {
  if (supabaseConnected) {
    return sbPullSections(changedSections.includes('all') ? null : changedSections);
  }
  if (!backendConnected || pullInFlight) return false;
  pullInFlight = true;
  try {
    const res = await fetch('/api/state', { cache: 'no-store' });
    if (!res.ok) return false;
    const data = await res.json();
    if (data && data.ok && data.state) {
      state = normalizeStateShape(data.state);
      lastSyncedVersion = Number(data.version) || lastSyncedVersion;
      saveLocalCacheOnly();
      notifyAll({ fromRemote: true, changedSections });
      return true;
    }
  } catch (err) {
    console.warn('[Backend Sync] Pull failed:', err?.message);
  } finally {
    pullInFlight = false;
  }
  return false;
}

function connectRealtimeStream() {
  if (!backendConnected) return;
  if (typeof EventSource !== 'undefined') {
    if (eventSource) {
      try { eventSource.close(); } catch {}
    }
    eventSource = new EventSource('/api/events');
    eventSource.addEventListener('state_update', (ev) => {
      try {
        const info = JSON.parse(ev.data || '{}');
        if (info.clientId === CLIENT_ID) {
          if (typeof info.version === 'number') {
            lastSyncedVersion = Math.max(lastSyncedVersion, info.version);
          }
          return;
        }
        if (!info.version || info.version > lastSyncedVersion) {
          pullLatestStateFromServer(info.changedSections || ['all']);
        }
      } catch {}
    });
    eventSource.onerror = () => {};
  }

  // 双保险：切换回页面或每 3 秒轻量检查版本号，防止浏览器后台休眠漏接 SSE
  const checkVersionAndPull = async () => {
    if (!backendConnected || pullInFlight) return;
    try {
      const res = await fetch('/api/health', { cache: 'no-store' });
      if (!res.ok) return;
      const info = await res.json();
      if (info && typeof info.version === 'number' && info.version > lastSyncedVersion) {
        pullLatestStateFromServer(['all']);
      }
    } catch {}
  };
  window.addEventListener('focus', checkVersionAndPull);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') checkVersionAndPull();
  });
  setInterval(checkVersionAndPull, 3000);
}

export async function initStorage() {
  // 1. 优先直连统一新加坡 Supabase 并发安全分表 (yubo_students / yubo_game_stats / yubo_activity_logs)
  const sbCfg = getSbConfig();
  if (sbCfg) {
    try {
      const loaded = await sbLoadFullStateFromTables();
      if (loaded) {
        state = loaded;
        supabaseConnected = true;
        backendConnected = true;
        saveLocalCacheOnly();
        void connectSupabaseRealtime();
      }
    } catch (err) {
      console.warn('[Supabase] init failed, falling back:', err?.message);
      supabaseConnected = false;
    }
  }

  // 2. 若未连上 Supabase，尝试本地共享服务器 (/api/state)
  if (!state) {
    try {
      const res = await fetch('/api/state', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        if (data && data.ok) {
          backendConnected = true;
          if (data.state) {
            state = normalizeStateShape(data.state);
            lastSyncedVersion = Number(data.version) || 1;
            saveLocalCacheOnly();
          } else {
            const rawLocal = localStorage.getItem(STORAGE_KEY);
            if (rawLocal) {
              try { state = normalizeStateShape(JSON.parse(rawLocal)); } catch { state = createInitialSeedData(); }
            } else {
              state = createInitialSeedData();
            }
            if (!state.lastDailySettleDate) state.lastDailySettleDate = getLatestNoonCheckpointDate();
            const initRes = await postJson('/api/state/init', { state });
            if (initRes && initRes.state) {
              state = normalizeStateShape(initRes.state);
              lastSyncedVersion = Number(initRes.version) || 1;
            }
            saveLocalCacheOnly();
          }
          connectRealtimeStream();
        }
      }
    } catch {
      backendConnected = false;
    }
  }

  // 2. 若未连上后端，降级为本地 localStorage
  if (!state) {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      try {
        state = normalizeStateShape(JSON.parse(raw));
      } catch {
        state = createInitialSeedData();
      }
    } else {
      state = createInitialSeedData();
      state.lastDailySettleDate = getLatestNoonCheckpointDate();
      saveLocalCacheOnly();
    }
    // 离线同浏览器跨标签同步兜底
    window.addEventListener('storage', (e) => {
      if (e.key === STORAGE_KEY && e.newValue) {
        try {
          state = normalizeStateShape(JSON.parse(e.newValue));
          notifyAll({ fromRemote: true, changedSections: ['all'] });
        } catch {}
      }
    });
  }

  await checkAndRunAutoDailySettle();
  syncLegacyBridge();
  return state;
}

/**
 * 获取当前现实世界最近一次已过去的「每天 12:00」结算节点日期 (YYYY-MM-DD)
 */
export function getLatestNoonCheckpointDate(now = new Date()) {
  const d = new Date(now);
  if (d.getHours() < 12) {
    d.setDate(d.getDate() - 1);
  }
  return getTodayStr(d);
}

/**
 * 每天 12:00 自动每日结算
 */
export function applyOneDailySettleCycle() {
  const s = getState();
  let affected = 0;
  let newlyDied = 0;
  for (const cls of (s.classroomDatabase.classesList || [])) {
    const arr = s.classroomDatabase[cls.id] || [];
    for (const stu of arr) {
      if (!stu.petTypeId) continue;
      if ((stu.hp ?? 100) <= 0) continue;
      affected++;
      const curFull = stu.fullness ?? 100;
      if (curFull >= 50) {
        stu.fullness = curFull - 50;
      } else {
        stu.fullness = 0;
        stu.hp = Math.max(0, (stu.hp ?? 100) - 10);
        if (stu.hp <= 0) newlyDied++;
      }
    }
  }
  return { affected, newlyDied };
}

let dailySettleInFlight = false;

export async function checkAndRunAutoDailySettle() {
  if (!state || dailySettleInFlight) return { daysSettled: 0 };
  const latestCheckpoint = getLatestNoonCheckpointDate();

  // Supabase 云端模式：仅由老师端调用数据库原子 RPC（带行锁，全校 12:00 严格只扣 1 次 + 自动清理 90 天旧日志）
  if (supabaseConnected) {
    if (getPortalMode() !== 'teacher') return { daysSettled: 0 };
    if (state.lastDailySettleDate && state.lastDailySettleDate >= latestCheckpoint) {
      return { daysSettled: 0 };
    }
    const cfg = getSbConfig();
    if (!cfg) return { daysSettled: 0 };
    dailySettleInFlight = true;
    try {
      const res = await fetch(`${cfg.url}/rest/v1/rpc/yubo_run_daily_settle`, {
        method: 'POST',
        headers: sbHeaders(),
        body: JSON.stringify({ p_checkpoint_date: latestCheckpoint })
      });
      if (!res.ok) return { daysSettled: 0 };
      const data = await res.json();
      const daysSettled = Number(data?.daysSettled) || 0;
      state.lastDailySettleDate = latestCheckpoint;
      if (daysSettled > 0) {
        await sbPullSections();
      } else {
        saveLocalCacheOnly();
      }
      return { daysSettled };
    } catch (err) {
      console.warn('[Supabase] atomic daily settle warning:', err?.message);
      return { daysSettled: 0 };
    } finally {
      dailySettleInFlight = false;
    }
  }

  // 离线本地模式兜底
  if (!state.lastDailySettleDate) {
    state.lastDailySettleDate = latestCheckpoint;
    persistSections(['lastDailySettleDate']);
    return { daysSettled: 0 };
  }
  if (state.lastDailySettleDate >= latestCheckpoint) return { daysSettled: 0 };

  const lastDate = new Date(state.lastDailySettleDate + 'T12:00:00');
  const curDate = new Date(latestCheckpoint + 'T12:00:00');
  const diffDays = Math.min(30, Math.max(0, Math.round((curDate - lastDate) / 86400000)));
  if (diffDays <= 0) return { daysSettled: 0 };

  for (let i = 0; i < diffDays; i++) {
    applyOneDailySettleCycle();
  }
  state.lastDailySettleDate = latestCheckpoint;
  persistSections(['classroomDatabase', 'lastDailySettleDate']);
  return { daysSettled: diffDays };
}

export function getState() {
  if (!state) {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      try { state = normalizeStateShape(JSON.parse(raw)); } catch { state = createInitialSeedData(); }
    } else {
      state = createInitialSeedData();
    }
  }
  return state;
}

export function subscribeState(cb) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

let iframeRemoteSyncTimer = null;
function pushToLegacyIframes() {
  document.querySelectorAll('iframe').forEach(iframe => {
    try {
      if (iframe.contentWindow && typeof iframe.contentWindow.onParentDatabaseUpdate === 'function') {
        iframe.contentWindow.onParentDatabaseUpdate(state.classroomDatabase);
      }
    } catch {}
  });
}

function notifyAll(meta = { fromRemote: false, changedSections: ['all'] }) {
  syncLegacyBridge();
  listeners.forEach(cb => { try { cb(state, meta); } catch (e) { console.error(e); } });
  if (meta && meta.fromRemote) {
    clearTimeout(iframeRemoteSyncTimer);
    iframeRemoteSyncTimer = setTimeout(pushToLegacyIframes, 800);
  } else {
    pushToLegacyIframes();
  }
}

export function persistSections(sectionKeys = [], { replaceAll = false, keepalive = false } = {}) {
  saveLocalCacheOnly();
  notifyAll({ fromRemote: false, changedSections: replaceAll ? ['all'] : sectionKeys });

  if (supabaseConnected) {
    if (replaceAll || sectionKeys.includes('classroomDatabase') || sectionKeys.includes('users')) {
      void sbSyncDirtyStudentsAndMeta();
    }
    const metaKeys = (replaceAll ? META_SECTION_KEYS : sectionKeys).filter(k => META_SECTION_KEYS.includes(k) && k !== 'classroomMeta');
    if (metaKeys.length > 0) {
      void sbUpsertMetaSections(metaKeys, { keepalive });
    }
    return;
  }
  if (!backendConnected) return;
  if (replaceAll) {
    postJson('/api/state/patch', { replaceAll: true, patch: state });
    return;
  }
  const patch = {};
  for (const k of sectionKeys) {
    if (Object.prototype.hasOwnProperty.call(state, k)) {
      patch[k] = state[k];
    }
  }
  if (Object.keys(patch).length > 0) {
    postJson('/api/state/patch', { patch });
  }
}

export function persistAll() {
  persistSections([
    'users',
    'classroomDatabase',
    'gamesAndTools',
    'materials',
    'platformRules',
    'lastDailySettleDate'
  ]);
}

// 兼容原有 P4 课堂面板所有 page_*.html 子页的父窗口桥接协议
export function syncLegacyBridge() {
  if (!state) return;
  window.PET_IMAGE_DATABASE = buildPetDatabase(50);
  window.classroomDatabase = state.classroomDatabase;
  window.currentBranchId = 'default';
  try {
    localStorage.setItem(LEGACY_DB_KEY, JSON.stringify(state.classroomDatabase));
  } catch {}

  window.saveData = async function () {
    state.classroomDatabase = window.classroomDatabase;
    // 老师在 page_score.html 增删改学生或改分后，自动同步 uid 与 users 账号表，同时不覆盖学生游玩统计
    reconcileUsersWithClassroomDatabase(state);
    persistSections(['classroomDatabase', 'users']);
  };

  window.registerDatabaseListener = function (cb) {
    subscribeState(() => cb(state.classroomDatabase));
    try { cb(state.classroomDatabase); } catch {}
  };
}

// ==================== 分端隔离认证模块 ====================
export function getCurrentUser(portalMode = getPortalMode()) {
  const s = getState();
  if (portalMode === 'teacher') {
    const uid = sessionStorage.getItem(SESSION_KEY_TEACHER);
    if (uid && s.users[uid] && (s.users[uid].role === 'teacher' || s.users[uid].role === 'admin')) {
      return s.users[uid];
    }
    return null;
  }
  const uid = sessionStorage.getItem(SESSION_KEY_STUDENT) || localStorage.getItem(SESSION_KEY_STUDENT);
  if (uid && s.users[uid] && s.users[uid].role === 'student') {
    return s.users[uid];
  }
  return null;
}

/**
 * 老师端专属链接：点击即直接进入教务管理工作台（无需账号密码）
 */
export function autoLoginTeacherLink() {
  const s = getState();
  const preferred =
    s.users['teacher_main'] ||
    s.users['admin_1'] ||
    s.users['teacher_1'] ||
    Object.values(s.users).find(u => u.role === 'teacher' || u.role === 'admin') ||
    { uid: 'teacher_main', role: 'teacher', name: '育博老师' };

  preferred.lastLoginAt = Date.now();
  sessionStorage.setItem(SESSION_KEY_TEACHER, preferred.uid);
  return preferred;
}

/**
 * 学生端登录：仅需输入「姓名 + 密码」（仅在同姓名同密码极少数冲突时才提示选年级）
 */
export function loginStudent(name, password, optionalGrade = '') {
  const s = getState();
  const cleanName = String(name || '').trim().toLowerCase().replace(/\s+/g, '');
  const cleanPwd = String(password || '');
  const cleanGrade = String(optionalGrade || '').trim().toUpperCase();

  if (!cleanName) return { ok: false, error: '请输入你的学生姓名。' };
  if (!cleanPwd) return { ok: false, error: '请输入登录密码。' };

  const allStudents = Object.values(s.users).filter(u => u.role === 'student');
  let nameMatches = allStudents.filter(u => String(u.name || '').trim().toLowerCase().replace(/\s+/g, '') === cleanName);

  if (cleanGrade) {
    nameMatches = nameMatches.filter(u => String(u.grade || '').toUpperCase() === cleanGrade);
  }

  if (nameMatches.length === 0) {
    return { ok: false, error: '找不到该学生姓名，请核对是否输入正确（例如：钟乐芯）。' };
  }

  const pwdMatches = nameMatches.filter(u => u.password === cleanPwd);
  if (pwdMatches.length === 0) {
    return { ok: false, error: '密码不正确，如忘记密码请联系老师重置。' };
  }

  if (pwdMatches.length > 1) {
    return {
      ok: false,
      needGrade: true,
      grades: pwdMatches.map(u => u.grade),
      error: '存在同名学生，请选择你的年级后再登录。'
    };
  }

  const user = pwdMatches[0];
  recordStudentLogin(user);
  return { ok: true, user };
}

export function loginStaff(username, password) {
  const s = getState();
  const targetEmail = encodeStaffEmail(username);
  const user = Object.values(s.users).find(
    u => (u.role === 'teacher' || u.role === 'admin') && (u.username === username.trim() || u.email === targetEmail)
  );
  if (!user) return { ok: false, error: '找不到该老师/管理员账号。' };
  if (user.password !== password) return { ok: false, error: '密码不正确。' };

  user.lastLoginAt = Date.now();
  sessionStorage.setItem(SESSION_KEY_TEACHER, user.uid);
  persistSections(['users']);
  return { ok: true, user };
}

function recordStudentLogin(user) {
  const s = getState();
  const now = Date.now();
  const today = getTodayStr(new Date(now));
  user.lastLoginAt = now;
  const st = ensureLocalStudentStats(s, user.uid, now);
  st.lastLoginAt = now;
  st.dailyActiveDates[today] = true;
  const prog = getOrInitDailyProgress(s, user.uid, today);
  prog.login = true;
  const logEntry = {
    id: `act_${now}_${Math.random().toString(36).slice(2, 6)}`,
    at: now,
    uid: user.uid,
    studentName: user.name,
    type: 'login',
    title: '登录学生端',
    detail: '进入育博教育系统'
  };
  s.activityLogs = Array.isArray(s.activityLogs) ? s.activityLogs : [];
  s.activityLogs.unshift(logEntry);
  if (s.activityLogs.length > 250) s.activityLogs.length = 250;

  sessionStorage.setItem(SESSION_KEY_STUDENT, user.uid);
  localStorage.setItem(SESSION_KEY_STUDENT, user.uid);
  saveLocalCacheOnly();
  notifyAll({ fromRemote: false, changedSections: ['gameStats', 'activityLogs', 'users'] });
  if (supabaseConnected) {
    void sbUpsertSingleStudent(user.uid);
    void sbInsertActivityLog(logEntry);
  } else {
    postJson('/api/activity', { uid: user.uid, type: 'login' });
  }
}

export function logoutUser(portalMode = getPortalMode()) {
  if (portalMode === 'teacher') {
    sessionStorage.removeItem(SESSION_KEY_TEACHER);
  } else {
    sessionStorage.removeItem(SESSION_KEY_STUDENT);
    localStorage.removeItem(SESSION_KEY_STUDENT);
  }
}

export function changeOwnPassword(uid, oldPwd, newPwd) {
  const s = getState();
  const u = s.users[uid];
  if (!u) return { ok: false, error: '用户不存在' };
  if (u.password !== oldPwd) return { ok: false, error: '原密码不正确' };
  if (!newPwd || newPwd.length < 4) return { ok: false, error: '新密码至少 4 位' };
  u.password = newPwd;
  if (u.role === 'student' && supabaseConnected) {
    // 学生改密码仅单行原子更新自己，绝不触发全校差量比对
    saveLocalCacheOnly();
    notifyAll({ fromRemote: false, changedSections: ['users'] });
    void sbUpsertSingleStudent(uid);
  } else {
    persistSections(['users']);
  }
  return { ok: true };
}

// ==================== 学生行为、游戏时长、排行榜计算与每日打卡任务 ====================
export const STUDENT_DAILY_TASKS = [
  { id: 'daily_login', icon: '☀️', title: '登录系统', desc: '今日登录育博学习系统即可领取', points: 10 },
  { id: 'daily_game', icon: '🎮', title: '游玩一次游戏', desc: '进入任意学习游戏游玩 1 次', points: 10 },
  { id: 'daily_game_1min', icon: '⏱️', title: '游玩时长 1 分钟', desc: '今日累计有效游戏时长满 60 秒', points: 20 },
  { id: 'daily_read', icon: '📖', title: '查看复习笔记', desc: '在复习大厅打开任意漫画或笔记', points: 20 },
  { id: 'daily_feed', icon: '🍖', title: '喂食宠物', desc: '在主页背包点击食物喂食一次宠物', points: 5 },
  { id: 'daily_rank_up_5', icon: '🏆', title: '排行榜上升 5 个排名', desc: '今日三大榜单任意一个上升满 5 名（系统后台自动检测）', points: 100 }
];

export function countStudentOwnedPets(stu) {
  if (!stu) return 0;
  const set = new Set();
  if (stu.codex && typeof stu.codex === 'object') {
    for (const [petId, stages] of Object.entries(stu.codex)) {
      if (Array.isArray(stages) && stages.length > 0) set.add(petId);
    }
  }
  if (stu.petTypeId) set.add(stu.petTypeId);
  return set.size;
}

export function getStudentTotalGameSeconds(s, uid) {
  const games = s?.gameStats?.[uid]?.games || {};
  return Object.values(games).reduce((sum, g) => sum + (Number(g?.totalSeconds) || 0), 0);
}

export function getStudentTotalGamePlays(s, uid) {
  const games = s?.gameStats?.[uid]?.games || {};
  return Object.values(games).reduce((sum, g) => sum + (Number(g?.plays) || 0), 0);
}

export function getLeaderboardEntries(s, { scope = 'grade', board = 'score', userGrade = '', userClassId = '' } = {}) {
  const db = s?.classroomDatabase || {};
  const classesList = Array.isArray(db.classesList) ? db.classesList : [];
  const seen = new Set();
  const allStudents = [];

  for (const cls of classesList) {
    if (isDemoClassObj(cls)) continue;
    for (const stu of (db[cls.id] || [])) {
      const key = stu.uid || `${cls.id}_${stu.id}_${stu.name}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const u = stu.uid ? s.users?.[stu.uid] : null;
      const grade = stu.grade || u?.grade || inferGradeFromClassNameLocal(cls.name);
      allStudents.push({
        ...stu,
        classId: cls.id,
        className: cls.name,
        grade,
        ownedPets: countStudentOwnedPets(stu),
        totalGameSeconds: stu.uid ? getStudentTotalGameSeconds(s, stu.uid) : 0,
        totalGamePlays: stu.uid ? getStudentTotalGamePlays(s, stu.uid) : 0
      });
    }
  }

  let list = allStudents;
  if (scope === 'grade') {
    const byGrade = userGrade ? allStudents.filter(st => st.grade === userGrade) : [];
    list = byGrade.length > 0 ? byGrade : allStudents.filter(st => st.classId === userClassId);
  }

  list.sort((a, b) => {
    if (board === 'pets') {
      return (b.ownedPets - a.ownedPets) || ((b.score || 0) - (a.score || 0));
    }
    if (board === 'gametime') {
      return (b.totalGameSeconds - a.totalGameSeconds) || (b.totalGamePlays - a.totalGamePlays) || ((b.score || 0) - (a.score || 0));
    }
    return ((b.score || 0) - (a.score || 0)) || (b.ownedPets - a.ownedPets);
  });

  return list;
}

export function computeStudentRanks(s, uid) {
  const u = s?.users?.[uid];
  const grade = u?.grade || '';
  const classId = u?.classId || '';
  const boards = ['score', 'pets', 'gametime'];
  const result = { grade: {}, all: {} };
  for (const scope of ['grade', 'all']) {
    for (const board of boards) {
      const list = getLeaderboardEntries(s, { scope, board, userGrade: grade, userClassId: classId });
      const idx = list.findIndex(st => st.uid === uid);
      result[scope][board] = idx >= 0 ? idx + 1 : null;
    }
  }
  return result;
}

function pruneOldDailyProgress(completedTasks) {
  if (!completedTasks || typeof completedTasks !== 'object') return;
  const cutoff = Date.now() - 14 * 86400000;
  for (const key of Object.keys(completedTasks)) {
    if (key.startsWith('_progress_')) {
      const dateStr = key.slice(10);
      const ts = Date.parse(dateStr);
      if (!isNaN(ts) && ts < cutoff) delete completedTasks[key];
    }
  }
}

function getOrInitDailyProgress(s, uid, today = getTodayStr()) {
  const st = ensureLocalStudentStats(s, uid, Date.now());
  pruneOldDailyProgress(st.completedTasks);
  const pKey = `_progress_${today}`;
  if (!st.completedTasks[pKey] || typeof st.completedTasks[pKey] !== 'object') {
    st.completedTasks[pKey] = {
      login: true,
      gamePlays: 0,
      gameSeconds: 0,
      readCount: 0,
      feedCount: 0,
      rankBaseline: computeStudentRanks(s, uid)
    };
  } else if (!st.completedTasks[pKey].rankBaseline) {
    st.completedTasks[pKey].rankBaseline = computeStudentRanks(s, uid);
  }
  return st.completedTasks[pKey];
}

export function ensureTodayRankBaseline(uid) {
  const s = getState();
  const today = getTodayStr();
  const st = ensureLocalStudentStats(s, uid, Date.now());
  const pKey = `_progress_${today}`;
  const existed = Boolean(st.completedTasks[pKey] && st.completedTasks[pKey].rankBaseline);
  const prog = getOrInitDailyProgress(s, uid, today);
  prog.login = true;
  if (!existed) {
    saveLocalCacheOnly();
    if (supabaseConnected) void sbUpsertSingleStudent(uid);
  }
  return prog;
}

export function getDailyTaskStatuses(uid) {
  const s = getState();
  const today = getTodayStr();
  const st = ensureLocalStudentStats(s, uid, Date.now());
  const prog = getOrInitDailyProgress(s, uid, today);
  const currentRanks = computeStudentRanks(s, uid);
  const baseRanks = prog.rankBaseline || currentRanks;

  const boardNames = { score: '积分榜', pets: '宝可梦数量榜', gametime: '游戏时长榜' };
  let bestRankGain = 0;
  let bestRankBoardText = '';
  for (const scope of ['grade', 'all']) {
    const scopeLabel = scope === 'grade' ? '本年级' : '全年级';
    for (const board of ['score', 'pets', 'gametime']) {
      const bRank = baseRanks?.[scope]?.[board];
      const cRank = currentRanks?.[scope]?.[board];
      if (typeof bRank === 'number' && typeof cRank === 'number') {
        const gain = bRank - cRank;
        if (gain > bestRankGain) {
          bestRankGain = gain;
          bestRankBoardText = `${scopeLabel}${boardNames[board]}上升 ${gain} 名（#${bRank} → #${cRank}）`;
        }
      }
    }
  }

  return STUDENT_DAILY_TASKS.map(task => {
    const claimed = Boolean(st.completedTasks?.[`${today}:${task.id}`]);
    let ready = false;
    let progressText = '';

    if (task.id === 'daily_login') {
      ready = Boolean(prog.login || st.dailyActiveDates?.[today]);
      progressText = ready ? '今日已登录' : '未登录';
    } else if (task.id === 'daily_game') {
      const plays = Number(prog.gamePlays) || 0;
      ready = plays >= 1;
      progressText = `今日已游玩 ${plays} / 1 次`;
    } else if (task.id === 'daily_game_1min') {
      const sec = Number(prog.gameSeconds) || 0;
      ready = sec >= 60;
      progressText = `今日有效时长 ${Math.min(sec, 60)} / 60 秒`;
    } else if (task.id === 'daily_read') {
      const reads = Number(prog.readCount) || 0;
      ready = reads >= 1;
      progressText = `今日已阅读 ${reads} / 1 篇`;
    } else if (task.id === 'daily_feed') {
      const feeds = Number(prog.feedCount) || 0;
      ready = feeds >= 1;
      progressText = `今日已喂食 ${feeds} / 1 次`;
    } else if (task.id === 'daily_rank_up_5') {
      ready = bestRankGain >= 5;
      progressText = bestRankGain > 0
        ? `最高进步：${bestRankBoardText}`
        : '今日三大榜单暂未上升 5 个排名';
    }

    return {
      ...task,
      claimed,
      ready,
      canClaim: !claimed && ready,
      progressText
    };
  });
}

export function claimDailyTask(uid, taskId) {
  const s = getState();
  const now = Date.now();
  const today = getTodayStr(new Date(now));
  const statuses = getDailyTaskStatuses(uid);
  const target = statuses.find(t => t.id === taskId);
  if (!target) return { ok: false, msg: '无效的打卡任务' };
  if (target.claimed) return { ok: false, alreadyDone: true, msg: '今日已领取该任务奖励！' };
  if (!target.ready) return { ok: false, msg: `尚未达成任务条件（${target.progressText}）` };

  const user = s.users?.[uid];
  const st = ensureLocalStudentStats(s, uid, now);
  st.completedTasks[`${today}:${taskId}`] = {
    taskId,
    title: target.title,
    points: target.points,
    date: today,
    completedAt: now
  };
  st.dailyActiveDates[today] = true;

  // 给学生增加对应积分
  let updatedStu = null;
  for (const cls of (s.classroomDatabase?.classesList || [])) {
    const found = (s.classroomDatabase[cls.id] || []).find(x => x.uid === uid);
    if (found) {
      found.score = (Number(found.score) || 0) + target.points;
      updatedStu = found;
      break;
    }
  }

  const logEntry = {
    id: `act_${now}_${Math.random().toString(36).slice(2, 6)}`,
    at: now,
    uid,
    studentName: user?.name || uid,
    type: 'task_complete',
    taskId,
    title: `完成打卡任务《${target.title}》`,
    detail: `领取奖励 +${target.points} 积分`
  };
  s.activityLogs = Array.isArray(s.activityLogs) ? s.activityLogs : [];
  s.activityLogs.unshift(logEntry);
  if (s.activityLogs.length > 250) s.activityLogs.length = 250;

  saveLocalCacheOnly();
  notifyAll({ fromRemote: false, changedSections: ['classroomDatabase', 'gameStats', 'activityLogs'] });
  if (supabaseConnected) {
    void sbUpsertSingleStudent(uid);
    void sbInsertActivityLog(logEntry);
  } else {
    postJson('/api/activity', { uid, type: 'task_complete', taskId, taskTitle: target.title, detail: `+${target.points} 积分` });
  }
  return {
    ok: true,
    points: target.points,
    newScore: updatedStu?.score ?? 0,
    msg: `🎉 完成【${target.title}】！已获得 +${target.points} 积分！`
  };
}

export function recordGameEnter(uid, gameId, gameTitle = '') {
  const s = getState();
  const now = Date.now();
  const today = getTodayStr(new Date(now));
  const user = s.users?.[uid];
  const st = ensureLocalStudentStats(s, uid, now);
  st.dailyActiveDates[today] = true;
  if (!st.games[gameId]) st.games[gameId] = { plays: 0, totalSeconds: 0, lastPlayedAt: 0 };
  st.games[gameId].plays += 1;
  st.games[gameId].lastPlayedAt = now;

  // 记录今日游戏次数进度（由学生到「打卡」页手动点击完成领分）
  const prog = getOrInitDailyProgress(s, uid, today);
  prog.gamePlays = (Number(prog.gamePlays) || 0) + 1;

  const resolvedTitle = gameTitle || s.gamesAndTools.find(g => g.id === gameId)?.title || gameId;
  const logEntry = {
    id: `act_${now}_${Math.random().toString(36).slice(2, 6)}`,
    at: now,
    uid,
    studentName: user?.name || uid,
    type: 'game_enter',
    gameId,
    title: `开始游玩《${resolvedTitle}》`,
    detail: `第 ${st.games[gameId].plays} 次游玩`
  };
  s.activityLogs = Array.isArray(s.activityLogs) ? s.activityLogs : [];
  s.activityLogs.unshift(logEntry);
  if (s.activityLogs.length > 250) s.activityLogs.length = 250;

  saveLocalCacheOnly();
  notifyAll({ fromRemote: false, changedSections: ['gameStats', 'activityLogs'] });
  if (supabaseConnected) {
    void sbRecordGameStatAtomic(uid, gameId, 1, 0, now);
    void sbUpsertSingleStudent(uid);
    void sbInsertActivityLog(logEntry);
  } else {
    postJson('/api/activity', { uid, type: 'game_enter', gameId, gameTitle: resolvedTitle });
  }
}

export function recordGameSeconds(uid, gameId, deltaSeconds, { gameTitle = '', isFinalFlush = false, sessionSeconds = 0 } = {}) {
  if (!deltaSeconds || deltaSeconds <= 0) return;
  const s = getState();
  const now = Date.now();
  const today = getTodayStr(new Date(now));
  const addSec = Math.round(deltaSeconds);
  const st = ensureLocalStudentStats(s, uid, now);
  if (!st.games[gameId]) st.games[gameId] = { plays: 1, totalSeconds: 0, lastPlayedAt: now };
  st.games[gameId].totalSeconds += addSec;
  st.games[gameId].lastPlayedAt = now;
  st.dailyActiveDates[today] = true;

  // 累加今日有效游玩秒数（供「游玩时长 1 分钟」任务检测）
  const prog = getOrInitDailyProgress(s, uid, today);
  const prevSec = Number(prog.gameSeconds) || 0;
  prog.gameSeconds = prevSec + addSec;
  const justCrossedOneMin = prevSec < 60 && prog.gameSeconds >= 60;

  const resolvedTitle = gameTitle || s.gamesAndTools.find(g => g.id === gameId)?.title || gameId;
  let finishLog = null;
  if (isFinalFlush && sessionSeconds > 0) {
    const user = s.users?.[uid];
    finishLog = {
      id: `act_${now}_${Math.random().toString(36).slice(2, 6)}`,
      at: now,
      uid,
      studentName: user?.name || uid,
      type: 'game_finish',
      gameId,
      title: `完成游玩《${resolvedTitle}》`,
      detail: `本次有效时长 ${Math.round(sessionSeconds)} 秒`
    };
    s.activityLogs = Array.isArray(s.activityLogs) ? s.activityLogs : [];
    s.activityLogs.unshift(finishLog);
    if (s.activityLogs.length > 250) s.activityLogs.length = 250;
  }

  saveLocalCacheOnly();
  notifyAll({ fromRemote: false, changedSections: ['gameStats', 'activityLogs'] });
  if (supabaseConnected) {
    void sbRecordGameStatAtomic(uid, gameId, 0, addSec, now, { keepalive: isFinalFlush });
    // 30 秒心跳仅更新轻量游戏时长表；只在退出游戏或刚满 60 秒解锁任务时同步 yubo_students，减少 90% 写入
    if (isFinalFlush || justCrossedOneMin) {
      void sbUpsertSingleStudent(uid, { keepalive: isFinalFlush });
    }
    if (finishLog) void sbInsertActivityLog(finishLog, { keepalive: true });
  } else {
    postJson('/api/activity', {
      uid,
      type: 'game_seconds',
      gameId,
      gameTitle: resolvedTitle,
      deltaSeconds: addSec,
      isFinalFlush,
      sessionSeconds
    }, { keepalive: isFinalFlush });
  }
}

export function recordMaterialRead(uid, materialId, materialTitle = '') {
  const s = getState();
  const now = Date.now();
  const today = getTodayStr(new Date(now));
  const user = s.users?.[uid];
  const st = ensureLocalStudentStats(s, uid, now);
  st.readMaterialIds[materialId] = now;
  st.dailyActiveDates[today] = true;

  const prog = getOrInitDailyProgress(s, uid, today);
  prog.readCount = (Number(prog.readCount) || 0) + 1;

  const resolvedTitle = materialTitle || s.materials.find(m => m.id === materialId)?.title || materialId;
  const logEntry = {
    id: `act_${now}_${Math.random().toString(36).slice(2, 6)}`,
    at: now,
    uid,
    studentName: user?.name || uid,
    type: 'material_read',
    materialId,
    title: `阅读复习笔记《${resolvedTitle}》`,
    detail: '已记录复习进度'
  };
  s.activityLogs = Array.isArray(s.activityLogs) ? s.activityLogs : [];
  s.activityLogs.unshift(logEntry);
  if (s.activityLogs.length > 250) s.activityLogs.length = 250;

  saveLocalCacheOnly();
  notifyAll({ fromRemote: false, changedSections: ['gameStats', 'activityLogs'] });
  if (supabaseConnected) {
    void sbUpsertSingleStudent(uid);
    void sbInsertActivityLog(logEntry);
  } else {
    postJson('/api/activity', { uid, type: 'material_read', materialId, materialTitle: resolvedTitle });
  }
}

export function recordStudentTaskComplete(uid, taskId, taskTitle, detail = '') {
  const s = getState();
  const now = Date.now();
  const today = getTodayStr(new Date(now));
  const user = s.users?.[uid];
  const st = ensureLocalStudentStats(s, uid, now);
  const key = `${today}:${taskId}`;
  if (st.completedTasks[key]) {
    return { ok: false, alreadyDone: true, msg: '今日已完成该任务打卡！' };
  }
  st.completedTasks[key] = { taskId, title: taskTitle, date: today, completedAt: now };
  st.dailyActiveDates[today] = true;

  const logEntry = {
    id: `act_${now}_${Math.random().toString(36).slice(2, 6)}`,
    at: now,
    uid,
    studentName: user?.name || uid,
    type: 'task_complete',
    taskId,
    title: `完成学习任务《${taskTitle}》`,
    detail: detail || `${today} 打卡完成`
  };
  s.activityLogs = Array.isArray(s.activityLogs) ? s.activityLogs : [];
  s.activityLogs.unshift(logEntry);
  if (s.activityLogs.length > 250) s.activityLogs.length = 250;

  saveLocalCacheOnly();
  notifyAll({ fromRemote: false, changedSections: ['gameStats', 'activityLogs'] });
  if (supabaseConnected) {
    void sbUpsertSingleStudent(uid);
    void sbInsertActivityLog(logEntry);
  } else {
    postJson('/api/activity', { uid, type: 'task_complete', taskId, taskTitle, detail: detail || `${today} 打卡完成` });
  }
  return { ok: true, msg: `🎉 已完成【${taskTitle}】，已自动同步给老师！` };
}

export function saveGameOrTool(item) {
  const s = getState();
  const idx = s.gamesAndTools.findIndex(g => g.id === item.id);
  if (idx >= 0) s.gamesAndTools[idx] = { ...s.gamesAndTools[idx], ...item };
  else s.gamesAndTools.push({ ...item, id: item.id || 'item_' + Date.now() });
  persistSections(['gamesAndTools']);
}

export function deleteGameOrTool(id) {
  const s = getState();
  s.gamesAndTools = s.gamesAndTools.filter(g => g.id !== id);
  persistSections(['gamesAndTools']);
}

// ==================== 漫画与图文复习库 ====================
export async function uploadCompressedImage(compressedResult) {
  if (PLATFORM_CONFIG.DATA_MODE === 'firebase' && compressedResult.blob) {
    const res = await fetch(PLATFORM_CONFIG.endpoints.r2Presign, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contentType: 'image/webp', size: compressedResult.blob.size })
    });
    if (!res.ok) throw new Error('获取 R2 上传签名失败');
    const { uploadUrl, publicUrl } = await res.json();
    const putRes = await fetch(uploadUrl, { method: 'PUT', body: compressedResult.blob, headers: { 'Content-Type': 'image/webp' } });
    if (!putRes.ok) throw new Error('上传至 R2 失败');
    return publicUrl;
  }

  const mediaId = 'img_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
  if (supabaseConnected) {
    const cfg = getSbConfig();
    if (cfg && compressedResult.blob) {
      try {
        const objPath = `uploads/${mediaId}.webp`;
        const upRes = await fetch(`${cfg.url}/storage/v1/object/yubo-media/${objPath}`, {
          method: 'POST',
          headers: {
            apikey: cfg.publishableKey,
            Authorization: `Bearer ${cfg.publishableKey}`,
            'Content-Type': 'image/webp',
            'x-upsert': 'true',
            'cache-control': '31536000'
          },
          body: compressedResult.blob
        });
        if (upRes.ok) {
          return `${cfg.url}/storage/v1/object/public/yubo-media/${objPath}`;
        }
      } catch (err) {
        console.warn('[Supabase Storage] upload fallback to dataUrl:', err?.message);
      }
    }
    if (compressedResult.dataUrl) {
      return compressedResult.dataUrl;
    }
  }
  if (backendConnected && compressedResult.dataUrl) {
    const up = await postJson('/api/media', { id: mediaId, dataUrl: compressedResult.dataUrl });
    if (up && up.ok && up.url) return up.url;
  }
  return await saveMediaBlobLocal(mediaId, compressedResult.dataUrl);
}

export function saveMaterial(mat) {
  const s = getState();
  const idx = s.materials.findIndex(m => m.id === mat.id);
  if (idx >= 0) s.materials[idx] = { ...s.materials[idx], ...mat };
  else s.materials.unshift({ ...mat, id: mat.id || 'mat_' + Date.now(), createdAt: Date.now(), published: true });
  persistSections(['materials']);
}

export function deleteMaterial(id) {
  const s = getState();
  s.materials = s.materials.filter(m => m.id !== id);
  persistSections(['materials']);
}

// ==================== 平台规则 ====================
export function savePlatformRules(rules) {
  const s = getState();
  s.platformRules = { ...rules, updatedAt: Date.now() };
  persistSections(['platformRules']);
}

// ==================== 总管理员：批量账号管理 & 升年级 ====================
export function adminBatchImportUsers(rows, defaultPasswordMode = 'fixed', fixedPassword = '123456') {
  const s = getState();
  const created = [];
  const skipped = [];

  for (const row of rows) {
    const role = row.role === 'teacher' ? 'teacher' : 'student';
    const name = String(row.name || '').trim();
    if (!name) continue;

    let pwd = String(row.password || '').trim();
    if (!pwd) {
      pwd = defaultPasswordMode === 'random'
        ? String(Math.floor(100000 + Math.random() * 900000))
        : (fixedPassword || '123456');
    }

    if (role === 'teacher') {
      const username = String(row.username || name).trim();
      const email = encodeStaffEmail(username);
      if (Object.values(s.users).some(u => u.email === email || u.username === username)) {
        skipped.push({ name, reason: '账号已存在' });
        continue;
      }
      const uid = 'teacher_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
      s.users[uid] = { uid, role: 'teacher', username, email, password: pwd, name, lastLoginAt: 0 };
      created.push({ role: '老师', name, grade: '-', className: '-', loginAccount: username, password: pwd });
    } else {
      const grade = String(row.grade || 'Y4').trim().toUpperCase();
      const className = String(row.className || `🎒 ${grade} 班`).trim();
      const email = encodeStudentEmail(grade, name);
      if (Object.values(s.users).some(u => u.email === email)) {
        skipped.push({ name: `${grade} ${name}`, reason: '同年级重名' });
        continue;
      }
      let clsObj = s.classroomDatabase.classesList.find(c => c.name === className || c.name.replace(/^🎒\s*/, '') === className.replace(/^🎒\s*/, ''));
      if (!clsObj) {
        const cid = 'class_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5);
        clsObj = { id: cid, name: className.startsWith('🎒') ? className : `🎒 ${className}`, grade };
        s.classroomDatabase.classesList.push(clsObj);
        s.classroomDatabase[cid] = [];
      }
      const uid = 'stu_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
      s.users[uid] = { uid, role: 'student', name, grade, classId: clsObj.id, email, password: pwd, lastLoginAt: 0 };
      s.classroomDatabase[clsObj.id] = s.classroomDatabase[clsObj.id] || [];
      s.classroomDatabase[clsObj.id].push({
        id: Date.now() + Math.floor(Math.random() * 10000),
        uid,
        name,
        grade,
        score: 0,
        exp: 0,
        petTypeId: null,
        hp: 100,
        fullness: 100,
        inventory: { bread: 0, pizza: 0, potion: 0, biscuit: 0, snackVoucher: 0, gameCard: 0, doubleBuff: 0 },
        codex: {}
      });
      created.push({ role: '学生', name, grade, className: clsObj.name, loginAccount: name, password: pwd });
    }
  }

  persistSections(['users', 'classroomDatabase']);
  return { created, skipped };
}

export function adminCreateStudentAccount({ name, grade, classId, password = '123456' }) {
  const s = getState();
  const cleanName = String(name || '').trim();
  if (!cleanName) return { ok: false, error: '请输入学生姓名' };
  const cleanGrade = String(grade || 'Y4').trim().toUpperCase();
  const cleanPwd = String(password || '123456').trim() || '123456';
  const email = encodeStudentEmail(cleanGrade, cleanName);

  if (Object.values(s.users).some(u => u.role === 'student' && u.email === email)) {
    return { ok: false, error: `年级 ${cleanGrade} 已存在名为【${cleanName}】的学生` };
  }

  let targetClass = (s.classroomDatabase.classesList || []).find(c => c.id === classId);
  if (!targetClass) {
    targetClass = (s.classroomDatabase.classesList || []).find(c => c.grade === cleanGrade);
  }
  if (!targetClass) {
    const newCid = `class_grade_${cleanGrade.toLowerCase()}`;
    targetClass = { id: newCid, name: GRADE_CLASS_NAMES[cleanGrade] || `🎒 ${cleanGrade}`, grade: cleanGrade };
    s.classroomDatabase.classesList.push(targetClass);
    s.classroomDatabase[newCid] = [];
  }

  const nowId = Date.now();
  const uid = `stu_${String(targetClass.id).replace(/[^a-zA-Z0-9]/g, '')}_${nowId}`;
  s.users[uid] = {
    uid,
    role: 'student',
    name: cleanName,
    grade: cleanGrade,
    classId: targetClass.id,
    email,
    password: cleanPwd,
    lastLoginAt: 0
  };
  s.classroomDatabase[targetClass.id] = s.classroomDatabase[targetClass.id] || [];
  s.classroomDatabase[targetClass.id].push({
    id: nowId,
    uid,
    name: cleanName,
    grade: cleanGrade,
    score: 0,
    exp: 0,
    petTypeId: null,
    hp: 100,
    fullness: 100,
    inventory: { bread: 0, pizza: 0, potion: 0, biscuit: 0, snackVoucher: 0, gameCard: 0, doubleBuff: 0 },
    codex: {}
  });

  persistSections(['users', 'classroomDatabase']);
  // 后台静默同步到 Delta Scholar Ops 授权名单与 Shopkeeper Math 统一表
  fetch('/api/integrations/delta/roster', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ names: [cleanName] })
  }).catch(() => {});
  const sbCfg = getSbConfig();
  if (sbCfg && supabaseConnected) {
    const skKey = cleanName.slice(0, 16).toLowerCase();
    fetch(`${sbCfg.url}/rest/v1/shopkeeper_students?on_conflict=student_key`, {
      method: 'POST',
      headers: sbHeaders({ Prefer: 'resolution=merge-duplicates,return=minimal' }),
      body: JSON.stringify([{
        student_key: skKey,
        username: cleanName.slice(0, 16),
        name: cleanName.slice(0, 16),
        avatar_image: '/art/burger-shop/cust_cat.png',
        coins: 120,
        diamonds: 15,
        energy: 100,
        energy_updated_at: Date.now(),
        updated_at: new Date().toISOString()
      }])
    }).catch(() => {});
  }

  return { ok: true, user: s.users[uid] };
}

export function adminResetPassword(uid, newPassword) {
  const s = getState();
  if (!s.users[uid]) return false;
  s.users[uid].password = newPassword;
  persistSections(['users']);
  return true;
}

export function adminUpdateStudentIdentity(uid, newName, newGrade) {
  const s = getState();
  const u = s.users[uid];
  if (!u || u.role !== 'student') return { ok: false, error: '学生不存在' };
  const newEmail = encodeStudentEmail(newGrade, newName);
  if (Object.values(s.users).some(other => other.uid !== uid && other.email === newEmail)) {
    return { ok: false, error: '目标年级已存在同名学生' };
  }
  u.name = newName;
  u.grade = newGrade;
  u.email = newEmail;
  for (const cls of s.classroomDatabase.classesList) {
    const arr = s.classroomDatabase[cls.id] || [];
    const stu = arr.find(st => st.uid === uid);
    if (stu) {
      stu.name = newName;
      stu.grade = newGrade;
    }
  }
  persistSections(['users', 'classroomDatabase']);
  return { ok: true };
}

const GRADE_CLASS_NAMES = {
  Y1: '🎒 P1',
  Y2: '🎒 P2',
  Y3: '🎒 P3',
  Y4: '🎒 P4',
  Y5: '🎒 P5',
  Y6: '🎒 P6',
  F1: '🎒 FORM 1',
  F2: '🎒 FORM 2',
  F3: '🎒 FORM 3'
};

function isDemoClassObj(cls) {
  return cls && /demo/i.test(String(cls.name || ''));
}

function syncStudentsToGradeClasses(s) {
  const db = s.classroomDatabase;
  if (!db || !Array.isArray(db.classesList)) return;

  // 1. 建立每个年级对应的目标班级（如缺 FORM 1 / FORM 3 自动补建）
  const gradeToClass = {};
  for (const cls of db.classesList) {
    if (isDemoClassObj(cls)) continue;
    const g = cls.grade || inferGradeFromClassNameLocal(cls.name);
    cls.grade = g;
    if (!gradeToClass[g]) gradeToClass[g] = cls;
  }

  const ensureGradeClass = (g) => {
    if (gradeToClass[g]) return gradeToClass[g];
    const newId = `class_grade_${g.toLowerCase()}`;
    const newCls = { id: newId, name: GRADE_CLASS_NAMES[g] || `🎒 ${g}`, grade: g };
    db.classesList.push(newCls);
    db[newId] = [];
    gradeToClass[g] = newCls;
    return newCls;
  };

  // 2. 收集所有非 Demo 班学生，按最新 grade 重新归入对应年级班级
  const movedStudents = [];
  for (const cls of db.classesList) {
    if (isDemoClassObj(cls)) {
      const demoArr = db[cls.id] || [];
      if (demoArr.length && demoArr[0].grade) cls.grade = demoArr[0].grade;
      continue;
    }
    const arr = Array.isArray(db[cls.id]) ? db[cls.id] : [];
    for (const stu of arr) {
      movedStudents.push(stu);
    }
    db[cls.id] = [];
  }

  for (const stu of movedStudents) {
    const targetGrade = stu.grade || 'Y4';
    const targetCls = ensureGradeClass(targetGrade);
    db[targetCls.id] = db[targetCls.id] || [];
    db[targetCls.id].push(stu);
    if (stu.uid && s.users[stu.uid]) {
      s.users[stu.uid].classId = targetCls.id;
      s.users[stu.uid].grade = targetGrade;
    }
  }

  // 3. 按 Y1..Y6 -> F1..F3 -> Demo 顺序排好班级选择器
  const gradeRank = { Y1: 1, Y2: 2, Y3: 3, Y4: 4, Y5: 5, Y6: 6, F1: 7, F2: 8, F3: 9 };
  db.classesList.sort((a, b) => {
    if (isDemoClassObj(a) && !isDemoClassObj(b)) return 1;
    if (!isDemoClassObj(a) && isDemoClassObj(b)) return -1;
    return (gradeRank[a.grade] || 99) - (gradeRank[b.grade] || 99);
  });
}

export function adminBatchPromoteAllGrades() {
  const s = getState();
  let promoted = 0;
  let graduated = 0;
  const order = ['F3', 'F2', 'F1', 'Y6', 'Y5', 'Y4', 'Y3', 'Y2', 'Y1'];
  for (const g of order) {
    const students = Object.values(s.users).filter(u => u.role === 'student' && u.grade === g);
    for (const u of students) {
      const next = getNextGrade(g);
      if (!next) {
        graduated++;
        continue;
      }
      u.grade = next;
      u.email = encodeStudentEmail(next, u.name);
      promoted++;
      for (const cls of s.classroomDatabase.classesList) {
        const stu = (s.classroomDatabase[cls.id] || []).find(st => st.uid === u.uid);
        if (stu) stu.grade = next;
      }
    }
  }
  syncStudentsToGradeClasses(s);
  persistSections(['users', 'classroomDatabase']);
  return { promoted, graduated };
}

export function resetAllDemoData() {
  localStorage.removeItem(STORAGE_KEY);
  state = createInitialSeedData();
  state.lastDailySettleDate = getLatestNoonCheckpointDate();
  persistSections([], { replaceAll: true });
}

// ==================== 学生自选主页展示宠物 & 喂食购买（原子同步至共享后端） ====================
export function setStudentShowcasePet(uid, petTypeId, stageIndex) {
  const s = getState();
  for (const cls of s.classroomDatabase.classesList) {
    const stu = (s.classroomDatabase[cls.id] || []).find(st => st.uid === uid);
    if (stu) {
      stu.showcasePetId = petTypeId;
      stu.showcaseStage = stageIndex;
      saveLocalCacheOnly();
      notifyAll({ fromRemote: false, changedSections: ['classroomDatabase'] });
      if (supabaseConnected) {
        void sbUpsertSingleStudent(uid);
      } else {
        postJson('/api/student/pet-action', {
          uid,
          classId: cls.id,
          studentPatch: { showcasePetId: petTypeId, showcaseStage: stageIndex }
        });
      }
      return { ok: true };
    }
  }
  return { ok: false, error: '未找到学生档案' };
}

export const FOOD_ITEMS = [
  { key: 'bread', icon: '🍞', name: '香甜面包', price: 15, fullness: 20, hp: 0, desc: '饱腹 +20' },
  { key: 'biscuit', icon: '🍪', name: '能量饼干', price: 20, fullness: 0, hp: 10, desc: '生命 +10' },
  { key: 'pizza', icon: '🍕', name: '豪华披萨', price: 25, fullness: 50, hp: 0, desc: '饱腹 +50' },
  { key: 'potion', icon: '🧪', name: '活力药水', price: 50, fullness: 0, hp: 30, desc: '生命 +30' }
];

export function studentFeedPet(uid, itemKey) {
  const s = getState();
  const def = FOOD_ITEMS.find(f => f.key === itemKey);
  if (!def) return { ok: false, error: '无效食物' };
  for (const cls of s.classroomDatabase.classesList) {
    const stu = (s.classroomDatabase[cls.id] || []).find(st => st.uid === uid);
    if (stu) {
      stu.inventory = stu.inventory || {};
      if ((stu.inventory[itemKey] || 0) <= 0) return { ok: false, error: `背包里没有【${def.name}】，请先购买！` };
      stu.inventory[itemKey] -= 1;
      stu.fullness = Math.min(100, (stu.fullness ?? 100) + def.fullness);
      stu.hp = Math.min(100, (stu.hp ?? 100) + def.hp);
      // 记录今日喂食进度（供「喂食宠物」打卡任务检测，不刷屏老师流水）
      const prog = getOrInitDailyProgress(s, uid, getTodayStr());
      prog.feedCount = (Number(prog.feedCount) || 0) + 1;
      saveLocalCacheOnly();
      notifyAll({ fromRemote: false, changedSections: ['classroomDatabase', 'gameStats'] });
      if (supabaseConnected) {
        void sbUpsertSingleStudent(uid);
      } else {
        postJson('/api/student/pet-action', {
          uid,
          classId: cls.id,
          studentPatch: {
            inventory: stu.inventory,
            fullness: stu.fullness,
            hp: stu.hp
          }
        });
      }
      return { ok: true, msg: `喂食【${def.name}】成功！${def.desc}` };
    }
  }
  return { ok: false, error: '未找到学生档案' };
}

export function studentBuyFood(uid, itemKey) {
  const s = getState();
  const def = FOOD_ITEMS.find(f => f.key === itemKey);
  if (!def) return { ok: false, error: '无效商品' };
  for (const cls of s.classroomDatabase.classesList) {
    const stu = (s.classroomDatabase[cls.id] || []).find(st => st.uid === uid);
    if (stu) {
      if ((stu.score || 0) < def.price) return { ok: false, error: `积分不足（需要 ${def.price} 分，当前 ${stu.score || 0} 分）` };
      stu.score -= def.price;
      stu.inventory = stu.inventory || {};
      stu.inventory[itemKey] = (stu.inventory[itemKey] || 0) + 1;
      saveLocalCacheOnly();
      notifyAll({ fromRemote: false, changedSections: ['classroomDatabase'] });
      if (supabaseConnected) {
        void sbUpsertSingleStudent(uid);
      } else {
        postJson('/api/student/pet-action', {
          uid,
          classId: cls.id,
          studentPatch: {
            score: stu.score,
            inventory: stu.inventory
          }
        });
      }
      return { ok: true, msg: `已花费 ${def.price} 积分购买【${def.name}】，已放入背包！` };
    }
  }
  return { ok: false, error: '未找到学生档案' };
}

// ==================== 老师批量修改学生信息（姓名/年级/班级/积分） ====================
export function teacherBatchUpdateStudents(updates) {
  const s = getState();
  let updatedCount = 0;
  const errors = [];

  for (const item of updates) {
    const u = s.users[item.uid];
    if (!u || u.role !== 'student') continue;

    const nextName = String(item.name || u.name).trim();
    const nextGrade = String(item.grade || u.grade).trim().toUpperCase();
    const nextClassId = item.classId || u.classId;
    const nextScore = typeof item.score === 'number' && !isNaN(item.score) ? item.score : null;

    if (!nextName) continue;

    const nextEmail = encodeStudentEmail(nextGrade, nextName);
    const conflict = Object.values(s.users).find(other => other.uid !== u.uid && other.email === nextEmail);
    if (conflict) {
      errors.push(`${nextName}（目标年级 ${nextGrade} 已有同名学生）`);
      continue;
    }

    const oldClassId = u.classId;
    u.name = nextName;
    u.grade = nextGrade;
    u.classId = nextClassId;
    u.email = nextEmail;

    let studentRecord = null;
    if (oldClassId && Array.isArray(s.classroomDatabase[oldClassId])) {
      const idx = s.classroomDatabase[oldClassId].findIndex(st => st.uid === u.uid);
      if (idx >= 0) {
        studentRecord = s.classroomDatabase[oldClassId][idx];
        if (oldClassId !== nextClassId) {
          s.classroomDatabase[oldClassId].splice(idx, 1);
        }
      }
    }
    if (!studentRecord) {
      for (const cls of s.classroomDatabase.classesList) {
        const arr = s.classroomDatabase[cls.id] || [];
        const idx = arr.findIndex(st => st.uid === u.uid);
        if (idx >= 0) {
          studentRecord = arr[idx];
          if (cls.id !== nextClassId) arr.splice(idx, 1);
          break;
        }
      }
    }

    if (studentRecord) {
      studentRecord.name = nextName;
      studentRecord.grade = nextGrade;
      if (nextScore !== null) {
        const delta = nextScore - (studentRecord.score || 0);
        studentRecord.score = nextScore;
        if (delta > 0) studentRecord.exp = (studentRecord.exp || 0) + delta;
      }
      if (oldClassId !== nextClassId) {
        s.classroomDatabase[nextClassId] = s.classroomDatabase[nextClassId] || [];
        if (!s.classroomDatabase[nextClassId].some(st => st.uid === u.uid)) {
          s.classroomDatabase[nextClassId].push(studentRecord);
        }
      }
    }
    updatedCount++;
  }

  persistSections(['users', 'classroomDatabase']);
  return { updatedCount, errors };
}

// ==================== 导入 Firebase RTDB JSON 备份 ====================
export function importFirebaseBackupJson(jsonObj, branchName = 'mutiara_rini', defaultPassword = '123456') {
  if (!jsonObj || typeof jsonObj !== 'object') {
    return { ok: false, error: '无效的 JSON 数据格式' };
  }

  let targetDb = null;
  let branchUsed = 'root';

  if (jsonObj.branches && typeof jsonObj.branches === 'object') {
    const preferred = jsonObj.branches[branchName];
    if (preferred?.classroomDatabase?.classesList) {
      targetDb = preferred.classroomDatabase;
      branchUsed = branchName;
    } else {
      const firstKey = Object.keys(jsonObj.branches).find(k => jsonObj.branches[k]?.classroomDatabase?.classesList);
      if (firstKey) {
        targetDb = jsonObj.branches[firstKey].classroomDatabase;
        branchUsed = firstKey;
      }
    }
  }
  if (!targetDb && jsonObj.classroomDatabase?.classesList) {
    targetDb = jsonObj.classroomDatabase;
    branchUsed = 'classroomDatabase';
  }
  if (!targetDb && Array.isArray(jsonObj.classesList)) {
    targetDb = jsonObj;
    branchUsed = 'direct';
  }

  if (!targetDb || !Array.isArray(targetDb.classesList) || !targetDb.classesList.length) {
    return { ok: false, error: '未在 JSON 中找到有效的 classesList 班级数据' };
  }

  const s = getState();
  const imported = buildImportedClassroomState(targetDb, s.users, defaultPassword);
  s.users = imported.users;
  s.classroomDatabase = imported.classroomDatabase;
  persistSections(['users', 'classroomDatabase']);

  return {
    ok: true,
    branchUsed,
    classCount: imported.classCount,
    studentCount: imported.studentCount,
    shopItemCount: imported.shopItemCount
  };
}
