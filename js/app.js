// 主应用入口：
// - 学生端：取消顶部导航行（左上放大头像姓名 / 居中育博教育系统 / 右上 Mutiara Rini 育博教育补习中心 Logo）
//           + 放大左侧 5 大按键（主页 / 游戏 / 复习 / 图鉴 / 排行，图鉴和排行直接在右侧展示）
// - 老师端：恢复原 P4 卡通美术风 + 顶部横向 7 大页面（班级与积分 / 商店 / 活跃度看板 / 课堂工具包 / 游戏 / 笔记 / 账号管理）
import { PLATFORM_CONFIG, GRADES, TOOLBOX_CATEGORIES, inferToolboxCategory, getGradeShort, formatDuration } from './config.js';
import {
  initStorage,
  getState,
  getPortalMode,
  getBackendStatus,
  getCurrentUser,
  loginStudent,
  autoLoginTeacherLink,
  logoutUser,
  changeOwnPassword,
  resetAllDemoData,
  resolveMediaUrl,
  checkAndRunAutoDailySettle,
  subscribeState,
  pullLatestStateFromServer,
  refreshSupabaseRealtime,
  refreshLeaderboardData,
  ensureTodayRankBaseline,
  getDailyTaskStatuses
} from './storage-adapter.js';
import { launchGameOrTool } from './game-player.js?v=2';
import { renderStudentLibrary, renderTeacherMaterialsPanel } from './materials-module.js';
import { renderActivityDashboard, renderGameManager, renderAdminAccountsPanel } from './teacher-admin-modules.js';
import { renderTeacherClassroomPanel, renderStudentHome, renderStudentTasksPage, renderStudentCodexPage, renderStudentRankPage } from './classroom-module.js';

const PORTAL_MODE = getPortalMode();
let currentUser = null;
let currentTab = '';
let studentGameGradeFilter = 'ALL';
let teacherToolboxCategoryFilter = 'ALL';
let pendingCollisionGrades = null;

const POSTER_THEMES = ['g-coral', 'g-indigo', 'g-cyan', 'g-violet', 'g-amber', 'g-teal'];

// 归入老师「课堂工具包」的原 P4 互动工具
const BUILTIN_CLASSROOM_TOOLS = [
  { id: 'p4_duel', title: '⚔️ 宠物对决', icon: '⚔️', url: 'page_duel.html', desc: '学生宝可梦 1v1 课堂互动对决，激发团队荣誉感。', audience: 'teacher', toolboxCategory: 'classroom_tool' },
  { id: 'p4_task', title: '📋 任务打卡', icon: '📋', url: 'page_task.html', desc: '课堂听写/默写/练习任务快速打卡加分。', audience: 'teacher', toolboxCategory: 'classroom_tool' },
  { id: 'p4_draw', title: '🎰 幸运抽奖', icon: '🎰', url: 'page_draw.html', desc: '积分幸运转盘与宝箱抽奖互动。', audience: 'teacher', toolboxCategory: 'classroom_tool' },
  { id: 'p4_quiet', title: '🤫 课堂安静监测', icon: '🤫', url: 'page_quiet.html', desc: '实时分贝静音自习监测，保持专注课堂氛围。', audience: 'teacher', toolboxCategory: 'classroom_tool' }
];

function showToast(msg) {
  let box = document.getElementById('toastContainer');
  if (!box) {
    box = document.createElement('div');
    box.id = 'toastContainer';
    box.className = 'toast-container';
    document.body.appendChild(box);
  }
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
  box.appendChild(t);
  setTimeout(() => t.remove(), 3200);
}

