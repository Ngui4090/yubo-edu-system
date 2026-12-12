// 班级与宠物核心模块：
// - 老师端「班级与积分」：只展示班级、分数、宝可梦（含批量修改学生信息）
// - 学生端「主页」：纯宠物养成主页（展示宠物/HP/饥饿值/积分/经验/喂食/买食物/换展示/背包）
// - 学生端「图鉴」&「排行」：直接在右侧主区域展示（不再弹窗）
import { GRADES, getPetStageIndex, getPetStageText, getGradeShort, getTodayStr } from './config.js';
import {
  getState,
  persistAll,
  setStudentShowcasePet,
  teacherBatchUpdateStudents,
  applyOneDailySettleCycle,
  FOOD_ITEMS,
  STUDENT_DAILY_TASKS,
  studentFeedPet,
  studentBuyFood,
  recordStudentTaskComplete
} from './storage-adapter.js';

// ==================== 老师端：100% 原版 P4 班级与积分页面（挂载 page_score.html） ====================
export function renderTeacherClassroomPanel(container, showToast) {
  window.openBatchEditFromChild = () => {
    openTeacherBatchEditModal(() => {
      const frame = document.getElementById('p4ScoreFrame');
      if (frame && frame.contentWindow && typeof frame.contentWindow.onParentDatabaseUpdate === 'function') {
        frame.contentWindow.onParentDatabaseUpdate(window.classroomDatabase);
      }
    }, showToast);
  };

  container.innerHTML = `
    <iframe
      id="p4ScoreFrame"
      src="page_score.html"
      style="width:100%;flex:1;height:calc(100vh - 134px);min-height:calc(100vh - 134px);border:none;border-radius:24px;background:transparent;"
    ></iframe>
  `;
}

