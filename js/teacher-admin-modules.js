// 老师活跃度看板、游戏/工具管理、规则设置、总管理员批量账号管理
import {
  PLATFORM_CONFIG,
  GRADES,
  SUBJECTS,
  AUDIENCE_OPTIONS,
  TOOLBOX_CATEGORIES,
  inferToolboxCategory,
  getGradeShort,
  formatDuration,
  formatTimeAgo,
  countActiveDaysLast7
} from './config.js';
import {
  getState,
  saveGameOrTool,
  deleteGameOrTool,
  savePlatformRules,
  uploadCompressedImage,
  resolveMediaUrl,
  adminCreateStudentAccount,
  adminResetPassword,
  adminUpdateStudentIdentity,
  adminBatchPromoteAllGrades
} from './storage-adapter.js';
import { openTeacherBatchEditModal } from './classroom-module.js';
import { compressImageToWebP } from './image-compressor.js';

let dashClassFilter = 'ALL';
let dashSearchQuery = '';
let dashSubTab = 'platform'; // 'platform' | 'delta' | 'shopkeeper'
let deltaGradeFilter = 'ALL';
let deltaCache = null;
let shopkeeperCache = null;
let accountsClassFilter = 'ALL';
let accountsSearchQuery = '';

function normalizeDeltaGrade(raw = '') {
  const s = String(raw || '').toLowerCase();
  const mY = s.match(/(?:^|[^a-z])(?:my_)?(?:y|p|year)[_-]?([1-6])(?:$|[^0-9])/);
  if (mY) return 'Y' + mY[1];
  const mF = s.match(/(?:^|[^a-z])(?:my_)?(?:f|form)[_-]?([1-3])(?:$|[^0-9])/);
  if (mF) return 'F' + mF[1];
  return 'OTHER';
}

const DELTA_MODE_LABELS = {
  training: '词汇行动',
  extraction: '2D 像素摸金',
  expedition: '远征闯关',
  director_100: '百题极限挑战'
};

const SHOP_LABELS = {
  breakfast: '🥟 早餐店',
  dessert: '🍰 甜品店',
  burger: '🍔 汉堡店'
};

function findLocalStudentBadge(name, s) {
  if (!name) return '';
  const target = String(name).trim().toLowerCase().replace(/\s+/g, '');
  const stu = Object.values(s.users || {}).find(
    u => u.role === 'student' && String(u.name || '').trim().toLowerCase().replace(/\s+/g, '') === target
  );
  if (!stu) return '';
  const cls = (s.classroomDatabase?.classesList || []).find(c => c.id === stu.classId);
  return `<span class="mini-tag student" style="margin-left:6px;">${getGradeShort(stu.grade)}${cls ? ' · ' + cls.name : ''}</span>`;
}

function getLiveGameMeta(gameId, fallbackIcon, fallbackTitle) {
  const s = getState();
  const g = (s.gamesAndTools || []).find(item => item.id === gameId);
  return {
    icon: g?.icon || fallbackIcon,
    title: g?.title || fallbackTitle
  };
}

function resolveLogDisplay(log, s, gameLookup, materialLookup) {
  const liveStuName = (log.uid && s.users?.[log.uid]?.name) || log.studentName || log.uid;
  let liveTitle = log.title || log.type;
  if (log.gameId && gameLookup[log.gameId]) {
    const g = gameLookup[log.gameId];
    if (log.type === 'game_enter') liveTitle = `${g.icon || '🎮'} 开始游玩《${g.title}》`;
    else if (log.type === 'game_finish') liveTitle = `${g.icon || '🎮'} 完成游玩《${g.title}》`;
  } else if (log.materialId && materialLookup[log.materialId]) {
    const m = materialLookup[log.materialId];
    if (log.type === 'material_read') liveTitle = `📖 阅读复习笔记《${m.title}》`;
  }
  return { studentName: liveStuName, title: liveTitle };
}

function renderDashSubNav(container) {
  const deltaMeta = getLiveGameMeta('g_delta', '🚀', 'Delta Scholar Ops');
  const shopMeta = getLiveGameMeta('g_shopkeeper', '🏪', 'Shopkeeper Math 2026');
  return `
    <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:16px;">
      <button class="btn ${dashSubTab === 'platform' ? 'btn-primary' : ''}" data-dash-sub="platform">📊 育博平台总览（游玩时长与任务）</button>
      <button class="btn ${dashSubTab === 'delta' ? 'btn-purple' : ''}" data-dash-sub="delta">${deltaMeta.icon} ${deltaMeta.title}（进退步与错词）</button>
      <button class="btn ${dashSubTab === 'shopkeeper' ? 'btn-green' : ''}" data-dash-sub="shopkeeper">${shopMeta.icon} ${shopMeta.title}（闯关与进退步）</button>
    </div>
  `;
}

function bindDashSubNav(container) {
  container.querySelectorAll('[data-dash-sub]').forEach(btn => {
    btn.addEventListener('click', () => {
      dashSubTab = btn.dataset.dashSub;
      renderActivityDashboard(container);
    });
  });
}