// ==================== 学生专属登录页（仅输入姓名与密码，无老师入口） ====================
function renderLoginScreen(prefillName = '') {
  document.body.className = 'theme-login';
  const root = document.getElementById('appRoot');
  const syncStatus = getBackendStatus();
  root.innerHTML = `
    <div class="login-page">
      <div class="login-card">
        <div class="login-logo">
          <img src="assets/yubo_logo.jpg" alt="育博教育补习中心" style="width:68px;height:68px;border-radius:18px;border:3px solid #5A3E2D;object-fit:cover;margin-bottom:8px;box-shadow:0 6px 14px rgba(0,0,0,0.16);" />
          <h1>育博教育系统 · 学生端</h1>
          <p>Mutiara Rini 育博教育补习中心 · ${syncStatus.connected ? '🟢 已连接共享数据库' : '🛡️ 本地离线模式'}</p>
        </div>

        <div id="loginErrorBox" class="login-error hidden"></div>

        <form id="loginForm">
          <div class="field-group">
            <label class="field-label">学生姓名</label>
            <input class="input" id="loginStuName" placeholder="请输入你的真实姓名（如：许小明）" value="${prefillName}" autocomplete="username" required />
          </div>

          ${Array.isArray(pendingCollisionGrades) && pendingCollisionGrades.length > 0 ? `
            <div class="field-group">
              <label class="field-label">选择你的年级（存在同名同学）</label>
              <select class="select" id="loginGrade">
                ${pendingCollisionGrades.map(gid => {
                  const gObj = GRADES.find(g => g.id === gid);
                  return `<option value="${gid}">${gObj ? gObj.label : gid}</option>`;
                }).join('')}
              </select>
            </div>
          ` : ''}

          <div class="field-group">
            <label class="field-label">登录密码</label>
            <input class="input" type="password" id="loginPassword" placeholder="请输入登录密码" autocomplete="current-password" required />
          </div>
          <button type="submit" class="btn btn-primary" style="width:100%;padding:12px;font-size:15.5px;">🚀 进入我的学习空间</button>
        </form>

        <div style="margin-top:14px;text-align:center;font-size:12px;color:var(--text-muted);font-weight:700;line-height:1.6;">
          💡 请输入老师提供的姓名与密码登录；如忘记密码请联系老师重置。
        </div>
      </div>
    </div>
  `;

  root.querySelector('#loginForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const stuName = root.querySelector('#loginStuName').value.trim();
    const pwd = root.querySelector('#loginPassword').value;
    const gradeEl = root.querySelector('#loginGrade');
    const optionalGrade = gradeEl ? gradeEl.value : '';

    const res = loginStudent(stuName, pwd, optionalGrade);
    if (!res.ok) {
      if (res.needGrade && Array.isArray(res.grades)) {
        pendingCollisionGrades = res.grades;
        renderLoginScreen(stuName);
        const errBox = root.querySelector('#loginErrorBox');
        errBox.textContent = '⚠️ ' + res.error;
        errBox.classList.remove('hidden');
        return;
      }
      const errBox = root.querySelector('#loginErrorBox');
      errBox.textContent = '⚠️ ' + res.error;
      errBox.classList.remove('hidden');
      return;
    }
    pendingCollisionGrades = null;
    onLoggedIn(res.user);
  });
}

function onLoggedIn(user) {
  currentUser = user;
  currentTab = user.role === 'student' ? 'stu_home' : 't_classroom';
  refreshSupabaseRealtime();
  renderAppShell();
}

function renderAppShell() {
  if (currentUser.role === 'student') renderStudentShell();
  else renderStaffShell();
}