// ==================== 老师端：批量修改学生信息弹窗 ====================
export function openTeacherBatchEditModal(onSaved, showToast) {
  const s = getState();
  const classesList = s.classroomDatabase.classesList || [];
  let filterClass = 'ALL';

  const modal = document.createElement('div');
  modal.className = 'modal-backdrop';

  function getStudentRows() {
    const scoreMap = {};
    for (const cls of classesList) {
      for (const st of (s.classroomDatabase[cls.id] || [])) {
        if (st.uid) scoreMap[st.uid] = st.score || 0;
      }
    }
    return Object.values(s.users)
      .filter(u => u.role === 'student' && (filterClass === 'ALL' || u.classId === filterClass))
      .map(u => ({
        uid: u.uid,
        name: u.name,
        grade: u.grade || 'Y4',
        classId: u.classId || classesList[0]?.id || '',
        score: scoreMap[u.uid] ?? 0
      }));
  }

  let draftRows = getStudentRows();
  let selectedUids = new Set();

  function renderModal() {
    modal.innerHTML = `
      <div class="modal-dialog modal-wide">
        <div class="modal-header">
          <div class="modal-title">📝 批量修改学生信息（姓名 / 年级 / 班级 / 积分）</div>
          <button class="btn btn-sm" id="btnCloseBatch">✕</button>
        </div>

        <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:14px;padding:12px;background:var(--bg-subtle);border-radius:14px;border:2px solid var(--border-color);">
          <select class="select" id="batchClassFilter" style="width:auto;">
            <option value="ALL">全部班级 (${Object.values(s.users).filter(u => u.role === 'student').length}人)</option>
            ${classesList.map(c => `<option value="${c.id}" ${filterClass === c.id ? 'selected' : ''}>${c.name}</option>`).join('')}
          </select>
          <span style="font-size:12.5px;color:var(--text-muted);font-weight:800;">已勾选 <b>${selectedUids.size}</b> 人：</span>

          <select class="select" id="bulkGradeVal" style="width:auto;padding:6px 10px;font-size:12.5px;">
            <option value="">批量改年级...</option>
            ${GRADES.map(g => `<option value="${g.id}">${g.short}</option>`).join('')}
          </select>
          <button class="btn btn-sm btn-primary" id="btnApplyBulkGrade">应用年级</button>

          <select class="select" id="bulkClassVal" style="width:auto;padding:6px 10px;font-size:12.5px;">
            <option value="">批量转班...</option>
            ${classesList.map(c => `<option value="${c.id}">${c.name}</option>`).join('')}
          </select>
          <button class="btn btn-sm btn-purple" id="btnApplyBulkClass">应用转班</button>

          <input class="input" type="number" id="bulkScoreDelta" style="width:105px;padding:6px 8px;font-size:12.5px;" placeholder="+10 / -10" />
          <button class="btn btn-sm btn-green" id="btnApplyBulkScore">批量加减分</button>
        </div>

        <div class="table-wrap" style="max-height:52vh;overflow-y:auto;">
          <table class="data-table">
            <thead>
              <tr>
                <th style="width:38px;"><input type="checkbox" id="chkAllBatch" ${draftRows.length && selectedUids.size === draftRows.length ? 'checked' : ''} /></th>
                <th>学生姓名</th>
                <th>年级</th>
                <th>所属班级</th>
                <th style="width:110px;">积分</th>
              </tr>
            </thead>
            <tbody>
              ${draftRows.map((r, idx) => `
                <tr data-idx="${idx}">
                  <td><input type="checkbox" class="row-chk" data-uid="${r.uid}" ${selectedUids.has(r.uid) ? 'checked' : ''} /></td>
                  <td><input class="input row-name" style="padding:6px 10px;" value="${r.name}" /></td>
                  <td>
                    <select class="select row-grade" style="padding:6px 8px;">
                      ${GRADES.map(g => `<option value="${g.id}" ${r.grade === g.id ? 'selected' : ''}>${g.short}</option>`).join('')}
                    </select>
                  </td>
                  <td>
                    <select class="select row-class" style="padding:6px 8px;">
                      ${classesList.map(c => `<option value="${c.id}" ${r.classId === c.id ? 'selected' : ''}>${c.name}</option>`).join('')}
                    </select>
                  </td>
                  <td><input class="input row-score" type="number" style="padding:6px 8px;" value="${r.score}" /></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>

        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:16px;flex-wrap:wrap;gap:10px;">
          <span style="font-size:12px;color:var(--text-muted);font-weight:700;">💡 修改姓名或年级会自动同步更新学生的登录凭据。</span>
          <div style="display:flex;gap:10px;">
            <button class="btn" id="btnCancelBatch">取消</button>
            <button class="btn btn-green" id="btnSaveBatch">💾 批量保存全部修改</button>
          </div>
        </div>
      </div>
    `;

    modal.querySelector('#btnCloseBatch').addEventListener('click', () => modal.remove());
    modal.querySelector('#btnCancelBatch').addEventListener('click', () => modal.remove());
    modal.querySelector('#batchClassFilter').addEventListener('change', (e) => { filterClass = e.target.value; draftRows = getStudentRows(); selectedUids.clear(); renderModal(); });
    modal.querySelector('#chkAllBatch').addEventListener('change', (e) => { if (e.target.checked) draftRows.forEach(r => selectedUids.add(r.uid)); else selectedUids.clear(); renderModal(); });
    modal.querySelectorAll('.row-chk').forEach(chk => {
      chk.addEventListener('change', () => { if (chk.checked) selectedUids.add(chk.dataset.uid); else selectedUids.delete(chk.dataset.uid); renderModal(); });
    });
    modal.querySelectorAll('tbody tr').forEach(tr => {
      const idx = parseInt(tr.dataset.idx, 10);
      tr.querySelector('.row-name').addEventListener('input', (e) => { draftRows[idx].name = e.target.value; });
      tr.querySelector('.row-grade').addEventListener('change', (e) => { draftRows[idx].grade = e.target.value; });
      tr.querySelector('.row-class').addEventListener('change', (e) => { draftRows[idx].classId = e.target.value; });
      tr.querySelector('.row-score').addEventListener('input', (e) => { draftRows[idx].score = parseInt(e.target.value, 10) || 0; });
    });
    modal.querySelector('#btnApplyBulkGrade').addEventListener('click', () => {
      const g = modal.querySelector('#bulkGradeVal').value;
      if (!selectedUids.size || !g) return alert('请先勾选学生并选择目标年级！');
      draftRows.forEach(r => { if (selectedUids.has(r.uid)) r.grade = g; });
      renderModal();
    });
    modal.querySelector('#btnApplyBulkClass').addEventListener('click', () => {
      const cid = modal.querySelector('#bulkClassVal').value;
      if (!selectedUids.size || !cid) return alert('请先勾选学生并选择目标班级！');
      draftRows.forEach(r => { if (selectedUids.has(r.uid)) r.classId = cid; });
      renderModal();
    });
    modal.querySelector('#btnApplyBulkScore').addEventListener('click', () => {
      const delta = parseInt(modal.querySelector('#bulkScoreDelta').value, 10);
      if (!selectedUids.size || isNaN(delta) || delta === 0) return alert('请先勾选学生并输入加减分数值！');
      draftRows.forEach(r => { if (selectedUids.has(r.uid)) r.score = (r.score || 0) + delta; });
      renderModal();
    });
    modal.querySelector('#btnSaveBatch').addEventListener('click', () => {
      const res = teacherBatchUpdateStudents(draftRows);
      if (res.errors.length) alert(`已成功更新 ${res.updatedCount} 人，以下项目因重名跳过：\n` + res.errors.join('\n'));
      else if (showToast) showToast(`✅ 已批量保存 ${res.updatedCount} 名学生的信息！`);
      modal.remove();
      if (onSaved) onSaved();
    });
  }

  document.body.appendChild(modal);
  renderModal();
}

// 完整恢复原 P4 文件里的学生操作面板（+50/-50 + 自定义积分、+50/-50 + 自定义 EXP、饱腹值 +50/-50、一键复活）
function openTeacherScoreModal(student, onUpdated, showToast) {
  const modal = document.createElement('div');
  modal.className = 'modal-backdrop';
  const pets = window.PET_IMAGE_DATABASE || [];
  const isDead = student.petTypeId && (student.hp ?? 100) <= 0;

  function syncCodex() {
    if (!student.petTypeId) return;
    student.codex = student.codex || {};
    student.codex[student.petTypeId] = student.codex[student.petTypeId] || [];
    const stg = getPetStageIndex(student.exp || 0);
    for (let i = 0; i <= stg; i++) {
      if (!student.codex[student.petTypeId].includes(i)) student.codex[student.petTypeId].push(i);
    }
  }

  modal.innerHTML = `
    <div class="modal-dialog" style="max-width:480px;">
      <div class="modal-header">
        <div class="modal-title">${student.name} (💰积分: ${student.score || 0} | ⭐EXP: ${student.exp || 0})</div>
        <button class="btn btn-sm" id="btnCloseSm">✕</button>
      </div>

      ${isDead ? `
        <div style="margin-bottom:14px;">
          <button class="btn btn-red" id="btnRevivePet" style="width:100%;padding:12px;font-size:15px;">💖 老师特权：一键复活宠物（解除学生端全系统封锁）</button>
        </div>
      ` : ''}

      <div class="field-group">
        <label class="field-label">💰 积分调整：</label>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px;">
          <button class="btn btn-green" data-score="50">+50</button>
          <button class="btn btn-red" data-score="-50">-50</button>
        </div>
        <div style="display:flex;gap:8px;">
          <input class="input" type="number" id="customScoreInput" placeholder="自定义积分" min="1" style="flex:1;" />
          <button class="btn btn-green btn-sm" id="btnCustomScoreAdd">+ 增加</button>
          <button class="btn btn-red btn-sm" id="btnCustomScoreSub">- 减少</button>
        </div>
      </div>

      <div class="field-group">
        <label class="field-label">⭐ EXP 经验调整：</label>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px;">
          <button class="btn btn-purple" data-exp="50">+50 EXP</button>
          <button class="btn btn-red" data-exp="-50">-50 EXP</button>
        </div>
        <div style="display:flex;gap:8px;">
          <input class="input" type="number" id="customExpInput" placeholder="自定义经验" min="1" style="flex:1;" />
          <button class="btn btn-purple btn-sm" id="btnCustomExpAdd">+ 增加</button>
          <button class="btn btn-red btn-sm" id="btnCustomExpSub">- 减少</button>
        </div>
      </div>

      <div class="field-group">
        <label class="field-label">🍖 饱腹值调整（当前 ${student.fullness ?? 100}% ｜ HP ${student.hp ?? 100}）：</label>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
          <button class="btn btn-yellow" data-full="50">+50 饱腹</button>
          <button class="btn btn-orange" data-full="-50">-50 饱腹</button>
        </div>
      </div>

      <div class="field-group">
        <label class="field-label">🐾 选择/更换宝可梦（50 款真实名称）：</label>
        <div style="display:flex;gap:8px;">
          <select class="select" id="petPickerSelect">
            <option value="">-- 未领养 --</option>
            ${pets.map(p => `<option value="${p.id}" ${student.petTypeId === p.id ? 'selected' : ''}>${p.displayName}</option>`).join('')}
          </select>
          <button class="btn btn-primary" id="btnSetPet">应用</button>
        </div>
      </div>

      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px;">
        <button class="btn" id="btnDoneSm">关闭</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);
  const close = () => modal.remove();
  modal.querySelector('#btnCloseSm').addEventListener('click', close);
  modal.querySelector('#btnDoneSm').addEventListener('click', close);

  const applyScore = (delta) => {
    student.score = (student.score || 0) + delta;
    persistAll();
    showToast(`${delta > 0 ? '🎉 积分' : '⚠️ 积分'} ${delta > 0 ? '+' + delta : delta}（${student.name} 当前 ${student.score} 分）`);
    close();
    onUpdated();
  };

  const applyExp = (delta) => {
    student.exp = Math.max(0, (student.exp || 0) + delta);
    syncCodex();
    persistAll();
    showToast(`⭐ EXP ${delta > 0 ? '+' + delta : delta}（当前 ${student.exp}）`);
    close();
    onUpdated();
  };

  modal.querySelectorAll('[data-score]').forEach(b => b.addEventListener('click', () => applyScore(parseInt(b.dataset.score, 10))));
  modal.querySelector('#btnCustomScoreAdd').addEventListener('click', () => {
    const v = parseInt(modal.querySelector('#customScoreInput').value, 10);
    if (v > 0) applyScore(v);
  });
  modal.querySelector('#btnCustomScoreSub').addEventListener('click', () => {
    const v = parseInt(modal.querySelector('#customScoreInput').value, 10);
    if (v > 0) applyScore(-v);
  });

  modal.querySelectorAll('[data-exp]').forEach(b => b.addEventListener('click', () => applyExp(parseInt(b.dataset.exp, 10))));
  modal.querySelector('#btnCustomExpAdd').addEventListener('click', () => {
    const v = parseInt(modal.querySelector('#customExpInput').value, 10);
    if (v > 0) applyExp(v);
  });
  modal.querySelector('#btnCustomExpSub').addEventListener('click', () => {
    const v = parseInt(modal.querySelector('#customExpInput').value, 10);
    if (v > 0) applyExp(-v);
  });

  modal.querySelectorAll('[data-full]').forEach(b => b.addEventListener('click', () => {
    const d = parseInt(b.dataset.full, 10);
    student.fullness = Math.max(0, Math.min(100, (student.fullness ?? 100) + d));
    persistAll();
    showToast(`🍖 饱腹值已调整为 ${student.fullness}%`);
    close();
    onUpdated();
  }));

  const reviveBtn = modal.querySelector('#btnRevivePet');
  if (reviveBtn) {
    reviveBtn.addEventListener('click', () => {
      student.hp = 100;
      student.fullness = 100;
      persistAll();
      showToast(`💖 已成功复活【${student.name}】的宠物！学生端功能已恢复正常！`);
      close();
      onUpdated();
    });
  }

  modal.querySelector('#btnSetPet').addEventListener('click', () => {
    const newPetId = modal.querySelector('#petPickerSelect').value || null;
    student.petTypeId = newPetId;
    if (newPetId) {
      student.codex = student.codex || {};
      student.codex[newPetId] = student.codex[newPetId] || [0];
      if (!student.showcasePetId) {
        student.showcasePetId = newPetId;
        student.showcaseStage = getPetStageIndex(student.exp || 0);
      }
    }
    persistAll();
    showToast(`🐾 已更新 ${student.name} 的宝可梦！`);
    close();
    onUpdated();
  });
}