// ==================== 1. 活跃度与分游戏数据看板（含 Delta & Shopkeeper 云端学情直连） ====================
export function renderActivityDashboard(container) {
  if (dashSubTab === 'delta') {
    renderDeltaCloudAnalytics(container);
    return;
  }
  if (dashSubTab === 'shopkeeper') {
    renderShopkeeperCloudAnalytics(container);
    return;
  }

  const s = getState();
  const allStudents = Object.values(s.users).filter(u => u.role === 'student');
  const classMap = {};
  (s.classroomDatabase.classesList || []).forEach(c => { classMap[c.id] = c.name; });

  const rows = allStudents.map(stu => {
    const st = s.gameStats[stu.uid] || { lastLoginAt: stu.lastLoginAt || 0, dailyActiveDates: {}, readMaterialIds: {}, completedTasks: {}, games: {} };
    const gamesEntries = Object.entries(st.games || {});
    const totalPlays = gamesEntries.reduce((sum, [, g]) => sum + (g.plays || 0), 0);
    const totalSec = gamesEntries.reduce((sum, [, g]) => sum + (g.totalSeconds || 0), 0);
    const active7d = countActiveDaysLast7(st.dailyActiveDates || {});
    const readCount = Object.keys(st.readMaterialIds || {}).length;
    const tasksCount = Object.keys(st.completedTasks || {}).filter(k => !k.startsWith('_')).length;
    return {
      ...stu,
      className: classMap[stu.classId] || '未分班',
      lastLoginAt: st.lastLoginAt || stu.lastLoginAt || 0,
      totalPlays,
      totalSec,
      active7d,
      readCount,
      tasksCount,
      completedTasks: st.completedTasks || {},
      gamesMap: st.games || {}
    };
  });

  const filtered = rows.filter(r =>
    (dashClassFilter === 'ALL' || r.classId === dashClassFilter) &&
    (!dashSearchQuery || r.name.toLowerCase().includes(dashSearchQuery.toLowerCase()) || r.grade.toLowerCase().includes(dashSearchQuery.toLowerCase()))
  );

  const totalSecAll = filtered.reduce((acc, r) => acc + r.totalSec, 0);
  const active7dCount = filtered.filter(r => r.active7d > 0).length;
  const totalReadsAll = filtered.reduce((acc, r) => acc + r.readCount, 0);
  const totalTasksAll = filtered.reduce((acc, r) => acc + r.tasksCount, 0);

  const filteredUids = new Set(filtered.map(r => r.uid));
  const recentLogs = (s.activityLogs || []).filter(log => !log.uid || filteredUids.has(log.uid)).slice(0, 25);
  const gameLookup = {};
  (s.gamesAndTools || []).forEach(g => { gameLookup[g.id] = g; });
  const materialLookup = {};
  (s.materials || []).forEach(m => { materialLookup[m.id] = m; });

  container.innerHTML = `
    ${renderDashSubNav(container)}
    <div class="panel-card">
      <div class="panel-header">
        <div class="panel-badge-title">📊 学生活跃度、游玩时长与任务记录看板</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
          <select class="select" id="dashClassSelect" style="width:auto;">
            <option value="ALL">全部班级（全局可见）</option>
            ${(s.classroomDatabase.classesList || []).map(c => `<option value="${c.id}" ${dashClassFilter === c.id ? 'selected' : ''}>${c.name}</option>`).join('')}
          </select>
          <input class="input" id="dashSearchInput" style="width:200px;" placeholder="🔍 搜索学生姓名..." value="${dashSearchQuery}" />
        </div>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card"><div class="kpi-label">筛选学生总数</div><div class="kpi-value">${filtered.length} 人</div></div>
        <div class="kpi-card"><div class="kpi-label">近 7 天活跃人数</div><div class="kpi-value" style="color:var(--accent-green);">${active7dCount} 人</div></div>
        <div class="kpi-card"><div class="kpi-label">累计有效游玩时长</div><div class="kpi-value" style="color:var(--accent-blue);">${formatDuration(totalSecAll)}</div></div>
        <div class="kpi-card"><div class="kpi-label">复习已读 / 任务打卡</div><div class="kpi-value" style="color:var(--accent-purple);">${totalReadsAll} 篇 · ${totalTasksAll} 次</div></div>
      </div>

      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>学生姓名</th>
              <th>年级 / 班级</th>
              <th>最近登录</th>
              <th>近 7 天活跃</th>
              <th>复习 / 任务</th>
              <th>游玩总次数 / 总时长</th>
              <th>明细记录</th>
            </tr>
          </thead>
          <tbody id="dashTableBody">
            ${filtered.length === 0 ? `<tr><td colspan="7" style="text-align:center;padding:30px;color:var(--text-muted);font-weight:800;">暂无匹配的学生记录</td></tr>` : ''}
          </tbody>
        </table>
      </div>
    </div>

    <div class="panel-card" style="margin-top:16px;">
      <div class="panel-header">
        <div class="panel-badge-title">⚡ 实时学生行为与任务动态（最新 25 条）</div>
        <span style="font-size:12px;color:var(--text-muted);font-weight:700;">学生在学生端游玩、阅读、打卡均会自动实时收录</span>
      </div>
      ${recentLogs.length === 0
        ? `<div style="text-align:center;padding:22px;color:var(--text-muted);font-weight:800;">暂无学生行为记录，等待学生登录学生端并开始游玩或打卡。</div>`
        : `<div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>时间</th><th>学生</th><th>行为 / 任务内容</th><th>详情</th></tr></thead>
              <tbody>
                ${recentLogs.map(log => {
                  const disp = resolveLogDisplay(log, s, gameLookup, materialLookup);
                  return `
                    <tr>
                      <td style="white-space:nowrap;">${formatTimeAgo(log.at)}</td>
                      <td><b>${disp.studentName}</b></td>
                      <td>${disp.title}</td>
                      <td style="color:var(--text-muted);">${log.detail || '-'}</td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>`}
    </div>
  `;

  bindDashSubNav(container);
  container.querySelector('#dashClassSelect').addEventListener('change', (e) => { dashClassFilter = e.target.value; renderActivityDashboard(container); });
  container.querySelector('#dashSearchInput').addEventListener('input', (e) => { dashSearchQuery = e.target.value.trim(); renderActivityDashboard(container); });

  const tbody = container.querySelector('#dashTableBody');
  filtered.forEach(r => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><b>${r.name}</b></td>
      <td><span class="mini-tag student">${getGradeShort(r.grade)}</span> ${r.className}</td>
      <td>${formatTimeAgo(r.lastLoginAt)}</td>
      <td><b>${r.active7d}</b> / 7 天</td>
      <td><b>${r.readCount}</b> 篇 · <b>${r.tasksCount}</b> 任务</td>
      <td><b>${r.totalPlays}</b> 次 · ${formatDuration(r.totalSec)}</td>
      <td><button class="btn btn-sm btn-primary">🔍 查看详情</button></td>
    `;
    tr.querySelector('button').addEventListener('click', () => openStudentGameDetailModal(r, s.gamesAndTools, s.activityLogs || []));
    tbody.appendChild(tr);
  });
}