// ==================== 学生端外壳 ====================
function renderStudentShell() {
  document.body.className = 'theme-student';
  const root = document.getElementById('appRoot');
  const s = getState();
  const me = (s.classroomDatabase[currentUser.classId] || []).find(st => st.uid === currentUser.uid);
  const exp = me?.exp || 0;
  const lv = Math.floor(exp / 50) + 1;

  const petsDB = window.PET_IMAGE_DATABASE || [];
  const showPetId = me?.showcasePetId || me?.petTypeId || 'pet1';
  const showPetObj = petsDB.find(p => p.id === showPetId);
  const ownedStg = Array.isArray(me?.codex?.[showPetId]) && me.codex[showPetId].length ? me.codex[showPetId] : [0];
  const showStg = typeof me?.showcaseStage === 'number' && ownedStg.includes(me.showcaseStage) ? me.showcaseStage : Math.max(...ownedStg);
  const avatarUrl = showPetObj ? showPetObj.stages[showStg] : '';

  const isPetDead = !!(me && me.petTypeId && (me.hp ?? 100) <= 0);
  ensureTodayRankBaseline(currentUser.uid);
  const claimableTaskCount = getDailyTaskStatuses(currentUser.uid).filter(t => t.canClaim).length;

  // 左手边放大版 6 大按键（宠物死亡时全部封锁）
  const railItems = [
    { id: 'stu_home', icon: '🏠', label: '主页' },
    { id: 'stu_tasks', icon: '📋', label: '打卡', badge: claimableTaskCount },
    { id: 'stu_games', icon: '🎮', label: '游戏' },
    { id: 'stu_library', icon: '📖', label: '复习' },
    { id: 'stu_codex', icon: '🐾', label: '图鉴' },
    { id: 'stu_rank', icon: '🏆', label: '排行' }
  ];

  root.innerHTML = `
    <div class="gp-shell">
      <header class="gp-topbar">
        <!-- 左上角：放大的学生头像 + 姓名 -->
        <div class="gp-student-hero-id" id="gpStudentHomeTrigger" title="点击返回我的主页">
          <div class="gp-avatar-lg-wrap">
            ${avatarUrl ? `<img class="gp-avatar-lg" src="${avatarUrl}" alt="avatar" style="${isPetDead ? 'filter:grayscale(100%) opacity(0.5);' : ''}" />` : `<div class="gp-avatar-lg" style="display:flex;align-items:center;justify-content:center;font-size:24px;">🥚</div>`}
            <span class="gp-lv-badge">LV.${lv}</span>
          </div>
          <div>
            <div class="gp-student-name-lg">${currentUser.name}</div>
            <div class="gp-student-sub-lg">${getGradeShort(currentUser.grade)} · 💰 ${(me?.score || 0).toLocaleString()} 分</div>
          </div>
        </div>

        <!-- 上方正中：育博教育系统 -->
        <div class="gp-center-title">育博教育系统</div>

        <!-- 右上角：育博官方 Logo + 改密 + 退出 -->
        <div class="gp-top-right">
          <div class="yubo-logo-badge">
            <img class="yubo-logo-img" src="assets/yubo_logo.jpg" alt="育博教育补习中心 Logo" />
            <div>
              <div class="yubo-logo-text-cn">育博教育补习中心</div>
              <div class="yubo-logo-text-en">Mutiara Rini · EduPro</div>
            </div>
          </div>
          <button class="gp-icon-btn gp-text-btn" id="btnStudentChangePwd" title="修改我的密码"><span>🔑</span><span>修改密码</span></button>
          <button class="gp-icon-btn danger" id="btnLogout" title="退出登录">↪</button>
        </div>
      </header>

      <div class="gp-body">
        <aside class="gp-rail" id="gpRail">
          ${railItems.map(r => `
            <button class="gp-rail-item ${currentTab === r.id ? 'active' : ''} ${isPetDead ? 'locked-rail' : ''}" data-rail="${r.id}" ${isPetDead ? 'disabled' : ''}>
              ${r.badge > 0 ? `<span class="rail-badge-dot">${r.badge}</span>` : ''}
              <span class="rail-ic">${r.icon}</span>
              <span>${r.label}</span>
            </button>
          `).join('')}
        </aside>

        <main class="gp-stage" id="mainContent"></main>
      </div>
    </div>
  `;

  root.querySelector('#gpStudentHomeTrigger').addEventListener('click', () => {
    if (isPetDead) return;
    currentTab = 'stu_home';
    renderAppShell();
  });
  root.querySelector('#btnStudentChangePwd').addEventListener('click', () => openChangePasswordModal());
  root.querySelector('#btnLogout').addEventListener('click', () => { logoutUser('student'); currentUser = null; renderLoginScreen(); });
  root.querySelectorAll('#gpRail .gp-rail-item').forEach(btn => {
    btn.addEventListener('click', () => {
      if (isPetDead) return;
      currentTab = btn.dataset.rail;
      renderAppShell();
    });
  });

  if (isPetDead) {
    document.getElementById('mainContent').innerHTML = `
      <div class="pet-dead-lock-card">
        <div style="font-size:74px;margin-bottom:12px;">☠️</div>
        <h2 style="font-size:26px;font-weight:900;color:#FF8B94;margin-bottom:12px;">你的宝可梦已倒下，系统功能已全部封锁</h2>
        <p style="font-size:15px;color:#C8D0E8;line-height:1.8;margin-bottom:18px;">
          由于连续多日未喂食导致生命值归 0，游戏大厅、复习大厅、图鉴与排行榜已暂停使用。<br/>
          请立刻联系老师在「班级与积分」后台为你<b>一键复活宠物</b>，复活后即可恢复全部功能！
        </p>
        <span class="mini-tag" style="background:rgba(240,94,110,0.2);border-color:#F05E6E;color:#FF9DA6;padding:6px 14px;font-size:13px;">❤️ 当前生命值：0 / 100 ｜ 🍗 饱腹值：0 / 100</span>
      </div>
    `;
    return;
  }

  renderCurrentTabContent();
}