// ==================== 学生端「主页」：纯宠物养成舞台（无推荐游戏、无动态表） ====================
export function renderStudentHome(container, user, { onNavigate, onRefreshShell, showToast }) {
  const s = getState();
  const db = s.classroomDatabase;
  const clsStudents = db[user.classId] || [];
  const me = clsStudents.find(st => st.uid === user.uid || st.name === user.name) || {
    name: user.name, score: 0, exp: 0, hp: 100, fullness: 100, petTypeId: 'pet1', codex: { pet1: [0, 1, 2, 3] }, inventory: {}
  };

  const petsDB = window.PET_IMAGE_DATABASE || [];
  const showcasePetId = me.showcasePetId || me.petTypeId || Object.keys(me.codex || {})[0] || null;
  const showcasePetObj = petsDB.find(p => p.id === showcasePetId);
  const ownedStages = Array.isArray(me.codex?.[showcasePetId]) && me.codex[showcasePetId].length
    ? me.codex[showcasePetId]
    : [getPetStageIndex(me.exp || 0)];
  const showcaseStage = (typeof me.showcaseStage === 'number' && ownedStages.includes(me.showcaseStage))
    ? me.showcaseStage
    : Math.max(...ownedStages);
  const heroImg = showcasePetObj ? showcasePetObj.stages[showcaseStage] : '';
  const petNameText = showcasePetObj ? (showcaseStage === 3 ? showcasePetObj.finalName : showcasePetObj.name) : '未领养宠物';

  const hpVal = Math.max(0, Math.min(100, me.hp ?? 100));
  const fullVal = Math.max(0, Math.min(100, me.fullness ?? 100));
  const inv = me.inventory || {};

  const todayStr = getTodayStr();
  const stuStats = s.gameStats?.[user.uid] || {};
  const completedTasksMap = stuStats.completedTasks || {};
  const dailyTaskStates = STUDENT_DAILY_TASKS.map(t => {
    const key = `${todayStr}:${t.id}`;
    const done = t.id === 'daily_login'
      ? Boolean(stuStats.dailyActiveDates?.[todayStr] || completedTasksMap[key])
      : Boolean(completedTasksMap[key]);
    return { ...t, done };
  });
  const doneTaskCount = dailyTaskStates.filter(t => t.done).length;

  container.innerHTML = `
    <div class="pet-home-grid">
      <!-- 左侧：宠物展示舞台 -->
      <section class="pet-stage-panel">
        <div style="width:100%;display:flex;justify-content:space-between;align-items:center;z-index:3;">
          <span class="mini-tag both" style="font-size:12.5px;padding:4px 12px;">${getPetStageText(showcaseStage)}</span>
          <button class="btn btn-primary btn-sm" id="btnHomeSwitchPet">🔄 更换展示宠物</button>
        </div>

        <div class="pet-stage-glow"></div>
        <div style="flex:1;display:flex;align-items:center;justify-content:center;width:100%;">
          ${heroImg
            ? `<img class="pet-hero-figure" src="${heroImg}" alt="${petNameText}" />`
            : `<div style="font-size:110px;position:relative;z-index:2;">🥚</div>`}
        </div>

        <div style="text-align:center;z-index:3;width:100%;">
          <div style="font-size:26px;font-weight:900;color:#EEF2FF;">${petNameText}</div>
          <div style="font-size:13px;color:#8E9AC2;font-weight:700;margin-top:2px;">${showcasePetObj ? showcasePetObj.displayName : '等待领养'}</div>
          <div style="display:flex;gap:10px;justify-content:center;margin-top:16px;flex-wrap:wrap;">
            <button class="btn btn-green" id="btnHomeFeed">🍖 喂食宠物</button>
            <button class="btn btn-yellow" id="btnHomeBuyFood">🛒 购买食物</button>
          </div>
        </div>
      </section>

      <!-- 右侧：状态、积分经验与个人背包 -->
      <section class="pet-status-panel">
        <div class="panel-card" style="margin-bottom:0;">
          <div class="kpi-grid" style="margin-bottom:16px;">
            <div class="kpi-card">
              <div class="kpi-label">💰 我的积分数量</div>
              <div class="kpi-value" style="color:#F5B841;">${(me.score || 0).toLocaleString()}</div>
            </div>
            <div class="kpi-card">
              <div class="kpi-label">⭐ 我的经验值数量</div>
              <div class="kpi-value" style="color:#2CC8F2;">${(me.exp || 0).toLocaleString()}</div>
            </div>
          </div>

          <div class="stat-bar-group">
            <div>
              <div class="stat-bar-label">
                <span>❤️ 宠物生命值 (HP)</span>
                <span style="color:#FF8E72;">${hpVal} / 100</span>
              </div>
              <div class="stat-bar-track"><div class="stat-bar-fill hp" style="width:${hpVal}%;"></div></div>
            </div>

            <div>
              <div class="stat-bar-label">
                <span>🍗 宠物饥饿 / 饱腹值</span>
                <span style="color:#5EE0A8;">${fullVal} / 100</span>
              </div>
              <div class="stat-bar-track"><div class="stat-bar-fill fullness" style="width:${fullVal}%;"></div></div>
            </div>
          </div>
        </div>

        <div class="panel-card" style="margin-bottom:0;flex:1;">
          <div class="panel-header" style="margin-bottom:12px;">
            <div class="panel-badge-title">🎒 我的背包</div>
            <span style="font-size:12px;color:var(--text-muted);font-weight:700;">点击食物可直接喂食宠物</span>
          </div>

          <div class="bag-items-grid" id="homeBagGrid">
            ${FOOD_ITEMS.map(f => `
              <div class="bag-item-card">
                <div style="font-size:30px;">${f.icon}</div>
                <div style="font-size:13px;font-weight:900;">${f.name}</div>
                <div style="font-size:11.5px;color:#8E9AC2;">${f.desc}</div>
                <div style="font-size:14px;font-weight:900;color:#F5B841;margin:2px 0;">× ${inv[f.key] || 0}</div>
                <button class="btn btn-sm ${(inv[f.key] || 0) > 0 ? 'btn-green' : ''}" style="width:100%;" data-feed="${f.key}" ${(inv[f.key] || 0) > 0 ? '' : 'disabled'}>喂食</button>
              </div>
            `).join('')}
            <div class="bag-item-card">
              <div style="font-size:30px;">🎟️</div>
              <div style="font-size:13px;font-weight:900;">零食兑换券</div>
              <div style="font-size:11.5px;color:#8E9AC2;">线下兑换奖励</div>
              <div style="font-size:14px;font-weight:900;color:#2CC8F2;margin:2px 0;">× ${inv.snackVoucher || 0}</div>
            </div>
            <div class="bag-item-card">
              <div style="font-size:30px;">🎮</div>
              <div style="font-size:13px;font-weight:900;">游戏加时卡</div>
              <div style="font-size:11.5px;color:#8E9AC2;">课堂特权道具</div>
              <div style="font-size:14px;font-weight:900;color:#A259FF;margin:2px 0;">× ${inv.gameCard || 0}</div>
            </div>
          </div>
        </div>

        <div class="panel-card" style="margin-bottom:0;">
          <div class="panel-header" style="margin-bottom:10px;">
            <div class="panel-badge-title">📋 今日学习任务（${doneTaskCount} / ${dailyTaskStates.length}）</div>
            <span style="font-size:12px;color:var(--text-muted);font-weight:700;">完成自动同步老师看板</span>
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px;">
            ${dailyTaskStates.map(t => `
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 12px;border-radius:14px;background:rgba(255,255,255,0.04);border:1.5px solid ${t.done ? 'rgba(94,224,168,0.45)' : 'rgba(255,255,255,0.1)'};">
                <div style="min-width:0;">
                  <div style="font-size:13px;font-weight:900;color:${t.done ? '#5EE0A8' : '#EEF2FF'};">${t.icon} ${t.title}</div>
                  <div style="font-size:11px;color:#8E9AC2;margin-top:2px;">${t.desc}</div>
                </div>
                ${t.done
                  ? `<span class="mini-tag both" style="white-space:nowrap;">✓ 已完成</span>`
                  : (t.auto
                    ? `<span class="mini-tag" style="white-space:nowrap;opacity:0.75;">进行中</span>`
                    : `<button class="btn btn-sm btn-green" data-complete-task="${t.id}" data-task-title="${t.title}" style="white-space:nowrap;">打卡</button>`)}
              </div>
            `).join('')}
          </div>
        </div>
      </section>
    </div>
  `;

  container.querySelector('#btnHomeSwitchPet').addEventListener('click', () => onNavigate('stu_codex'));

  container.querySelector('#btnHomeFeed').addEventListener('click', () => {
    const avail = FOOD_ITEMS.find(f => (inv[f.key] || 0) > 0);
    if (!avail) {
      showToast('🎒 背包里没有食物啦，请先点击「🛒 购买食物」！');
      return openBuyFoodModal(me, user, () => { if (onRefreshShell) onRefreshShell(); }, showToast);
    }
    const res = studentFeedPet(user.uid, avail.key);
    if (res.ok) {
      showToast(`🍖 ${res.msg}`);
      if (onRefreshShell) onRefreshShell();
    } else showToast('⚠️ ' + res.error);
  });

  container.querySelector('#btnHomeBuyFood').addEventListener('click', () => {
    openBuyFoodModal(me, user, () => { if (onRefreshShell) onRefreshShell(); }, showToast);
  });

  container.querySelectorAll('[data-feed]').forEach(btn => {
    btn.addEventListener('click', () => {
      const res = studentFeedPet(user.uid, btn.dataset.feed);
      if (res.ok) {
        showToast(`🍖 ${res.msg}`);
        if (onRefreshShell) onRefreshShell();
      } else showToast('⚠️ ' + res.error);
    });
  });

  container.querySelectorAll('[data-complete-task]').forEach(btn => {
    btn.addEventListener('click', () => {
      const res = recordStudentTaskComplete(user.uid, btn.dataset.completeTask, btn.dataset.taskTitle);
      if (res.ok) {
        showToast(res.msg);
        if (onRefreshShell) onRefreshShell();
      } else {
        showToast('ℹ️ ' + res.msg);
      }
    });
  });
}