function openStudentGameDetailModal(studentRow, gamesList, allLogs = []) {
  const s = getState();
  const modal = document.createElement('div');
  modal.className = 'modal-backdrop';
  const gameLookup = {};
  gamesList.forEach(g => { gameLookup[g.id] = g; });
  const materialLookup = {};
  (s.materials || []).forEach(m => { materialLookup[m.id] = m; });
  const entries = Object.entries(studentRow.gamesMap || {});
  const myLogs = allLogs.filter(l => l.uid === studentRow.uid).slice(0, 20);

  modal.innerHTML = `
    <div class="modal-dialog modal-wide">
      <div class="modal-header">
        <div class="modal-title">🎮 ${studentRow.name}（${getGradeShort(studentRow.grade)}）游玩时长与任务明细</div>
        <button class="btn btn-sm" id="btnCloseDetail">✕</button>
      </div>
      <div style="margin-bottom:14px;font-size:13px;color:var(--text-muted);font-weight:700;">
        最近登录：${formatTimeAgo(studentRow.lastLoginAt)} ｜ 近 7 天活跃：${studentRow.active7d} 天 ｜ 复习库已读：${studentRow.readCount} 篇 ｜ 完成任务：${studentRow.tasksCount} 次
      </div>
      <h4 style="margin:8px 0;font-size:14px;font-weight:900;">🎮 分游戏游玩时长统计</h4>
      ${entries.length === 0
        ? `<div style="text-align:center;padding:18px;color:var(--text-muted);font-weight:800;">该学生目前还没有游戏游玩记录。</div>`
        : `<table class="data-table" style="margin-bottom:16px;">
            <thead><tr><th>游戏名称</th><th>进入次数</th><th>有效总时长</th><th>最近游玩</th></tr></thead>
            <tbody>
              ${entries.map(([gid, st]) => {
                const g = gameLookup[gid];
                return `<tr>
                  <td><b>${g ? `${g.icon} ${g.title}` : gid}</b></td>
                  <td>${st.plays || 0} 次</td>
                  <td><b>${formatDuration(st.totalSeconds || 0)}</b></td>
                  <td>${formatTimeAgo(st.lastPlayedAt)}</td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>`}

      <h4 style="margin:12px 0 8px;font-size:14px;font-weight:900;">📋 最近任务与行为流水（最新 20 条）</h4>
      ${myLogs.length === 0
        ? `<div style="text-align:center;padding:18px;color:var(--text-muted);font-weight:800;">暂无行为流水记录。</div>`
        : `<table class="data-table">
            <thead><tr><th>时间</th><th>行动 / 任务</th><th>详情</th></tr></thead>
            <tbody>
              ${myLogs.map(l => {
                const disp = resolveLogDisplay(l, s, gameLookup, materialLookup);
                return `
                  <tr>
                    <td style="white-space:nowrap;">${formatTimeAgo(l.at)}</td>
                    <td><b>${disp.title}</b></td>
                    <td style="color:var(--text-muted);">${l.detail || '-'}</td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>`}
    </div>
  `;
  document.body.appendChild(modal);
  modal.addEventListener('click', (e) => { if (e.target === modal) modal.remove(); });
  modal.querySelector('#btnCloseDetail').addEventListener('click', () => modal.remove());
}

// ==================== 1B. Delta Scholar Ops 云端学情（直连 Supabase 后端） ====================
async function renderDeltaCloudAnalytics(container, forceRefresh = false) {
  const s = getState();
  if (!deltaCache || forceRefresh) {
    container.innerHTML = `
      ${renderDashSubNav(container)}
      <div class="panel-card" style="text-align:center;padding:42px;">
        <div style="font-size:32px;margin-bottom:8px;">🚀</div>
        <div style="font-weight:900;font-size:16px;">正在直连 Delta Scholar Ops 云端数据库（Supabase）拉取学情数据...</div>
      </div>
    `;
    bindDashSubNav(container);
    try {
      const res = await fetch('/api/integrations/delta/overview', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || '拉取 Delta Scholar Ops 数据失败');
      deltaCache = data;
    } catch (err) {
      container.innerHTML = `
        ${renderDashSubNav(container)}
        <div class="panel-card" style="text-align:center;padding:36px;">
          <div style="font-size:28px;margin-bottom:8px;">⚠️</div>
          <div style="font-weight:900;color:#C0392B;margin-bottom:10px;">无法连接 Delta Scholar Ops 云端数据库：${err.message}</div>
          <button class="btn btn-primary" id="btnRetryDelta">🔄 重试连接</button>
        </div>
      `;
      bindDashSubNav(container);
      container.querySelector('#btnRetryDelta')?.addEventListener('click', () => renderDeltaCloudAnalytics(container, true));
      return;
    }
  }

  const ov = deltaCache.overview || {};
  const sum = ov.summary || {};
  const allStudents = Array.isArray(ov.students) ? ov.students : [];
  const allMissed = Array.isArray(ov.topMissedWords) ? ov.topMissedWords : [];
  const roster = Array.isArray(deltaCache.roster) ? deltaCache.roster : [];

  const students = allStudents.filter(stu => {
    if (deltaGradeFilter === 'ALL') return true;
    return normalizeDeltaGrade(stu.gradeLevel) === deltaGradeFilter;
  });

  const missed = allMissed.filter(w => {
    if (deltaGradeFilter === 'ALL') return true;
    const wg = normalizeDeltaGrade(w.gradeLevel || w.bankId || '');
    return wg === deltaGradeFilter;
  });

  // 按年级分组统计易错题数量，方便老师全局一眼看清各年级薄弱点
  const missedByGrade = {};
  for (const w of allMissed) {
    const g = normalizeDeltaGrade(w.gradeLevel || w.bankId || '');
    if (!missedByGrade[g]) missedByGrade[g] = [];
    missedByGrade[g].push(w);
  }

  const filteredPlaySec = students.reduce((acc, st) => acc + (st.totalPlaySeconds || 0), 0);
  const filteredWrong = students.reduce((acc, st) => acc + (st.wrongCount || 0), 0);
  const filteredAvgAcc = students.length
    ? Math.round((students.reduce((acc, st) => acc + (st.avgAccuracy || 0), 0) / students.length) * 100)
    : Math.round((sum.avgAccuracy || 0) * 100);

  container.innerHTML = `
    ${renderDashSubNav(container)}
    <div class="panel-card">
      <div class="panel-header">
        <div>
          <div class="panel-badge-title">${getLiveGameMeta('g_delta', '🚀', 'Delta Scholar Ops').icon} ${getLiveGameMeta('g_delta', '🚀', 'Delta Scholar Ops').title} · 分年级学情与错题分析</div>
          <div style="font-size:12px;color:var(--text-muted);font-weight:700;margin-top:4px;">
            已自动合并教师端权限 · 数据源：<a href="${deltaCache.source}" target="_blank" rel="noopener">${deltaCache.source}</a>（${deltaCache.database}）
          </div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
          <select class="select" id="deltaGradeSelect" style="width:auto;">
            <option value="ALL" ${deltaGradeFilter === 'ALL' ? 'selected' : ''}>🌟 全部年级</option>
            ${GRADES.map(g => `<option value="${g.id}" ${deltaGradeFilter === g.id ? 'selected' : ''}>${g.label}</option>`).join('')}
          </select>
          <button class="btn btn-sm btn-primary" id="btnRefreshDelta">🔄 刷新云端数据</button>
        </div>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card"><div class="kpi-label">${deltaGradeFilter === 'ALL' ? '游戏授权学生数' : `${getGradeShort(deltaGradeFilter)} 学生数`}</div><div class="kpi-value">${students.length} 人</div></div>
        <div class="kpi-card"><div class="kpi-label">今日活跃学生</div><div class="kpi-value" style="color:var(--accent-green);">${sum.activeToday || 0} 人</div></div>
        <div class="kpi-card"><div class="kpi-label">累计有效学习时长</div><div class="kpi-value" style="color:var(--accent-blue);">${formatDuration(deltaGradeFilter === 'ALL' ? (sum.totalPlaySeconds || 0) : filteredPlaySec)}</div></div>
        <div class="kpi-card"><div class="kpi-label">平均正确率 / 待巩固错题</div><div class="kpi-value" style="color:var(--accent-purple);">${filteredAvgAcc}% · ${deltaGradeFilter === 'ALL' ? (sum.totalWrongFlagged || 0) : filteredWrong} 题</div></div>
      </div>

      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>学生姓名</th>
              <th>游戏年级</th>
              <th>游玩局数 / 答题数</th>
              <th>平均正确率</th>
              <th>已掌握 / 待巩固错题</th>
              <th>累计学习时长</th>
              <th>最近活跃</th>
              <th>进退步与错题明细</th>
            </tr>
          </thead>
          <tbody id="deltaStuBody">
            ${students.length === 0 ? `<tr><td colspan="8" style="text-align:center;padding:24px;color:var(--text-muted);font-weight:800;">当前筛选年级暂无学生记录</td></tr>` : ''}
          </tbody>
        </table>
      </div>
    </div>

    <div class="panel-card" style="margin-top:16px;">
      <div class="panel-header">
        <div class="panel-badge-title">⚠️ 分年级高频易错题汇总（${deltaGradeFilter === 'ALL' ? `全部年级 · 共 ${missed.length} 题` : `${getGradeShort(deltaGradeFilter)} · 共 ${missed.length} 题`}）</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          ${GRADES.map(g => {
            const cnt = (missedByGrade[g.id] || []).length;
            return `<button class="btn btn-sm ${deltaGradeFilter === g.id ? 'btn-purple' : ''}" data-delta-grade-chip="${g.id}">${g.short}${cnt > 0 ? ` (${cnt})` : ''}</button>`;
          }).join('')}
        </div>
      </div>
      ${missed.length === 0
        ? `<div style="text-align:center;padding:26px;color:var(--text-muted);font-weight:800;line-height:1.7;">
            ✅ 当前筛选（<b>${deltaGradeFilter === 'ALL' ? '全部年级' : getGradeShort(deltaGradeFilter)}</b>）暂无易错题记录。<br/>
            学生在 Delta Scholar Ops 答题产生错题后，系统会自动按年级汇总高频易错词/易错题与出错人数。
          </div>`
        : `<div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>所属年级</th><th>单词 / 易错题目</th><th>释义 / 解析</th><th>所属题库</th><th>累计出错次数</th><th>出错人数</th></tr></thead>
              <tbody>
                ${missed.slice(0, 25).map(w => {
                  const wg = normalizeDeltaGrade(w.gradeLevel || w.bankId || '');
                  return `<tr>
                    <td><span class="mini-tag student">${wg !== 'OTHER' ? getGradeShort(wg) : '综合'}</span></td>
                    <td><b>${w.word}</b></td>
                    <td>${w.meaning || '-'}</td>
                    <td style="font-size:12px;color:var(--text-muted);">${w.bankId || '-'}</td>
                    <td><b style="color:#E74C3C;">${w.totalLapses || 0} 次</b></td>
                    <td>${w.studentCount || 0} 人</td>
                  </tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>`}
    </div>

    <div class="panel-card" style="margin-top:16px;">
      <div class="panel-header">
        <div class="panel-badge-title">🛡️ Delta Scholar Ops 授权学生名单（共 ${roster.length} 人）</div>
        <span style="font-size:12px;color:var(--text-muted);font-weight:700;">直接在此添加学生姓名即可允许其进入 Delta 游戏，无需单独登录游戏后台</span>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;">
        <input class="input" id="deltaAddRosterInput" style="flex:1;min-width:220px;" placeholder="输入学生姓名，多个姓名用逗号或空格分隔（如：钟乐芯, 罗祤菡）" />
        <button class="btn btn-green" id="btnDeltaAddRoster">➕ 添加授权学生</button>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        ${roster.map(r => `
          <span class="mini-tag both" style="padding:5px 10px;display:inline-flex;align-items:center;gap:6px;">
            ${r.displayName}
            <button data-del-delta-roster="${r.id}" data-del-name="${r.displayName}" style="border:none;background:none;color:#C0392B;cursor:pointer;font-weight:900;" title="移出授权名单">✕</button>
          </span>
        `).join('') || '<span style="color:var(--text-muted);font-size:13px;">暂无授权学生</span>'}
      </div>
    </div>
  `;

  bindDashSubNav(container);
  container.querySelector('#deltaGradeSelect')?.addEventListener('change', (e) => {
    deltaGradeFilter = e.target.value;
    renderDeltaCloudAnalytics(container, false);
  });
  container.querySelectorAll('[data-delta-grade-chip]').forEach(btn => {
    btn.addEventListener('click', () => {
      const g = btn.dataset.deltaGradeChip;
      deltaGradeFilter = deltaGradeFilter === g ? 'ALL' : g;
      renderDeltaCloudAnalytics(container, false);
    });
  });
  container.querySelector('#btnRefreshDelta')?.addEventListener('click', () => renderDeltaCloudAnalytics(container, true));

  const tbody = container.querySelector('#deltaStuBody');
  students.forEach(stu => {
    const tr = document.createElement('tr');
    const accPct = Math.round((stu.avgAccuracy || 0) * 100);
    const accColor = accPct >= 80 ? '#196F3D' : accPct >= 60 ? '#B7950B' : '#C0392B';
    const lastTs = stu.lastActiveAt ? new Date(stu.lastActiveAt).getTime() : 0;
    const stuGrade = normalizeDeltaGrade(stu.gradeLevel);
    tr.innerHTML = `
      <td><b>${stu.displayName || stu.username}</b>${findLocalStudentBadge(stu.displayName, s)}</td>
      <td><span class="mini-tag student">${stuGrade !== 'OTHER' ? getGradeShort(stuGrade) : (stu.gradeLevel || '-')}</span></td>
      <td><b>${stu.sessionsCount || 0}</b> 局 · ${stu.totalAnswered || 0} 题</td>
      <td><b style="color:${accColor};">${accPct}%</b></td>
      <td><span style="color:#196F3D;font-weight:800;">${stu.masteredCount || 0} 掌握</span> / <span style="color:#C0392B;font-weight:800;">${stu.wrongCount || 0} 错题</span></td>
      <td>${formatDuration(stu.totalPlaySeconds || 0)}</td>
      <td>${formatTimeAgo(lastTs)}</td>
      <td><button class="btn btn-sm btn-purple">📈 查看进退步</button></td>
    `;
    tr.querySelector('button').addEventListener('click', () => openDeltaStudentDetailModal(stu));
    tbody.appendChild(tr);
  });

  container.querySelector('#btnDeltaAddRoster')?.addEventListener('click', async () => {
    const input = container.querySelector('#deltaAddRosterInput');
    const names = (input?.value || '').split(/[\n,，、;；]+/).map(x => x.trim()).filter(Boolean);
    if (!names.length) return alert('请先输入至少一个学生姓名');
    try {
      const res = await fetch('/api/integrations/delta/roster', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ names })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || '添加失败');
      renderDeltaCloudAnalytics(container, true);
    } catch (e) {
      alert('添加失败：' + e.message);
    }
  });

  container.querySelectorAll('[data-del-delta-roster]').forEach(btn => {
    btn.addEventListener('click', async () => {
      if (!confirm(`确定将「${btn.dataset.delName}」移出 Delta Scholar Ops 授权名单吗？`)) return;
      try {
        const res = await fetch(`/api/integrations/delta/roster/${encodeURIComponent(btn.dataset.delDeltaRoster)}`, { method: 'DELETE' });
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.error || '移除失败');
        renderDeltaCloudAnalytics(container, true);
      } catch (e) {
        alert('移除失败：' + e.message);
      }
    });
  });
}

async function openDeltaStudentDetailModal(stu) {
  const modal = document.createElement('div');
  modal.className = 'modal-backdrop';
  modal.innerHTML = `
    <div class="modal-dialog modal-wide">
      <div class="modal-header">
        <div class="modal-title">🚀 ${stu.displayName || stu.username} · 进步/退步走势与错词明细</div>
        <button class="btn btn-sm" id="btnCloseDeltaModal">✕</button>
      </div>
      <div style="text-align:center;padding:30px;font-weight:800;color:var(--text-muted);">⏳ 正在加载该生的云端对局记录与错词本...</div>
    </div>
  `;
  document.body.appendChild(modal);
  modal.addEventListener('click', (e) => { if (e.target === modal) modal.remove(); });
  modal.querySelector('#btnCloseDeltaModal').addEventListener('click', () => modal.remove());

  try {
    const res = await fetch(`/api/integrations/delta/students/${encodeURIComponent(stu.userId || stu.id)}`, { cache: 'no-store' });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.error || '加载失败');
    const detail = data.detail || {};
    const trend = data.trend || { label: '持续观察' };
    const sessions = detail.recentSessions || [];
    const wrongWords = detail.wrongWords || [];

    modal.querySelector('.modal-dialog').innerHTML = `
      <div class="modal-header">
        <div class="modal-title">🚀 ${stu.displayName || stu.username} · Delta Scholar Ops 进退步诊断</div>
        <button class="btn btn-sm" id="btnCloseDeltaModal2">✕</button>
      </div>
      <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:14px;padding:12px;border-radius:14px;background:var(--bg-subtle);border:2px solid var(--border-color);">
        <span class="mini-tag ${trend.status === 'up' ? 'both' : trend.status === 'down' ? 'teacher' : 'student'}" style="font-size:13px;padding:5px 12px;">${trend.label}</span>
        ${typeof trend.earlierAvg === 'number' ? `<span style="font-size:13px;font-weight:800;">前期均值 <b>${trend.earlierAvg}%</b> → 近期均值 <b>${trend.recentAvg}%</b></span>` : ''}
        <span style="font-size:13px;color:var(--text-muted);font-weight:700;">累计答题 ${stu.totalAnswered || 0} 题 · 总时长 ${formatDuration(stu.totalPlaySeconds || 0)}</span>
      </div>

      <h4 style="margin:8px 0;font-size:14px;font-weight:900;">📈 近期每次对局表现（共 ${sessions.length} 局）</h4>
      ${sessions.length === 0
        ? `<div style="text-align:center;padding:18px;color:var(--text-muted);font-weight:800;">暂无对局记录</div>`
        : `<table class="data-table" style="margin-bottom:16px;">
            <thead><tr><th>时间</th><th>模式</th><th>正确率</th><th>错题 / 总题</th><th>用时</th><th>经验 XP</th></tr></thead>
            <tbody>
              ${sessions.slice(0, 15).map(se => {
                const p = Math.round((se.accuracy || 0) * 100);
                return `<tr>
                  <td style="white-space:nowrap;">${formatTimeAgo(new Date(se.createdAt).getTime())}</td>
                  <td>${DELTA_MODE_LABELS[se.mode] || se.mode}</td>
                  <td><b style="color:${p >= 80 ? '#196F3D' : p >= 60 ? '#B7950B' : '#C0392B'};">${p}%</b></td>
                  <td>${se.wrongCount || 0} / ${se.totalQuestions || 0}</td>
                  <td>${formatDuration(se.durationSeconds || 0)}</td>
                  <td>+${se.scoreXp || 0}</td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>`}

      <h4 style="margin:12px 0 8px;font-size:14px;font-weight:900;">❌ 待巩固错词本（${wrongWords.length} 个）</h4>
      ${wrongWords.length === 0
        ? `<div style="text-align:center;padding:14px;color:var(--text-muted);font-weight:800;">目前没有错词记录，表现很棒！</div>`
        : `<div style="display:flex;gap:8px;flex-wrap:wrap;">
            ${wrongWords.slice(0, 30).map(w => `<span class="mini-tag teacher" style="padding:5px 10px;">${w.word || w.questionId}（错 ${w.lapses || 1} 次）</span>`).join('')}
          </div>`}
    `;
    modal.querySelector('#btnCloseDeltaModal2')?.addEventListener('click', () => modal.remove());
  } catch (err) {
    modal.querySelector('.modal-dialog').innerHTML = `
      <div class="modal-header"><div class="modal-title">加载失败</div><button class="btn btn-sm" id="btnCloseDeltaErr">✕</button></div>
      <div style="padding:20px;color:#C0392B;font-weight:800;">⚠️ ${err.message}</div>
    `;
    modal.querySelector('#btnCloseDeltaErr')?.addEventListener('click', () => modal.remove());
  }
}

// ==================== 1C. Shopkeeper Math 2026 云端学情（直连 Firebase Firestore） ====================
async function renderShopkeeperCloudAnalytics(container, forceRefresh = false) {
  const s = getState();
  if (!shopkeeperCache || forceRefresh) {
    container.innerHTML = `
      ${renderDashSubNav(container)}
      <div class="panel-card" style="text-align:center;padding:42px;">
        <div style="font-size:32px;margin-bottom:8px;">🏪</div>
        <div style="font-weight:900;font-size:16px;">正在直连 Shopkeeper Math 2026 云端数据库（Firebase Firestore）拉取学情数据...</div>
      </div>
    `;
    bindDashSubNav(container);
    try {
      const sbCfg = PLATFORM_CONFIG.supabaseConfig || {};
      if (sbCfg.url && sbCfg.publishableKey) {
        const res = await fetch(
          `${sbCfg.url}/rest/v1/shopkeeper_students?select=*&order=cleared_count.desc,total_stars.desc&limit=500`,
          {
            headers: {
              apikey: sbCfg.publishableKey,
              Authorization: `Bearer ${sbCfg.publishableKey}`
            },
            cache: 'no-store'
          }
        );
        const rows = await res.json();
        if (!res.ok || !Array.isArray(rows)) throw new Error(rows?.message || `HTTP ${res.status}`);
        const students = rows
          .filter(r => r && r.name)
          .map(r => ({
            uid: r.student_key || r.username,
            username: r.username || '',
            name: r.name || r.username || '未命名学生',
            clearedCount: Number(r.cleared_count) || 0,
            totalStars: Number(r.total_stars) || 0,
            totalExp: Number(r.total_exp) || 0,
            coins: Number(r.coins) || 0,
            diamonds: Number(r.diamonds) || 0,
            timedBestCorrect: Number(r.timed_best_correct) || 0,
            timedLowestLoss: Number(r.timed_lowest_loss) || 0,
            timedDigitLevel: Number(r.timed_digit_level) || 1,
            timedShopId: r.timed_shop_id || 'breakfast',
            clearedShopStages: r.cleared_shop_stages || {},
            updatedAt: r.updated_at || r.created_at || null,
            deltaCleared: 0,
            deltaStars: 0,
            trendLabel: Number(r.cleared_count) > 0 ? `🌟 已通关 ${r.cleared_count} 关` : '🆕 尚未开局'
          }));
        shopkeeperCache = {
          ok: true,
          source: 'https://shopkeeper-math-2026.web.app',
          database: 'Supabase 统一数据库 (shopkeeper_students)',
          summary: {
            totalStudents: students.length,
            totalClearedAll: students.reduce((a, b) => a + b.clearedCount, 0),
            totalStarsAll: students.reduce((a, b) => a + b.totalStars, 0),
            topTimedBest: students.reduce((mx, b) => Math.max(mx, b.timedBestCorrect), 0),
            progressedToday: students.filter(b => b.clearedCount > 0).length
          },
          students
        };
      } else {
        const res = await fetch('/api/integrations/shopkeeper/overview', { cache: 'no-store' });
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.error || '拉取 Shopkeeper Math 数据失败');
        shopkeeperCache = data;
      }
    } catch (err) {
      container.innerHTML = `
        ${renderDashSubNav(container)}
        <div class="panel-card" style="text-align:center;padding:36px;">
          <div style="font-size:28px;margin-bottom:8px;">⚠️</div>
          <div style="font-weight:900;color:#C0392B;margin-bottom:10px;">无法连接 Shopkeeper Math 云端数据库：${err.message}</div>
          <button class="btn btn-primary" id="btnRetryShopkeeper">🔄 重试连接</button>
        </div>
      `;
      bindDashSubNav(container);
      container.querySelector('#btnRetryShopkeeper')?.addEventListener('click', () => renderShopkeeperCloudAnalytics(container, true));
      return;
    }
  }

  const sum = shopkeeperCache.summary || {};
  const students = Array.isArray(shopkeeperCache.students) ? shopkeeperCache.students : [];

  container.innerHTML = `
    ${renderDashSubNav(container)}
    <div class="panel-card">
      <div class="panel-header">
        <div>
          <div class="panel-badge-title">${getLiveGameMeta('g_shopkeeper', '🏪', 'Shopkeeper Math 2026').icon} ${getLiveGameMeta('g_shopkeeper', '🏪', 'Shopkeeper Math 2026').title} · 云端数学闯关与进退步看板</div>
          <div style="font-size:12px;color:var(--text-muted);font-weight:700;margin-top:4px;">
            已直连云端学生表 · 数据源：<a href="${shopkeeperCache.source}" target="_blank" rel="noopener">${shopkeeperCache.source}</a>（${shopkeeperCache.database}）
          </div>
        </div>
        <button class="btn btn-sm btn-primary" id="btnRefreshShopkeeper">🔄 刷新云端数据</button>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card"><div class="kpi-label">参与闯关学生数</div><div class="kpi-value">${sum.totalStudents || 0} 人</div></div>
        <div class="kpi-card"><div class="kpi-label">今日有新进步</div><div class="kpi-value" style="color:var(--accent-green);">${sum.progressedToday || 0} 人</div></div>
        <div class="kpi-card"><div class="kpi-label">累计通关总关卡</div><div class="kpi-value" style="color:var(--accent-blue);">${sum.totalClearedAll || 0} 关</div></div>
        <div class="kpi-card"><div class="kpi-label">总获星 / 最高限时连对</div><div class="kpi-value" style="color:var(--accent-purple);">⭐ ${sum.totalStarsAll || 0} · 🔥 ${sum.topTimedBest || 0}</div></div>
      </div>

      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>学生姓名</th>
              <th>闯关总进度</th>
              <th>今日进退步</th>
              <th>总星数 / 经验</th>
              <th>限时挑战最佳（答对 / 错账）</th>
              <th>最近活跃</th>
              <th>店铺详情</th>
            </tr>
          </thead>
          <tbody id="shopkeeperStuBody">
            ${students.length === 0 ? `<tr><td colspan="7" style="text-align:center;padding:24px;color:var(--text-muted);font-weight:800;">云端暂无学生闯关记录</td></tr>` : ''}
          </tbody>
        </table>
      </div>
    </div>
  `;

  bindDashSubNav(container);
  container.querySelector('#btnRefreshShopkeeper')?.addEventListener('click', () => renderShopkeeperCloudAnalytics(container, true));

  const tbody = container.querySelector('#shopkeeperStuBody');
  students.forEach(stu => {
    const tr = document.createElement('tr');
    const updatedTs = stu.updatedAt ? new Date(stu.updatedAt).getTime() : 0;
    const trendCls = stu.deltaCleared > 0 || stu.deltaStars > 0 ? 'both' : 'student';
    tr.innerHTML = `
      <td><b>${stu.name}</b>${findLocalStudentBadge(stu.name, s)}</td>
      <td><b>${stu.clearedCount}</b> / 600 关</td>
      <td><span class="mini-tag ${trendCls}">${stu.trendLabel}</span></td>
      <td>⭐ <b>${stu.totalStars}</b> · EXP ${stu.totalExp}</td>
      <td><b>${stu.timedBestCorrect} 题</b>（错账 RM ${Number(stu.timedLowestLoss || 0).toFixed(2)}）</td>
      <td>${formatTimeAgo(updatedTs)}</td>
      <td><button class="btn btn-sm btn-green">🏪 查看店铺</button></td>
    `;
    tr.querySelector('button').addEventListener('click', () => openShopkeeperStudentModal(stu));
    tbody.appendChild(tr);
  });
}

function openShopkeeperStudentModal(stu) {
  const modal = document.createElement('div');
  modal.className = 'modal-backdrop';
  const stages = stu.clearedShopStages || {};
  modal.innerHTML = `
    <div class="modal-dialog">
      <div class="modal-header">
        <div class="modal-title">🏪 ${stu.name} · Shopkeeper Math 2026 闯关明细</div>
        <button class="btn btn-sm" id="btnCloseSkModal">✕</button>
      </div>
      <div style="margin-bottom:14px;font-size:13px;font-weight:700;color:var(--text-muted);">
        账号：${stu.username || '-'} ｜ 金币：${stu.coins} ｜ 钻石：${stu.diamonds} ｜ 限时最高档位：${stu.timedDigitLevel} 位数（${SHOP_LABELS[stu.timedShopId] || stu.timedShopId}）
      </div>
      <table class="data-table">
        <thead><tr><th>主题店铺</th><th>已通关数量</th><th>最高通关关卡</th></tr></thead>
        <tbody>
          ${['breakfast', 'dessert', 'burger'].map(shopId => {
            const arr = Array.isArray(stages[shopId]) ? stages[shopId] : [];
            const maxStage = arr.length ? Math.max(...arr.map(Number)) : 0;
            return `<tr>
              <td><b>${SHOP_LABELS[shopId]}</b></td>
              <td><b>${arr.length}</b> 关</td>
              <td>${maxStage > 0 ? `第 ${maxStage} 关` : '暂未开始'}</td>
            </tr>`;
          }).join('')}
        </tbody>
      </table>
    </div>
  `;
  document.body.appendChild(modal);
  modal.addEventListener('click', (e) => { if (e.target === modal) modal.remove(); });
  modal.querySelector('#btnCloseSkModal').addEventListener('click', () => modal.remove());
}

// ==================== 2. 游戏与课堂工具管理 ====================
export function renderGameManager(container, showToast) {
  const s = getState();
  container.innerHTML = `
    <div class="panel-card">
      <div class="panel-header">
        <div class="panel-badge-title">🕹️ 游戏与课堂工具管理（随时切换学生/老师可见范围）</div>
        <button class="btn btn-green" id="btnAddNewGame">➕ 添加新游戏 / 外链工具</button>
      </div>
      <div style="font-size:13px;color:var(--text-muted);font-weight:700;margin-bottom:14px;">
        💡 提示：直接修改下拉框即可实时决定某个项目出现在<b>「学生游戏大厅」</b>还是<b>「老师课堂工具箱」</b>，无需修改代码！
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>名称与简介</th>
              <th>链接 / 路径</th>
              <th>适用年级</th>
              <th>可见对象（核心分类）</th>
              <th>课堂工具包分区</th>
              <th>上架状态</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody id="gameMgrBody"></tbody>
        </table>
      </div>
    </div>
  `;

  container.querySelector('#btnAddNewGame').addEventListener('click', () => openEditGameModal(null, () => {
    showToast('✅ 已添加新项目！');
    renderGameManager(container, showToast);
  }));

  const tbody = container.querySelector('#gameMgrBody');
  s.gamesAndTools.forEach(item => {
    const currentCat = inferToolboxCategory(item);
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>
        <div style="font-weight:900;">${item.icon || '🎮'} ${item.title}</div>
        <div style="font-size:12px;color:var(--text-muted);">${item.desc || ''}</div>
      </td>
      <td style="font-size:12px;max-width:180px;word-break:break-all;"><code>${item.url}</code></td>
      <td>${(item.grades || []).map(g => `<span class="mini-tag">${g}</span>`).join(' ')}</td>
      <td>
        <select class="select aud-select" style="padding:5px 8px;font-size:12.5px;min-width:155px;">
          ${AUDIENCE_OPTIONS.map(opt => `<option value="${opt.id}" ${item.audience === opt.id ? 'selected' : ''}>${opt.label}</option>`).join('')}
        </select>
      </td>
      <td>
        <select class="select cat-select" style="padding:5px 8px;font-size:12.5px;min-width:128px;">
          ${TOOLBOX_CATEGORIES.map(opt => `<option value="${opt.id}" ${currentCat === opt.id ? 'selected' : ''}>${opt.label}</option>`).join('')}
        </select>
      </td>
      <td>
        <button class="btn btn-sm ${item.enabled ? 'btn-green' : 'btn-red'} btn-toggle">${item.enabled ? '✅ 已上架' : '⛔ 已下架'}</button>
      </td>
      <td>
        <div style="display:flex;gap:6px;">
          <button class="btn btn-sm btn-primary btn-edit">编辑</button>
          <button class="btn btn-sm btn-red btn-del">删除</button>
        </div>
      </td>
    `;
    tr.querySelector('.aud-select').addEventListener('change', (e) => {
      saveGameOrTool({ ...item, audience: e.target.value });
      showToast(`已将《${item.title}》切换为：${AUDIENCE_OPTIONS.find(o => o.id === e.target.value)?.label}`);
    });
    tr.querySelector('.cat-select').addEventListener('change', (e) => {
      saveGameOrTool({ ...item, toolboxCategory: e.target.value });
      showToast(`已将《${item.title}》分配至：${TOOLBOX_CATEGORIES.find(o => o.id === e.target.value)?.label}`);
    });
    tr.querySelector('.btn-toggle').addEventListener('click', () => {
      saveGameOrTool({ ...item, enabled: !item.enabled });
      showToast(item.enabled ? `已下架《${item.title}》` : `已上架《${item.title}》`);
      renderGameManager(container, showToast);
    });
    tr.querySelector('.btn-edit').addEventListener('click', () => openEditGameModal(item, () => {
      showToast('✅ 修改已保存');
      renderGameManager(container, showToast);
    }));
    tr.querySelector('.btn-del').addEventListener('click', () => {
      if (confirm(`确定删除《${item.title}》吗？`)) {
        deleteGameOrTool(item.id);
        showToast('🗑️ 已删除');
        renderGameManager(container, showToast);
      }
    });
    tbody.appendChild(tr);
  });
}

async function openEditGameModal(existing, onSaved) {
  const modal = document.createElement('div');
  modal.className = 'modal-backdrop';
  const selectedGrades = new Set(existing?.grades || ['Y1', 'Y2', 'Y3', 'Y4', 'Y5', 'Y6']);
  let currentCoverUrl = existing?.coverUrl || '';
  const initialPreview = currentCoverUrl ? await resolveMediaUrl(currentCoverUrl) : '';

  modal.innerHTML = `
    <div class="modal-dialog">
      <div class="modal-header">
        <div class="modal-title">${existing ? '✏️ 编辑游戏/工具' : '➕ 添加新游戏/工具'}</div>
        <button class="btn btn-sm" id="btnCloseGm">✕</button>
      </div>
      <div class="field-group"><label class="field-label">名称</label><input class="input" id="gmTitle" value="${existing?.title || ''}" placeholder="例如：单词消消乐" /></div>
      <div style="display:grid;grid-template-columns:90px 1fr 1fr;gap:10px;">
        <div class="field-group"><label class="field-label">图标</label><input class="input" id="gmIcon" value="${existing?.icon || '🎮'}" /></div>
        <div class="field-group"><label class="field-label">可见对象</label>
          <select class="select" id="gmAudience">${AUDIENCE_OPTIONS.map(o => `<option value="${o.id}" ${(existing?.audience || 'student') === o.id ? 'selected' : ''}>${o.label}</option>`).join('')}</select>
        </div>
        <div class="field-group"><label class="field-label">课堂工具包分区</label>
          <select class="select" id="gmToolboxCategory">${TOOLBOX_CATEGORIES.map(o => `<option value="${o.id}" ${inferToolboxCategory(existing) === o.id ? 'selected' : ''}>${o.label}</option>`).join('')}</select>
        </div>
      </div>
      <div class="field-group">
        <label class="field-label">🖼️ 游戏封面图（上传后直接作为学生端游戏海报展示，自动压缩 WebP）</label>
        <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
          <input type="file" id="gmCoverFile" accept="image/*" style="display:none;" />
          <button type="button" class="btn btn-sm btn-green" id="btnPickCover">📤 上传游戏图</button>
          <button type="button" class="btn btn-sm btn-red" id="btnClearCover">清除封面</button>
          <span id="gmCoverHint" style="font-size:12px;color:var(--text-muted);font-weight:700;">${currentCoverUrl ? '已设置封面图' : '未上传（将使用默认渐变封面）'}</span>
        </div>
        <div id="gmCoverPreviewBox" style="margin-top:8px;">
          ${initialPreview ? `<img src="${initialPreview}" style="max-height:140px;border-radius:12px;border:2px solid var(--border-color);" />` : ''}
        </div>
      </div>
      <div class="field-group"><label class="field-label">游戏/工具链接（站内路径如 games/xxx.html 或外部 https:// 网址）</label><input class="input" id="gmUrl" value="${existing?.url || ''}" placeholder="https://... 或 games/my_game.html" /></div>
      <div class="field-group"><label class="field-label">简介说明</label><input class="input" id="gmDesc" value="${existing?.desc || ''}" placeholder="一句话介绍玩法或用途" /></div>
      <div class="field-group"><label class="field-label">适用年级（点击勾选）</label>
        <div class="filter-bar" id="gmGrades">${GRADES.map(g => `<button type="button" class="chip ${selectedGrades.has(g.id) ? 'active' : ''}" data-g="${g.id}">${g.short}</button>`).join('')}</div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:16px;">
        <button class="btn" id="btnCancelGm">取消</button>
        <button class="btn btn-green" id="btnSaveGm">💾 保存</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);

  const coverFileInput = modal.querySelector('#gmCoverFile');
  modal.querySelector('#btnPickCover').addEventListener('click', () => coverFileInput.click());
  modal.querySelector('#btnClearCover').addEventListener('click', () => {
    currentCoverUrl = '';
    modal.querySelector('#gmCoverPreviewBox').innerHTML = '';
    modal.querySelector('#gmCoverHint').textContent = '已清除（将使用默认渐变封面）';
  });
  coverFileInput.addEventListener('change', async () => {
    const f = coverFileInput.files?.[0];
    if (!f) return;
    modal.querySelector('#gmCoverHint').textContent = '正在压缩并保存游戏图...';
    const res = await compressImageToWebP(f, { maxWidth: 900, quality: 0.82 });
    currentCoverUrl = await uploadCompressedImage(res);
    modal.querySelector('#gmCoverPreviewBox').innerHTML = `<img src="${res.dataUrl}" style="max-height:140px;border-radius:12px;border:2px solid var(--border-color);" />`;
    modal.querySelector('#gmCoverHint').textContent = `✅ 已上传（压缩 ${res.ratio}%：${res.originalKB}KB → ${res.compressedKB}KB）`;
    coverFileInput.value = '';
  });

  modal.querySelectorAll('#gmGrades .chip').forEach(b => {
    b.addEventListener('click', () => {
      const g = b.dataset.g;
      if (selectedGrades.has(g)) selectedGrades.delete(g); else selectedGrades.add(g);
      b.classList.toggle('active');
    });
  });
  const close = () => modal.remove();
  modal.querySelector('#btnCloseGm').addEventListener('click', close);
  modal.querySelector('#btnCancelGm').addEventListener('click', close);
  modal.querySelector('#btnSaveGm').addEventListener('click', () => {
    const title = modal.querySelector('#gmTitle').value.trim();
    const url = modal.querySelector('#gmUrl').value.trim();
    if (!title || !url) return alert('名称和链接不能为空！');
    saveGameOrTool({
      id: existing?.id,
      title,
      icon: modal.querySelector('#gmIcon').value.trim() || '🎮',
      coverUrl: currentCoverUrl,
      url,
      desc: modal.querySelector('#gmDesc').value.trim(),
      audience: modal.querySelector('#gmAudience').value,
      toolboxCategory: modal.querySelector('#gmToolboxCategory').value,
      grades: Array.from(selectedGrades),
      subject: existing?.subject || '综合',
      enabled: existing ? existing.enabled : true
    });
    close();
    if (onSaved) onSaved();
  });
}

// ==================== 3. 平台规则查看 & 老师编辑 ====================
export function renderRulesView(container, canEdit, showToast) {
  const rules = getState().platformRules;
  container.innerHTML = `
    <div class="panel-card">
      <div class="panel-header">
        <div class="panel-badge-title">${rules.title || '📜 平台积分与使用规则'}</div>
        ${canEdit ? `<button class="btn btn-yellow" id="btnEditRules">✏️ 编辑规则</button>` : `<span style="font-size:12.5px;color:var(--text-muted);font-weight:700;">最后更新：${formatTimeAgo(rules.updatedAt)}</span>`}
      </div>
      <div id="rulesContent">
        ${(rules.sections || []).map(sec => `
          <div class="rule-box ${sec.type || 'notice'}">
            <h3>${sec.heading}</h3>
            <ul>${(sec.items || []).map(it => `<li>${it}</li>`).join('')}</ul>
          </div>
        `).join('')}
      </div>
    </div>
  `;

  if (canEdit) {
    container.querySelector('#btnEditRules').addEventListener('click', () => openRulesEditorModal(rules, () => {
      showToast('✅ 平台规则已更新，学生端立即生效！');
      renderRulesView(container, canEdit, showToast);
    }));
  }
}

function openRulesEditorModal(rules, onSaved) {
  const plusSec = rules.sections.find(s => s.type === 'plus') || { type: 'plus', heading: '👍 加分明细', items: [] };
  const minusSec = rules.sections.find(s => s.type === 'minus') || { type: 'minus', heading: '👎 扣分明细', items: [] };
  const noticeSec = rules.sections.find(s => s.type === 'notice') || { type: 'notice', heading: '📌 平台使用守则', items: [] };

  const modal = document.createElement('div');
  modal.className = 'modal-backdrop';
  modal.innerHTML = `
    <div class="modal-dialog">
      <div class="modal-header"><div class="modal-title">⚙️ 编辑平台规则（每行一条）</div><button class="btn btn-sm" id="btnCloseR">✕</button></div>
      <div class="field-group"><label class="field-label">👍 加分明细</label><textarea class="textarea" id="rulePlus" rows="5">${plusSec.items.join('\n')}</textarea></div>
      <div class="field-group"><label class="field-label">👎 扣分明细</label><textarea class="textarea" id="ruleMinus" rows="5">${minusSec.items.join('\n')}</textarea></div>
      <div class="field-group"><label class="field-label">📌 平台使用守则</label><textarea class="textarea" id="ruleNotice" rows="4">${noticeSec.items.join('\n')}</textarea></div>
      <div style="display:flex;justify-content:flex-end;gap:10px;"><button class="btn" id="btnCancelR">取消</button><button class="btn btn-green" id="btnSaveR">💾 保存发布</button></div>
    </div>
  `;
  document.body.appendChild(modal);
  const close = () => modal.remove();
  modal.querySelector('#btnCloseR').addEventListener('click', close);
  modal.querySelector('#btnCancelR').addEventListener('click', close);
  modal.querySelector('#btnSaveR').addEventListener('click', () => {
    const splitLines = (id) => modal.querySelector(id).value.split('\n').map(l => l.trim()).filter(Boolean);
    savePlatformRules({
      title: rules.title || '📜 平台积分与使用规则',
      sections: [
        { type: 'plus', heading: '👍 加分明细', items: splitLines('#rulePlus') },
        { type: 'minus', heading: '👎 扣分明细', items: splitLines('#ruleMinus') },
        { type: 'notice', heading: '📌 平台使用守则', items: splitLines('#ruleNotice') }
      ]
    });
    close();
    if (onSaved) onSaved();
  });
}

// ==================== 4. 学生账号管理（统一老师端权限：保留批量修改、密码重置与升年级） ====================
export function renderAdminAccountsPanel(container, showToast) {
  const s = getState();
  const allStudents = Object.values(s.users).filter(u => u.role === 'student');
  const classMap = {};
  (s.classroomDatabase.classesList || []).forEach(c => { classMap[c.id] = c.name; });

  const filtered = allStudents.filter(u =>
    (accountsClassFilter === 'ALL' || u.classId === accountsClassFilter) &&
    (!accountsSearchQuery || u.name.toLowerCase().includes(accountsSearchQuery.toLowerCase()) || String(u.grade || '').toLowerCase().includes(accountsSearchQuery.toLowerCase()))
  );

  container.innerHTML = `
    <div class="panel-card">
      <div class="panel-header">
        <div class="panel-badge-title">👥 学生账号管理（共 ${filtered.length} / ${allStudents.length} 人）</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
          <select class="select" id="accClassFilter" style="width:auto;">
            <option value="ALL">全部班级</option>
            ${(s.classroomDatabase.classesList || []).map(c => `<option value="${c.id}" ${accountsClassFilter === c.id ? 'selected' : ''}>${c.name}</option>`).join('')}
          </select>
          <input class="input" id="accSearchInput" style="width:190px;" placeholder="🔍 搜索学生姓名..." value="${accountsSearchQuery}" />
          <button class="btn btn-green" id="btnAddStudentAcc">➕ 新增学生账号</button>
          <button class="btn btn-primary" id="btnOpenBatchEdit">📝 批量修改学生</button>
          <button class="btn btn-orange" id="btnPromoteAll">🎓 新学年一键批量升年级</button>
        </div>
      </div>

      <div style="margin-bottom:12px;font-size:12.5px;color:var(--text-muted);font-weight:700;">
        💡 老师端已统一为单一免登录链接入口；此处仅管理学生登录账号（学生在学生端输入「姓名 + 密码」登录）。
      </div>

      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr><th>学生姓名</th><th>年级 / 班级</th><th>登录姓名</th><th>当前密码</th><th>操作</th></tr>
          </thead>
          <tbody id="adminUsersBody">
            ${filtered.length === 0 ? `<tr><td colspan="5" style="text-align:center;padding:28px;color:var(--text-muted);font-weight:800;">暂无匹配的学生账号</td></tr>` : ''}
          </tbody>
        </table>
      </div>
    </div>
  `;

  container.querySelector('#accClassFilter').addEventListener('change', (e) => {
    accountsClassFilter = e.target.value;
    renderAdminAccountsPanel(container, showToast);
  });
  container.querySelector('#accSearchInput').addEventListener('input', (e) => {
    accountsSearchQuery = e.target.value.trim();
    renderAdminAccountsPanel(container, showToast);
  });

  // 新增单个学生账号弹窗
  container.querySelector('#btnAddStudentAcc').addEventListener('click', () => {
    const classesList = s.classroomDatabase.classesList || [];
    const modal = document.createElement('div');
    modal.className = 'modal-backdrop';
    modal.innerHTML = `
      <div class="modal-dialog" style="max-width:440px;">
        <div class="modal-header">
          <div class="modal-title">➕ 新增学生账号</div>
          <button class="btn btn-sm" id="btnCloseAddStu">✕</button>
        </div>
        <div class="field-group">
          <label class="field-label">学生姓名</label>
          <input class="input" id="newStuName" placeholder="请输入学生真实姓名" />
        </div>
        <div class="field-group">
          <label class="field-label">所属班级</label>
          <select class="select" id="newStuClass">
            ${classesList.map(c => `<option value="${c.id}" data-grade="${c.grade || 'Y4'}">${c.name}（${getGradeShort(c.grade)}）</option>`).join('')}
          </select>
        </div>
        <div class="field-group">
          <label class="field-label">年级</label>
          <select class="select" id="newStuGrade">
            ${GRADES.map(g => `<option value="${g.id}" ${g.id === (classesList[0]?.grade || 'Y4') ? 'selected' : ''}>${g.label}</option>`).join('')}
          </select>
        </div>
        <div class="field-group">
          <label class="field-label">初始密码（学生登录后可自行修改）</label>
          <input class="input" id="newStuPwd" value="123456" />
        </div>
        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
          <button class="btn" id="btnCancelAddStu">取消</button>
          <button class="btn btn-green" id="btnConfirmAddStu">✅ 创建账号</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
    const close = () => modal.remove();
    modal.querySelector('#btnCloseAddStu').addEventListener('click', close);
    modal.querySelector('#btnCancelAddStu').addEventListener('click', close);
    modal.querySelector('#newStuClass').addEventListener('change', (e) => {
      const opt = e.target.selectedOptions[0];
      if (opt?.dataset.grade) modal.querySelector('#newStuGrade').value = opt.dataset.grade;
    });
    modal.querySelector('#btnConfirmAddStu').addEventListener('click', () => {
      const res = adminCreateStudentAccount({
        name: modal.querySelector('#newStuName').value,
        grade: modal.querySelector('#newStuGrade').value,
        classId: modal.querySelector('#newStuClass').value,
        password: modal.querySelector('#newStuPwd').value
      });
      if (!res.ok) return alert(res.error);
      showToast(`✅ 已创建学生账号【${res.user.name}】（密码：${res.user.password}）并同步至游戏授权名单！`);
      close();
      renderAdminAccountsPanel(container, showToast);
    });
  });

  // 打开批量修改学生弹窗（修改姓名/年级/班级/积分）
  container.querySelector('#btnOpenBatchEdit').addEventListener('click', () => {
    openTeacherBatchEditModal(() => renderAdminAccountsPanel(container, showToast), showToast);
  });

  // 一键批量升年级
  container.querySelector('#btnPromoteAll').addEventListener('click', () => {
    if (!confirm('确定执行【新学年一键批量升年级】吗？\nY1→Y2, Y2→Y3 ... Y6→F1, F1→F2, F2→F3（F3 保持毕业状态），系统将自动同步更新所有学生的年级与历史积分！')) return;
    const { promoted, graduated } = adminBatchPromoteAllGrades();
    showToast(`🎓 升年级完成！已升级 ${promoted} 名学生，${graduated} 名学生保持毕业。`);
    renderAdminAccountsPanel(container, showToast);
  });

  // 渲染学生账号表（不包含老师/管理员账号）
  const tbody = container.querySelector('#adminUsersBody');
  filtered.forEach(u => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><b>${u.name}</b></td>
      <td><span class="mini-tag student">${getGradeShort(u.grade)}</span> ${classMap[u.classId] || '-'}</td>
      <td><code>${u.name}</code></td>
      <td><code>${u.password}</code></td>
      <td>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button class="btn btn-sm btn-yellow btn-reset">🔑 重置密码</button>
          <button class="btn btn-sm btn-primary btn-edit-stu">✏️ 改名/年级</button>
        </div>
      </td>
    `;
    tr.querySelector('.btn-reset').addEventListener('click', () => {
      const np = prompt(`为【${u.name}】设置新密码：`, '123456');
      if (np && np.trim()) {
        adminResetPassword(u.uid, np.trim());
        showToast(`🔑 已重置【${u.name}】的密码`);
        renderAdminAccountsPanel(container, showToast);
      }
    });
    tr.querySelector('.btn-edit-stu').addEventListener('click', () => {
      const modal = document.createElement('div');
      modal.className = 'modal-backdrop';
      modal.innerHTML = `
        <div class="modal-dialog" style="max-width:420px;">
          <div class="modal-header">
            <div class="modal-title">✏️ 修改学生名字与年级</div>
            <button class="btn btn-sm" id="btnCloseEditStu">✕</button>
          </div>
          <div class="field-group">
            <label class="field-label">学生姓名</label>
            <input class="input" id="editStuNameInput" value="${u.name}" />
          </div>
          <div class="field-group">
            <label class="field-label">所属年级</label>
            <select class="select" id="editStuGradeSelect">
              ${GRADES.map(g => `<option value="${g.id}" ${g.id === u.grade ? 'selected' : ''}>${g.label}</option>`).join('')}
            </select>
          </div>
          <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
            <button class="btn" id="btnCancelEditStu">取消</button>
            <button class="btn btn-primary" id="btnSaveEditStu">💾 保存修改</button>
          </div>
        </div>
      `;
      document.body.appendChild(modal);
      const close = () => modal.remove();
      modal.addEventListener('click', (e) => { if (e.target === modal) close(); });
      modal.querySelector('#btnCloseEditStu').addEventListener('click', close);
      modal.querySelector('#btnCancelEditStu').addEventListener('click', close);
      modal.querySelector('#btnSaveEditStu').addEventListener('click', () => {
        const newName = modal.querySelector('#editStuNameInput').value.trim();
        const newGrade = modal.querySelector('#editStuGradeSelect').value;
        if (!newName) return alert('学生姓名不能为空！');
        const res = adminUpdateStudentIdentity(u.uid, newName, newGrade);
        if (!res.ok) return alert(res.error);
        showToast(`✅ 已更新学生名字为【${newName}】（${getGradeShort(newGrade)}），已实时同步至云端！`);
        close();
        renderAdminAccountsPanel(container, showToast);
      });
    });
    tbody.appendChild(tr);
  });
}