// ==================== 老师 / 管理员端外壳（原 P4 卡通美术风 + 顶部横向 7 大页面） ====================
function renderStaffShell() {
  document.body.className = 'theme-staff';
  const root = document.getElementById('appRoot');

  const tabs = [
    { id: 't_classroom', label: '⚖️ 班级与积分' },
    { id: 't_shop', label: '🛒 商店' },
    { id: 't_dashboard', label: '📊 活跃度看板' },
    { id: 't_toolbox', label: '🧰 课堂工具包' },
    { id: 't_gamemgr', label: '🎮 游戏' },
    { id: 't_materials', label: '📝 笔记' },
    { id: 'a_accounts', label: '👥 账号管理' }
  ];

  root.innerHTML = `
    <header class="p4-topbar">
      <div class="p4-topbar-head">
        <div class="p4-brand-title">
          <img src="assets/yubo_logo.jpg" alt="育博 Logo" style="width:36px;height:36px;border-radius:10px;border:2px solid #5A3E2D;object-fit:cover;" />
          <span>育博教育系统 · 教务管理工作台</span>
          <span class="mini-tag both" style="font-size:12px;">Mutiara Rini 育博教育补习中心</span>
        </div>
      </div>

      <nav class="p4-nav-row" id="p4NavRow">
        ${tabs.map(t => `<button class="p4-nav-btn ${currentTab === t.id ? 'active' : ''}" data-tab="${t.id}">${t.label}</button>`).join('')}
      </nav>
    </header>

    <main class="staff-workspace" id="mainContent"></main>
  `;

  root.querySelectorAll('#p4NavRow .p4-nav-btn').forEach(btn => {
    btn.addEventListener('click', () => { currentTab = btn.dataset.tab; renderAppShell(); });
  });

  renderCurrentTabContent();
}