function openBuyFoodModal(me, user, onBought, showToast) {
  const modal = document.createElement('div');
  modal.className = 'modal-backdrop';
  modal.innerHTML = `
    <div class="modal-dialog" style="max-width:520px;">
      <div class="modal-header">
        <div class="modal-title">🛒 购买宠物食物（当前积分：${me.score || 0} 分）</div>
        <button class="btn btn-sm" id="btnCloseBuy">✕</button>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
        ${FOOD_ITEMS.map(f => `
          <div class="bag-item-card" style="padding:14px;">
            <div style="font-size:36px;">${f.icon}</div>
            <div style="font-size:15px;font-weight:900;">${f.name}</div>
            <div style="font-size:12px;color:#8E9AC2;">${f.desc}</div>
            <div style="font-size:15px;font-weight:900;color:#F5B841;margin:4px 0;">💰 ${f.price} 积分</div>
            <button class="btn btn-sm btn-yellow" style="width:100%;" data-buy="${f.key}">立即购买</button>
          </div>
        `).join('')}
      </div>
    </div>
  `;
  document.body.appendChild(modal);
  modal.addEventListener('click', (e) => { if (e.target === modal) modal.remove(); });
  modal.querySelector('#btnCloseBuy').addEventListener('click', () => modal.remove());
  modal.querySelectorAll('[data-buy]').forEach(btn => {
    btn.addEventListener('click', () => {
      const res = studentBuyFood(user.uid, btn.dataset.buy);
      if (!res.ok) return showToast('⚠️ ' + res.error);
      showToast('🎉 ' + res.msg);
      modal.remove();
      if (onBought) onBought();
    });
  });
}

