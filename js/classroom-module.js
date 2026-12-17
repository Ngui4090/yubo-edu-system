// 班级与宠物核心模块：
// - 老师端「班级与积分」：只展示班级、分数、宝可梦（含批量修改学生信息）
// - 学生端「主页」：纯宠物养成主页（展示宠物/HP/饥饿值/积分/经验/喂食/买食物/换展示/背包）
// - 学生端「图鉴」&「排行」：直接在右侧主区域展示（不再弹窗）
import { GRADES, getPetStageIndex, getPetStageText, getGradeShort, getTodayStr, formatDuration } from './config.js';
import {
  renderPokemonHoloCard,
  bindHoloCardInteractions,
  openPokemonCardInspectModal
} from './pokemon-card.js';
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
  ensureTodayRankBaseline,
  getDailyTaskStatuses,
  claimDailyTask,
  getLeaderboardEntries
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
      src="page_score.html?v=3"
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
  const myLv = Math.floor((me.exp || 0) / 50) + 1;
  const inv = me.inventory || {};

  container.innerHTML = `
    <div class="pet-home-grid">
      <!-- 左侧：3D 宝可梦光闪卡展示舞台 -->
      <section class="pet-stage-panel">
        <div style="width:100%;display:flex;justify-content:space-between;align-items:center;z-index:3;">
          <span class="mini-tag both" style="font-size:12.5px;padding:4px 12px;">${getPetStageText(showcaseStage)}</span>
          <button class="btn btn-primary btn-sm" id="btnHomeSwitchPet">🔄 更换展示宠物</button>
        </div>

        <div class="pet-stage-glow"></div>
        <div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;width:100%;z-index:3;">
          ${renderPokemonHoloCard({
            petObj: showcasePetObj,
            stage: showcaseStage,
            unlocked: Boolean(showcasePetObj),
            hp: hpVal,
            lv: myLv,
            size: 'hero',
            isShowcase: true,
            interactive: true
          })}
          <div style="font-size:11.5px;color:#8E9AC2;font-weight:700;margin-top:4px;">✨ 移动鼠标倾斜赏卡 · 点击卡牌可 3D 大图鉴赏</div>
        </div>

        <div style="text-align:center;z-index:3;width:100%;">
          <div style="display:flex;gap:10px;justify-content:center;margin-top:8px;flex-wrap:wrap;">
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
            <span style="font-size:12px;color:var(--text-muted);font-weight:700;">直接点击任意食物卡片即可立即喂食宠物</span>
          </div>

          <div class="bag-items-grid" id="homeBagGrid">
            ${FOOD_ITEMS.map(f => {
              const cnt = inv[f.key] || 0;
              return `
                <div class="bag-item-card ${cnt > 0 ? 'feedable' : 'empty'}" data-feed-card="${f.key}" title="${cnt > 0 ? `点击立即喂食【${f.name}】` : `暂无【${f.name}】，请先购买`}">
                  <div style="font-size:34px;">${f.icon}</div>
                  <div style="font-size:14px;font-weight:900;">${f.name}</div>
                  <div style="font-size:11.5px;color:#8E9AC2;">${f.desc}</div>
                  <div style="font-size:15px;font-weight:900;color:${cnt > 0 ? '#F5B841' : '#647094'};margin:4px 0;">× ${cnt}</div>
                  <span class="bag-feed-pill ${cnt > 0 ? 'ready' : ''}">${cnt > 0 ? '🍖 点击喂食' : '暂无库存'}</span>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      </section>
    </div>
  `;

  container.querySelector('#btnHomeSwitchPet').addEventListener('click', () => onNavigate('stu_codex'));

  bindHoloCardInteractions(container);
  const heroCard = container.querySelector('.poke-tcg-card.size-hero');
  if (heroCard && showcasePetObj) {
    heroCard.addEventListener('click', () => {
      openPokemonCardInspectModal({
        petObj: showcasePetObj,
        stage: showcaseStage,
        unlocked: true,
        hp: hpVal,
        lv: myLv,
        isShowcase: true
      });
    });
  }

  container.querySelector('#btnHomeBuyFood').addEventListener('click', () => {
    openBuyFoodModal(me, user, () => { if (onRefreshShell) onRefreshShell(); }, showToast);
  });

  container.querySelectorAll('[data-feed-card]').forEach(card => {
    card.addEventListener('click', () => {
      const key = card.dataset.feedCard;
      const cnt = inv[key] || 0;
      if (cnt <= 0) {
        const def = FOOD_ITEMS.find(f => f.key === key);
        showToast(`🎒 背包里没有【${def?.name || '该食物'}】，请先点击「🛒 购买食物」！`);
        return;
      }
      const res = studentFeedPet(user.uid, key);
      if (res.ok) {
        showToast(`🍖 ${res.msg}`);
        if (onRefreshShell) onRefreshShell();
      } else {
        showToast('⚠️ ' + res.error);
      }
    });
  });
}

// ==================== 学生端「打卡任务」独立页面 ====================
export function renderStudentTasksPage(container, user, { onRefreshShell, showToast }) {
  ensureTodayRankBaseline(user.uid);
  const s = getState();
  const me = (s.classroomDatabase[user.classId] || []).find(st => st.uid === user.uid || st.name === user.name);
  const statuses = getDailyTaskStatuses(user.uid);
  const claimedCount = statuses.filter(t => t.claimed).length;
  const totalReward = statuses.reduce((sum, t) => sum + t.points, 0);
  const earnedReward = statuses.filter(t => t.claimed).reduce((sum, t) => sum + t.points, 0);

  container.innerHTML = `
    <div class="panel-card">
      <div class="panel-header">
        <div>
          <div class="panel-badge-title">📋 每日打卡任务（${claimedCount} / ${statuses.length}）</div>
          <div style="font-size:12.5px;color:#8E9AC2;font-weight:700;margin-top:4px;">完成对应学习行动后，点击下方「完成」按钮打勾并立即领取积分奖励！</div>
        </div>
        <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
          <span class="mini-tag both" style="font-size:13px;padding:6px 12px;">💰 今日已领：${earnedReward} / ${totalReward} 分</span>
          <span class="mini-tag student" style="font-size:13px;padding:6px 12px;">当前总积分：${(me?.score || 0).toLocaleString()} 分</span>
        </div>
      </div>

      <div class="task-list-grid">
        ${statuses.map(t => `
          <div class="task-row-card ${t.claimed ? 'is-claimed' : (t.canClaim ? 'is-ready' : '')}">
            <div class="task-row-left">
              <div class="task-icon-box">${t.claimed ? '✅' : t.icon}</div>
              <div style="min-width:0;">
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                  <span style="font-size:16px;font-weight:900;color:${t.claimed ? '#5EE0A8' : '#EEF2FF'};">${t.title}</span>
                  <span class="task-points-pill">+${t.points} 积分</span>
                </div>
                <div style="font-size:12.5px;color:#9AA6CC;margin-top:4px;">${t.desc}</div>
                <div style="font-size:12px;color:${t.claimed ? '#5EE0A8' : (t.ready ? '#F5B841' : '#7C88B0')};font-weight:800;margin-top:4px;">
                  ${t.claimed ? '✓ 今日奖励已领取' : `当前进度：${t.progressText}`}
                </div>
              </div>
            </div>
            <div class="task-row-right">
              ${t.claimed
                ? `<span class="task-done-badge">✔ 已完成</span>`
                : (t.canClaim
                  ? `<button class="btn btn-green task-claim-btn" data-claim-task="${t.id}">✓ 完成 (+${t.points}分)</button>`
                  : `<button class="btn task-locked-btn" disabled>未达成</button>`)}
            </div>
          </div>
        `).join('')}
      </div>
    </div>
  `;

  container.querySelectorAll('[data-claim-task]').forEach(btn => {
    btn.addEventListener('click', () => {
      const res = claimDailyTask(user.uid, btn.dataset.claimTask);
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
  const myLv = Math.floor((me.exp || 0) / 50) + 1;
  const myHp = Math.max(0, Math.min(100, me.hp ?? 100));

  displayList.forEach(pet => {
    const ownedStages = getOwnedStages(pet.id);
    const hasAny = ownedStages.length > 0;
    const row = document.createElement('div');
    row.className = 'codex-row-card';

    row.innerHTML = `
      <div class="codex-row-head">
        <div style="font-size:16px;font-weight:900;color:${hasAny ? '#EEF2FF' : '#7C88B0'};">
          ${hasAny ? `${pet.typeTheme?.icon || '🐾'} ${pet.displayName}` : `❓ 神秘宝可梦（尚未解锁）`}
        </div>
        <div style="display:flex;align-items:center;gap:8px;">
          ${hasAny ? `<span class="mini-tag" style="color:${pet.typeTheme?.accent || '#94A3B8'};">${pet.typeTheme?.label || ''}</span>` : ''}
          <span class="mini-tag ${hasAny ? 'student' : ''}">已解锁 ${ownedStages.length} / 4 形态</span>
        </div>
      </div>
      <div class="codex-4-grid">
        ${[0, 1, 2, 3].map(st => {
          const unlocked = ownedStages.includes(st);
          const isShowcase = unlocked && currentShowcaseId === pet.id && (me.showcaseStage ?? ownedStages[ownedStages.length - 1]) === st;
          return `
            <div class="codex-card-cell ${isShowcase ? 'is-showcase' : ''}">
              ${renderPokemonHoloCard({
                petObj: pet,
                stage: st,
                unlocked,
                hp: myHp,
                lv: myLv,
                size: 'codex',
                isShowcase,
                interactive: unlocked
              })}
              ${unlocked ? `
                <button class="btn btn-sm ${isShowcase ? 'btn-green' : 'btn-yellow'}" style="width:100%;" data-pid="${pet.id}" data-st="${st}">
                  ${isShowcase ? '✅ 展示中' : '⭐ 设为展示'}
                </button>
              ` : `<div style="font-size:11.5px;color:#6E7A9E;font-weight:800;padding:4px 0;">🔒 剪影未解锁</div>`}
            </div>
          `;
        }).join('')}
      </div>
    `;

    row.querySelectorAll('.poke-tcg-card.size-codex').forEach(cardEl => {
      cardEl.addEventListener('click', () => {
        const st = parseInt(cardEl.dataset.cardStage, 10);
        const unlocked = cardEl.dataset.cardUnlocked === '1';
        if (!unlocked) {
          if (showToast) showToast('🔒 该形态尚未解锁，继续积累课堂积分与经验即可进化解锁！');
          return;
        }
        const isShowcase = currentShowcaseId === pet.id && (me.showcaseStage ?? ownedStages[ownedStages.length - 1]) === st;
        openPokemonCardInspectModal({
          petObj: pet,
          stage: st,
          unlocked: true,
          hp: myHp,
          lv: myLv,
          isShowcase,
          onSetShowcase: () => {
            setStudentShowcasePet(user.uid, pet.id, st);
            me.showcasePetId = pet.id;
            me.showcaseStage = st;
            if (showToast) showToast(`⭐ 已将【${st === 3 ? pet.finalName : pet.name} · ${stageTitles[st]}】设为主页展示宠物！`);
            if (onShowcaseChanged) onShowcaseChanged();
          }
        });
      });
    });

    row.querySelectorAll('[data-pid]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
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

  bindHoloCardInteractions(box, { maxTilt: 14 });
}

// ==================== 学生端「排行」：三大榜单（积分/宝可梦数量/游戏时长）× 当年级/全年级 ====================
let rankBoardType = 'score';   // 'score' | 'pets' | 'gametime'
let rankScopeMode = 'grade';   // 'grade' | 'all'

export function renderStudentRankPage(container, user) {
  const s = getState();
  const ranked = getLeaderboardEntries(s, {
    scope: rankScopeMode,
    board: rankBoardType,
    userGrade: user.grade,
    userClassId: user.classId
  });
  const petsDB = window.PET_IMAGE_DATABASE || [];
  const myIndex = ranked.findIndex(st => st.uid === user.uid);
  const myEntry = myIndex >= 0 ? ranked[myIndex] : null;

  const boardMeta = {
    score: { label: '💰 积分榜单', unit: '分' },
    pets: { label: '🐾 宝可梦数量榜单', unit: '只' },
    gametime: { label: '⏱️ 游戏时长榜单', unit: '' }
  };

  const formatMetric = (st) => {
    if (rankBoardType === 'pets') return `${st.ownedPets} 只`;
    if (rankBoardType === 'gametime') return formatDuration(st.totalGameSeconds || 0);
    return `${(st.score || 0).toLocaleString()} 分`;
  };

  container.innerHTML = `
    <div class="panel-card">
      <div class="panel-header" style="align-items:flex-start;">
        <div>
          <div class="panel-badge-title">🏆 ${rankScopeMode === 'grade' ? `${getGradeShort(user.grade)} 荣誉排行榜` : '全年级总荣誉排行榜'} · ${boardMeta[rankBoardType].label}</div>
          <div style="font-size:12.5px;color:#8E9AC2;font-weight:700;margin-top:4px;">
            共 ${ranked.length} 位同学上榜${myEntry ? ` ｜ 你的当前排名：<b style="color:#F5B841;">第 ${myIndex + 1} 名</b>（${formatMetric(myEntry)}）` : ''}
          </div>
        </div>
        <div class="rank-scope-switch">
          <button class="chip ${rankScopeMode === 'grade' ? 'active' : ''}" data-rank-scope="grade">🏫 当年级（${getGradeShort(user.grade)}）</button>
          <button class="chip ${rankScopeMode === 'all' ? 'active' : ''}" data-rank-scope="all">🌍 全年级总榜</button>
        </div>
      </div>

      <div class="filter-bar" style="margin-bottom:16px;">
        <button class="chip ${rankBoardType === 'score' ? 'active' : ''}" data-rank-board="score">💰 积分榜单</button>
        <button class="chip ${rankBoardType === 'pets' ? 'active' : ''}" data-rank-board="pets">🐾 宝可梦数量榜单</button>
        <button class="chip ${rankBoardType === 'gametime' ? 'active' : ''}" data-rank-board="gametime">⏱️ 游戏时长榜单</button>
      </div>

      <div class="rank-list">
        ${ranked.length === 0
          ? `<div style="text-align:center;padding:40px;color:#8E9AC2;font-weight:800;">暂无排行榜数据</div>`
          : ranked.map((st, idx) => {
              const pObj = petsDB.find(p => p.id === (st.showcasePetId || st.petTypeId));
              const stg = st.showcaseStage ?? getPetStageIndex(st.exp || 0);
              const isMe = st.uid === user.uid;
              const topClass = idx === 0 ? 'rank-1' : idx === 1 ? 'rank-2' : idx === 2 ? 'rank-3' : '';
              const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`;
              return `
                <div class="rank-row ${topClass} ${isMe ? 'is-me' : ''}">
                  <div class="rank-row-inner">
                    <div class="rank-pos ${topClass}">${medal}</div>
                    <div class="rank-main">
                      <div class="rank-name-line">
                        <span class="rank-name ${topClass}">${st.name}</span>
                        ${isMe ? '<span class="mini-tag both" style="margin-left:6px;">我</span>' : ''}
                      </div>
                      <div class="rank-sub-meta">
                        <span>${getGradeShort(st.grade)}</span>
                        <span>·</span>
                        <span>${pObj ? `${stg === 3 ? pObj.finalName : pObj.name}` : '未领养'}</span>
                        <span>·</span>
                        <span>🐾 ${st.ownedPets} 只</span>
                        <span>·</span>
                        <span>💰 ${(st.score || 0).toLocaleString()} 分</span>
                        <span>·</span>
                        <span>⏱️ ${formatDuration(st.totalGameSeconds || 0)}</span>
                      </div>
                    </div>
                    <div class="rank-metric ${topClass}">${formatMetric(st)}</div>
                  </div>
                </div>
              `;
            }).join('')}
      </div>
    </div>
  `;

  container.querySelectorAll('[data-rank-board]').forEach(btn => {
    btn.addEventListener('click', () => {
      rankBoardType = btn.dataset.rankBoard;
      renderStudentRankPage(container, user);
    });
  });

  container.querySelectorAll('[data-rank-scope]').forEach(btn => {
    btn.addEventListener('click', () => {
      rankScopeMode = btn.dataset.rankScope;
      renderStudentRankPage(container, user);
    });
  });
}