async function renderCurrentTabContent() {
  const main = document.getElementById('mainContent');
  if (!main) return;

  switch (currentTab) {
    case 'stu_home':
      renderStudentHome(main, currentUser, {
        onNavigate: (tabId) => { currentTab = tabId; renderAppShell(); },
        onRefreshShell: () => renderAppShell(),
        showToast
      });
      break;
    case 'stu_tasks':
      renderStudentTasksPage(main, currentUser, {
        onRefreshShell: () => renderAppShell(),
        showToast
      });
      refreshLeaderboardData().then(updated => {
        if (updated && currentTab === 'stu_tasks') {
          const m = document.getElementById('mainContent');
          if (m) renderStudentTasksPage(m, currentUser, { onRefreshShell: () => renderAppShell(), showToast });
        }
      });
      break;
    case 'stu_games':
      await renderStudentGameHall(main);
      break;
    case 'stu_library':
      await renderStudentLibrary(main, currentUser, showToast);
      break;
    case 'stu_codex':
      renderStudentCodexPage(main, currentUser, {
        onShowcaseChanged: () => renderAppShell(),
        showToast
      });
      break;
    case 'stu_rank':
      renderStudentRankPage(main, currentUser);
      refreshLeaderboardData().then(updated => {
        if (updated && currentTab === 'stu_rank') {
          const m = document.getElementById('mainContent');
          if (m) renderStudentRankPage(m, currentUser);
        }
      });
      break;
    case 't_classroom':
      renderTeacherClassroomPanel(main, showToast);
      break;
    case 't_shop':
      main.innerHTML = `
        <div class="panel-card" style="flex:1;display:flex;flex-direction:column;margin-bottom:0;">
          <div class="panel-header"><div class="panel-badge-title">🛒 萌宠商城</div></div>
          <iframe class="legacy-iframe" src="page_shop.html?v=2"></iframe>
        </div>
      `;
      break;
    case 't_dashboard':
      renderActivityDashboard(main);
      break;
    case 't_toolbox':
      renderTeacherToolbox(main);
      break;
    case 't_gamemgr':
      renderGameManager(main, showToast);
      break;
    case 't_materials':
      await renderTeacherMaterialsPanel(main, currentUser, showToast);
      break;
    case 'a_accounts':
      renderAdminAccountsPanel(main, showToast);
      break;
  }
}

// ==================== 学生端：游戏大厅（支持展示老师上传的游戏封面图） ====================
async function renderStudentGameHall(container) {
  const s = getState();
  const myGrade = currentUser.grade;
  const myStats = s.gameStats[currentUser.uid]?.games || {};

  const visibleGames = s.gamesAndTools.filter(g => g.enabled && (g.audience === 'student' || g.audience === 'both'));
  const filtered = visibleGames.filter(g => studentGameGradeFilter === 'ALL' || (g.grades || []).includes(studentGameGradeFilter));
  const sorted = [...filtered].sort((a, b) => ((b.grades || []).includes(myGrade) ? 1 : 0) - ((a.grades || []).includes(myGrade) ? 1 : 0));

  container.innerHTML = `
    <div>
      <div class="gp-section-head">
        <div class="gp-section-title">🎮 游戏大厅（${getGradeShort(myGrade)} 推荐置顶）</div>
      </div>

      <div class="filter-bar" id="stuGameFilter">
        <button class="chip ${studentGameGradeFilter === 'ALL' ? 'active' : ''}" data-g="ALL">🌟 全部游戏 (${visibleGames.length})</button>
        <button class="chip ${studentGameGradeFilter === myGrade ? 'active' : ''}" data-g="${myGrade}">⭐ 只看 ${getGradeShort(myGrade)} 推荐</button>
        ${GRADES.filter(g => g.id !== myGrade).map(g => `<button class="chip ${studentGameGradeFilter === g.id ? 'active' : ''}" data-g="${g.id}">${g.short}</button>`).join('')}
      </div>

      <div class="gp-poster-row" id="stuGameGrid"></div>
    </div>
  `;

  container.querySelectorAll('#stuGameFilter .chip').forEach(btn => {
    btn.addEventListener('click', () => { studentGameGradeFilter = btn.dataset.g; renderStudentGameHall(container); });
  });

  const grid = container.querySelector('#stuGameGrid');
  for (let idx = 0; idx < sorted.length; idx++) {
    const item = sorted[idx];
    const isMyGrade = (item.grades || []).includes(myGrade);
    const st = myStats[item.id];
    const coverSrc = item.coverUrl ? await resolveMediaUrl(item.coverUrl) : '';
    const card = document.createElement('div');

    if (coverSrc) {
      card.className = 'gp-poster-card has-cover';
      card.innerHTML = `
        <img class="gp-poster-cover-img" src="${coverSrc}" loading="lazy" decoding="async" alt="${item.title}" />
        <div class="gp-poster-cover-overlay">
          <div class="gp-poster-title">${item.title}</div>
          <span class="gp-poster-pill">${isMyGrade ? '⭐ 本年级推荐' : (item.subject || '益智挑战')}</span>
          ${st ? `<span style="font-size:10.5px;color:#C8D4F4;font-weight:700;">已玩 ${st.plays} 次 · ${formatDuration(st.totalSeconds)}</span>` : ''}
        </div>
      `;
    } else {
      const themeCls = POSTER_THEMES[idx % POSTER_THEMES.length];
      card.className = `gp-poster-card ${themeCls}`;
      card.innerHTML = `
        <div class="gp-poster-title">${item.title}</div>
        <div class="gp-poster-art">${item.icon || '🎮'}</div>
        <div style="display:flex;flex-direction:column;gap:4px;align-items:center;z-index:2;">
          <span class="gp-poster-pill">${isMyGrade ? '⭐ 本年级推荐' : (item.subject || '益智挑战')}</span>
          ${st ? `<span style="font-size:10.5px;color:rgba(240,244,255,0.85);font-weight:700;">已玩 ${st.plays} 次 · ${formatDuration(st.totalSeconds)}</span>` : ''}
        </div>
      `;
    }

    card.title = item.desc || item.title;
    card.addEventListener('click', () => {
      launchGameOrTool(item, currentUser, () => renderStudentGameHall(container));
    });
    grid.appendChild(card);
  }
}