// ==================== 学生端「图鉴」：一行 4 格对应一只宝可梦的 4 个形态，未解锁显示神秘剪影 ====================
let codexFilterMode = 'owned';

export function renderStudentCodexPage(container, user, { onShowcaseChanged, showToast }) {
  const s = getState();
  const clsStudents = s.classroomDatabase[user.classId] || [];
  const me = clsStudents.find(st => st.uid === user.uid || st.name === user.name);
  if (!me) {
    container.innerHTML = `<div class="panel-card">未找到学生档案</div>`;
    return;
  }

  const petsDB = window.PET_IMAGE_DATABASE || [];
  const getOwnedStages = (petId) => {
    const arr = Array.isArray(me.codex?.[petId]) ? [...me.codex[petId]] : [];
    if (me.petTypeId === petId) {
      const curStg = getPetStageIndex(me.exp || 0);
      for (let i = 0; i <= curStg; i++) if (!arr.includes(i)) arr.push(i);
    }
    return arr.sort((a, b) => a - b);
  };

  const ownedList = petsDB.filter(p => getOwnedStages(p.id).length > 0);
  const displayList = codexFilterMode === 'owned' ? ownedList : petsDB;
  const currentShowcaseId = me.showcasePetId || me.petTypeId;
  const stageTitles = ['阶段 1 · 精灵蛋', '阶段 2 · 初阶形态', '阶段 3 · 进阶形态', '阶段 4 · 终极进化'];

  container.innerHTML = `
    <div class="panel-card">
      <div class="panel-header">
        <div class="panel-badge-title">🐾 宝可梦图鉴（已拥有 ${ownedList.length} / ${petsDB.length} 只 · 一行四形态）</div>
        <div class="filter-bar" style="margin-bottom:0;">
          <button class="chip ${codexFilterMode === 'owned' ? 'active' : ''}" id="tabOwnedPets">✨ 我拥有的宝可梦 (${ownedList.length})</button>
          <button class="chip ${codexFilterMode === 'all' ? 'active' : ''}" id="tabAllPets">📖 全部 50 只图鉴</button>
        </div>
      </div>

      <div class="codex-rows-list" id="codexRowsBox">
        ${displayList.length === 0 ? `<div style="text-align:center;padding:48px;color:var(--text-muted);font-weight:800;">你还没有解锁宠物，快去课堂赚取积分领养吧！</div>` : ''}
      </div>
    </div>
  `;

  container.querySelector('#tabOwnedPets').addEventListener('click', () => { codexFilterMode = 'owned'; renderStudentCodexPage(container, user, { onShowcaseChanged, showToast }); });
  container.querySelector('#tabAllPets').addEventListener('click', () => { codexFilterMode = 'all'; renderStudentCodexPage(container, user, { onShowcaseChanged, showToast }); });

  const box = container.querySelector('#codexRowsBox');
  displayList.forEach(pet => {
    const ownedStages = getOwnedStages(pet.id);
    const hasAny = ownedStages.length > 0;
    const row = document.createElement('div');
    row.className = 'codex-row-card';

    row.innerHTML = `
      <div class="codex-row-head">
        <div style="font-size:16px;font-weight:900;color:${hasAny ? '#EEF2FF' : '#7C88B0'};">
          ${hasAny ? `🐾 ${pet.displayName}` : `❓ 神秘宝可梦（尚未解锁）`}
        </div>
        <span class="mini-tag ${hasAny ? 'student' : ''}">已解锁 ${ownedStages.length} / 4 形态</span>
      </div>
      <div class="codex-4-grid">
        ${[0, 1, 2, 3].map(st => {
          const unlocked = ownedStages.includes(st);
          const isShowcase = unlocked && currentShowcaseId === pet.id && (me.showcaseStage ?? ownedStages[ownedStages.length - 1]) === st;
          return `
            <div class="codex-stage-cell ${isShowcase ? 'is-showcase' : ''}">
              <div style="font-size:11.5px;font-weight:800;color:#8E9AC2;">${stageTitles[st]}</div>
              <img src="${pet.stages[st]}" loading="lazy" decoding="async" alt="${unlocked ? pet.name : '未解锁剪影'}" class="${unlocked ? '' : 'silhouette'}" />
              ${unlocked ? `
                <button class="btn btn-sm ${isShowcase ? 'btn-green' : 'btn-yellow'}" style="width:100%;" data-pid="${pet.id}" data-st="${st}">
                  ${isShowcase ? '✅ 展示中' : '⭐ 设为展示'}
                </button>
              ` : `<div style="font-size:11.5px;color:#6E7A9E;font-weight:800;">🔒 剪影未解锁</div>`}
            </div>
          `;
        }).join('')}
      </div>
    `;

    row.querySelectorAll('[data-pid]').forEach(btn => {
      btn.addEventListener('click', () => {
        const st = parseInt(btn.dataset.st, 10);
        setStudentShowcasePet(user.uid, pet.id, st);
        me.showcasePetId = pet.id;
        me.showcaseStage = st;
        if (showToast) showToast(`⭐ 已将【${st === 3 ? pet.finalName : pet.name} · ${stageTitles[st]}】设为主页展示宠物！`);
        if (onShowcaseChanged) onShowcaseChanged();
      });
    });

    box.appendChild(row);
  });
}