// ==================== 老师端：课堂工具包（支持「课堂工具 / 点名工具 / 课堂游戏」三分区） ====================
function renderTeacherToolbox(container) {
  const s = getState();
  const customTools = s.gamesAndTools.filter(g => g.enabled && (g.audience === 'teacher' || g.audience === 'both'));
  const allTools = [...BUILTIN_CLASSROOM_TOOLS, ...customTools].map(item => ({
    ...item,
    resolvedCategory: inferToolboxCategory(item)
  }));

  const countByCat = {};
  TOOLBOX_CATEGORIES.forEach(c => {
    countByCat[c.id] = allTools.filter(item => item.resolvedCategory === c.id).length;
  });

  const visibleCategories = teacherToolboxCategoryFilter === 'ALL'
    ? TOOLBOX_CATEGORIES
    : TOOLBOX_CATEGORIES.filter(c => c.id === teacherToolboxCategoryFilter);

  container.innerHTML = `
    <div class="panel-card">
      <div class="panel-header">
        <div class="panel-badge-title">🧰 课堂工具包</div>
        <button class="btn btn-sm btn-yellow" id="btnGoMgr">⚙️ 前往「游戏」页分配分区与归属</button>
      </div>

      <div class="filter-bar" id="toolboxCatFilter" style="margin-bottom:18px;">
        <button class="chip ${teacherToolboxCategoryFilter === 'ALL' ? 'active' : ''}" data-cat="ALL">🌟 全部分区 (${allTools.length})</button>
        ${TOOLBOX_CATEGORIES.map(c => `
          <button class="chip ${teacherToolboxCategoryFilter === c.id ? 'active' : ''}" data-cat="${c.id}">${c.label} (${countByCat[c.id] || 0})</button>
        `).join('')}
      </div>

      <div id="toolboxZonesWrap"></div>
    </div>
  `;

  container.querySelector('#btnGoMgr').addEventListener('click', () => { currentTab = 't_gamemgr'; renderAppShell(); });
  container.querySelectorAll('#toolboxCatFilter .chip').forEach(btn => {
    btn.addEventListener('click', () => {
      teacherToolboxCategoryFilter = btn.dataset.cat;
      renderTeacherToolbox(container);
    });
  });

  const zonesWrap = container.querySelector('#toolboxZonesWrap');
  visibleCategories.forEach(cat => {
    const items = allTools.filter(item => item.resolvedCategory === cat.id);
    const block = document.createElement('div');
    block.className = 'toolbox-zone-block';
    block.innerHTML = `
      <div class="toolbox-zone-title">
        <span>${cat.label}</span>
        <span class="mini-tag teacher">${items.length} 项</span>
      </div>
      ${items.length === 0
        ? `<div style="padding:18px;text-align:center;color:var(--text-muted);font-weight:700;background:rgba(0,0,0,0.02);border-radius:12px;">该分区暂无项目，可在「🎮 游戏」页面分配到此分区</div>`
        : `<div class="cards-grid"></div>`}
    `;

    const grid = block.querySelector('.cards-grid');
    if (grid) {
      items.forEach(item => {
        const card = document.createElement('div');
        card.className = 'item-card';
        card.innerHTML = `
          <div class="item-card-top">
            <div class="item-icon">${item.icon || '🧰'}</div>
            <div class="item-title">${item.title}</div>
          </div>
          <div class="item-desc">${item.desc || ''}</div>
          <div class="tag-row">
            <span class="mini-tag ${item.audience === 'both' ? 'both' : 'teacher'}">${item.audience === 'both' ? '🌟 师生双端' : '🧰 课堂专用'}</span>
            <span class="mini-tag">${cat.label}</span>
          </div>
          <button class="btn btn-purple" style="width:100%;margin-top:auto;">🖥️ 全屏打开使用</button>
        `;
        card.querySelector('button').addEventListener('click', () => launchGameOrTool(item, currentUser));
        grid.appendChild(card);
      });
    }
    zonesWrap.appendChild(block);
  });
}

// ==================== 自助修改密码弹窗 ====================
function openChangePasswordModal() {
  const modal = document.createElement('div');
  modal.className = 'modal-backdrop';
  modal.innerHTML = `
    <div class="modal-dialog" style="max-width:400px;">
      <div class="modal-header"><div class="modal-title">🔑 修改登录密码</div><button class="btn btn-sm" id="btnClosePwd">✕</button></div>
      <div class="field-group"><label class="field-label">当前密码</label><input class="input" type="password" id="oldPwdInput" /></div>
      <div class="field-group"><label class="field-label">新密码（至少 4 位）</label><input class="input" type="password" id="newPwdInput" /></div>
      <div style="display:flex;justify-content:flex-end;gap:8px;"><button class="btn" id="btnCancelPwd">取消</button><button class="btn btn-green" id="btnSavePwd">确认修改</button></div>
    </div>
  `;
  document.body.appendChild(modal);
  const close = () => modal.remove();
  modal.querySelector('#btnClosePwd').addEventListener('click', close);
  modal.querySelector('#btnCancelPwd').addEventListener('click', close);
  modal.querySelector('#btnSavePwd').addEventListener('click', () => {
    const res = changeOwnPassword(currentUser.uid, modal.querySelector('#oldPwdInput').value, modal.querySelector('#newPwdInput').value);
    if (!res.ok) return alert(res.error);
    showToast('✅ 密码修改成功！');
    close();
  });
}