// ==================== 学生端「排行」：右侧主区域直接展示（不再弹窗） ====================
export function renderStudentRankPage(container, user) {
  const s = getState();
  const clsStudents = s.classroomDatabase[user.classId] || [];
  const clsInfo = s.classroomDatabase.classesList.find(c => c.id === user.classId);
  const ranked = [...clsStudents].sort((a, b) => (b.score || 0) - (a.score || 0));
  const petsDB = window.PET_IMAGE_DATABASE || [];

  container.innerHTML = `
    <div class="panel-card">
      <div class="panel-header">
        <div class="panel-badge-title">🏆 ${clsInfo?.name || '本班'}荣誉排行榜</div>
        <span class="mini-tag both">共 ${ranked.length} 位同学</span>
      </div>
      <div class="table-wrap">
        <table class="gp-feed-table">
          <thead>
            <tr><th>排名</th><th>同学</th><th>年级</th><th>展示伙伴</th><th>图鉴数</th><th>总积分</th></tr>
          </thead>
          <tbody>
            ${ranked.map((st, idx) => {
              const pObj = petsDB.find(p => p.id === (st.showcasePetId || st.petTypeId));
              const stg = st.showcaseStage ?? getPetStageIndex(st.exp || 0);
              const ownedN = Object.keys(st.codex || {}).filter(k => Array.isArray(st.codex[k]) && st.codex[k].length > 0).length;
              return `
                <tr class="${st.uid === user.uid ? 'highlight' : ''}">
                  <td>${idx === 0 ? '🥇 #1' : idx === 1 ? '🥈 #2' : idx === 2 ? '🥉 #3' : '#' + (idx + 1)}</td>
                  <td><b>${st.name}</b> ${st.uid === user.uid ? '<span class="mini-tag both" style="margin-left:6px;">我</span>' : ''}</td>
                  <td>${getGradeShort(st.grade || user.grade)}</td>
                  <td>${pObj ? `${stg === 3 ? pObj.finalName : pObj.name} (${getPetStageText(stg)})` : '未领养'}</td>
                  <td>${ownedN} 只</td>
                  <td class="gp-stat-cyan">${(st.score || 0).toLocaleString()} 分</td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}