// 启动应用：先连接共享后端数据库，再按双端链接分流进入
async function bootstrap() {
  const root = document.getElementById('appRoot');
  if (root) {
    root.innerHTML = `<div style="min-height:100vh;display:flex;align-items:center;justify-content:center;font-size:16px;font-weight:800;color:#8E9AC2;">⏳ 正在连接育博共享数据库...</div>`;
  }

  await initStorage();

  // 监听来自共享后端的实时推送（学生端仅响应自身与平台配置变更；老师端 1.2 秒防抖合并重绘，防 50 人并发闪屏）
  let teacherRemoteRenderTimer = null;
  subscribeState((latestState, meta) => {
    if (!meta || !meta.fromRemote || !currentUser) return;
    const sections = Array.isArray(meta.changedSections) ? meta.changedSections : [];
    if (PORTAL_MODE === 'student') {
      if (!latestState.users?.[currentUser.uid]) {
        logoutUser('student');
        currentUser = null;
        renderLoginScreen();
        showToast('⚠️ 你的学生档案已被老师移除或变更，请重新登录。');
        return;
      }
      currentUser = latestState.users[currentUser.uid];
      // 学生正在全屏玩游戏或打开鉴赏/购买弹窗时不打断画面
      if (document.getElementById('globalPlayerOverlay') || document.querySelector('.modal-backdrop')) return;
      const isMyStudentChange = !meta.changedUid || meta.changedUid === currentUser.uid;
      const isGlobalContentChange = sections.includes('all') || sections.includes('gamesAndTools') || sections.includes('materials') || sections.includes('platformRules');
      if (!isMyStudentChange && !isGlobalContentChange) return;
      renderAppShell();
    } else if (PORTAL_MODE === 'teacher') {
      if (latestState.users?.[currentUser.uid]) {
        currentUser = latestState.users[currentUser.uid];
      }
      // 有弹窗打开时不强行重绘，避免打断正在编辑的表单；iframe 页面已由 notifyAll 自动同步
      if (document.querySelector('.modal-backdrop')) return;
      // 按需刷新当前标签页：其他老师改了无关模块时，绝不打扰或重绘当前老师正在看的页面
      const needRefresh = sections.includes('all')
        || (currentTab === 't_dashboard' && (sections.includes('gameStats') || sections.includes('activityLogs') || sections.includes('classroomDatabase') || sections.includes('gamesAndTools')))
        || (currentTab === 't_toolbox' && sections.includes('gamesAndTools'))
        || (currentTab === 't_gamemgr' && sections.includes('gamesAndTools'))
        || (currentTab === 't_materials' && sections.includes('materials'))
        || (currentTab === 'a_accounts' && (sections.includes('users') || sections.includes('classroomDatabase')));
      if (!needRefresh) return;

      clearTimeout(teacherRemoteRenderTimer);
      teacherRemoteRenderTimer = setTimeout(() => {
        if (document.querySelector('.modal-backdrop')) return;
        const main = document.getElementById('mainContent');
        if (!main) return;
        const prevWinY = window.scrollY;
        const prevMainTop = main.scrollTop;
        if (currentTab === 't_dashboard') {
          renderActivityDashboard(main);
        } else if (currentTab === 't_toolbox') {
          renderTeacherToolbox(main);
        } else if (currentTab === 't_gamemgr') {
          renderGameManager(main, showToast);
        } else if (currentTab === 't_materials') {
          void renderTeacherMaterialsPanel(main, currentUser, showToast);
        } else if (currentTab === 'a_accounts') {
          renderAdminAccountsPanel(main, showToast);
        }
        window.scrollTo(0, prevWinY);
        main.scrollTop = prevMainTop;
      }, 1200);
    }
  });

  // 现实世界每天 12:00 定时检测（仅由老师端触发数据库原子结算 RPC，避免 50+ 学生并发冲突）
  if (PORTAL_MODE === 'teacher') {
    setInterval(async () => {
      const res = await checkAndRunAutoDailySettle();
      if (res && res.daysSettled > 0 && currentUser) {
        renderAppShell();
      }
    }, 60000);
  }

  if (PORTAL_MODE === 'teacher') {
    // 老师端专属链接：点击即直达教务工作台，无需输入账号密码
    currentUser = autoLoginTeacherLink();
    currentTab = 't_classroom';
    renderAppShell();
  } else {
    // 学生端链接：必须输入姓名与密码登录
    currentUser = getCurrentUser('student');
    if (currentUser) {
      currentTab = 'stu_home';
      renderAppShell();
    } else {
      renderLoginScreen();
    }
  }
}

bootstrap();
