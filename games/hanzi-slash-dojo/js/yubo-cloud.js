/**
 * 育博教育系统 · 学生专属准入 + 新加坡 Supabase 云端存档同步
 * - 严格限育博学生游玩（老师端或未登录访客拦截并引导前往学生端）
 * - 自动按学生身份隔离本地缓存与云端行（public.hanzi_dojo_players）
 * - 持久化：金币、12款刀光解锁/装备、9个道具等级(Lv.0-3)、17款背景解锁/装备、最高分、艾宾浩斯复习曲线
 * - 绝不触碰旧版 Firebase pokemon-classroom-2
 */
(function () {
  const SB_URL = 'https://miqqybmwkoojbqqdpzdv.supabase.co';
  const SB_KEY = 'sb_publishable_kep5-CAChp2ifjLnzy12Lg_xIAeD7cq';
  const TABLE = 'hanzi_dojo_players';
  const SESSION_KEY_STUDENT = 'PKM_PORTAL_SESSION_STUDENT_V2';
  const PLATFORM_STATE_KEY = 'PKM_LEARNING_PLATFORM_STATE_V2';

  function sbHeaders(extra) {
    return Object.assign({
      apikey: SB_KEY,
      Authorization: 'Bearer ' + SB_KEY,
      'Content-Type': 'application/json'
    }, extra || {});
  }

  function mapYuboGradeToDojo(raw) {
    const g = String(raw || '').trim().toUpperCase();
    if (!g) return null;
    if (/^(Y1|Y2|P1|P2|1|2)$/.test(g) || /一年级|二年级/.test(g)) return 'low';
    if (/^(Y3|Y4|P3|P4|3|4)$/.test(g) || /三年级|四年级/.test(g)) return 'mid';
    if (/^(Y5|Y6|P5|P6|F1|F2|F3|5|6)$/.test(g) || /五年级|六年级|初一|初二|初三|FORM/.test(g)) return 'high';
    return null;
  }

  function sanitizeKey(raw) {
    return String(raw || '').trim().replace(/\s+/g, '_').slice(0, 110);
  }

  function readParentPortalMode() {
    try {
      if (window.parent && window.parent !== window && window.parent.PORTAL_MODE) {
        return String(window.parent.PORTAL_MODE);
      }
    } catch (_) {}
    return '';
  }

  function resolveSessionStudentFromStorage() {
    try {
      const uid = sessionStorage.getItem(SESSION_KEY_STUDENT) || localStorage.getItem(SESSION_KEY_STUDENT) || '';
      if (!uid) return null;
      const rawState = localStorage.getItem(PLATFORM_STATE_KEY);
      if (rawState) {
        const st = JSON.parse(rawState);
        const u = st && st.users && st.users[uid];
        if (u && u.role === 'student' && u.name) {
          return { uid: u.uid, name: String(u.name).trim(), grade: String(u.grade || '').trim() };
        }
      }
      return { uid: String(uid).trim(), name: '', grade: '' };
    } catch (_) {
      return null;
    }
  }

  class YuboCloudSync {
    constructor() {
      this.allowed = false;
      this.blockReason = '';
      this.studentKey = '';
      this.studentUid = '';
      this.studentName = '';
      this.studentGrade = '';
      this.hydrated = false;
      this.dirty = false;
      this.saveTimer = null;
      this.bestScores = {};
      this.totalGames = 0;
      this.hydrateListeners = [];
      this.syncStatusEl = null;
      this.studentBadgeEl = null;

      this._resolveIdentity();
    }

    _resolveIdentity() {
      const params = new URLSearchParams(window.location.search);
      const roleParam = (params.get('yubo_role') || '').trim().toLowerCase();
      const parentMode = readParentPortalMode();

      if (roleParam === 'teacher' || parentMode === 'teacher') {
        this.allowed = false;
        this.blockReason = 'teacher';
        return;
      }

      const urlUid = (params.get('yubo_uid') || '').trim();
      const urlName = (params.get('yubo_student') || '').trim();
      const urlGrade = (params.get('yubo_grade') || '').trim();

      if (urlUid || urlName) {
        this.studentUid = urlUid;
        this.studentName = urlName || urlUid;
        this.studentGrade = urlGrade;
        this.studentKey = urlUid
          ? sanitizeKey(urlUid)
          : sanitizeKey('name:' + this.studentName.toLowerCase());
        this.allowed = true;
        return;
      }

      // 同源回退：若学生已登录育博系统（例如从新标签打开），自动识别当前学生会话
      const sess = resolveSessionStudentFromStorage();
      if (sess && sess.uid) {
        this.studentUid = sess.uid;
        this.studentName = sess.name || '';
        this.studentGrade = sess.grade || '';
        this.studentKey = sanitizeKey(sess.uid);
        this.allowed = true;
        return;
      }

      this.allowed = false;
      this.blockReason = 'guest';
    }

    isAllowed() {
      return this.allowed;
    }

    getStorageKey(prefix) {
      return this.studentKey ? `${prefix}_${this.studentKey}` : `${prefix}_guest`;
    }

    getRecommendedGrade() {
      return mapYuboGradeToDojo(this.studentGrade);
    }

    getBestScore(mode, grade) {
      const k = `${mode}_${grade}`;
      return Number(this.bestScores[k]) || 0;
    }

    saveBestScore(mode, grade, score) {
      const k = `${mode}_${grade}`;
      const prev = Number(this.bestScores[k]) || 0;
      const num = Math.max(0, Math.floor(Number(score) || 0));
      if (num > prev) {
        this.bestScores[k] = num;
        this._saveLocalMeta();
        this.notifyChange('score', false);
        return true;
      }
      return false;
    }

    recordGameFinished() {
      this.totalGames = (Number(this.totalGames) || 0) + 1;
      this._saveLocalMeta();
      this.notifyChange('round_end', true);
    }

    _loadLocalMeta() {
      try {
        const raw = localStorage.getItem(this.getStorageKey('hsd_meta_v2'));
        if (!raw) return;
        const obj = JSON.parse(raw);
        if (obj && typeof obj.bestScores === 'object') this.bestScores = obj.bestScores || {};
        if (obj && typeof obj.totalGames === 'number') this.totalGames = obj.totalGames || 0;
      } catch (_) {}
    }

    _saveLocalMeta() {
      try {
        localStorage.setItem(this.getStorageKey('hsd_meta_v2'), JSON.stringify({
          bestScores: this.bestScores,
          totalGames: this.totalGames
        }));
      } catch (_) {}
    }

    onHydrated(fn) {
      if (typeof fn !== 'function') return;
      this.hydrateListeners.push(fn);
      if (this.hydrated) fn();
    }

    _emitHydrated() {
      this.hydrateListeners.forEach((fn) => {
        try { fn(); } catch (_) {}
      });
    }

    _setSyncBadge(text) {
      if (this.studentBadgeEl && this.allowed) {
        const namePart = this.studentName ? `🎓 ${this.studentName}` : '🎓 学生账号';
        this.studentBadgeEl.textContent = text ? `${namePart} · ${text}` : namePart;
        this.studentBadgeEl.classList.remove('hidden');
      }
    }

    _showGateUI() {
      const gate = document.getElementById('studentGateOverlay');
      if (!gate) return;
      const titleEl = document.getElementById('studentGateTitle');
      const descEl = document.getElementById('studentGateDesc');
      const btnEl = document.getElementById('btnGoStudentLogin');
      if (this.blockReason === 'teacher') {
        if (titleEl) titleEl.textContent = '仅限学生端游玩';
        if (descEl) descEl.textContent = '《墨刃切字道场》已设为学生专属游戏，需由学生登录育博学生端后从「游戏大厅」进入，以便自动保存每位同学的金币、刀光、道具等级与复习记录。';
      } else {
        if (titleEl) titleEl.textContent = '请先登录育博学生账号';
        if (descEl) descEl.textContent = '本游戏仅限育博系统学生游玩。请使用你的学生账号登录育博学生端，从游戏大厅进入即可自动云端保存金币、刀光特效、道具等级与艾宾浩斯复习进度。';
      }
      if (btnEl) {
        btnEl.onclick = () => {
          const target = '/student';
          try {
            if (window.top && window.top !== window) window.top.location.href = target;
            else window.location.href = target;
          } catch (_) {
            window.location.href = target;
          }
        };
      }
      gate.classList.remove('hidden');
    }

    async boot() {
      this.studentBadgeEl = document.getElementById('studentCloudBadge');

      if (!this.allowed) {
        this._showGateUI();
        return;
      }

      this._loadLocalMeta();
      this._setSyncBadge('☁️ 同步中');

      // 如果只有 sessionStorage 里的 uid 而没有姓名，尝试查一次 yubo_students 核验是否为有效学生
      if (this.studentUid && !this.studentName) {
        try {
          const r = await fetch(
            `${SB_URL}/rest/v1/yubo_students?uid=eq.${encodeURIComponent(this.studentUid)}&select=uid,name,grade&limit=1`,
            { headers: sbHeaders() }
          );
          if (r.ok) {
            const rows = await r.json();
            if (Array.isArray(rows) && rows.length > 0) {
              this.studentName = String(rows[0].name || '').trim();
              this.studentGrade = String(rows[0].grade || '').trim();
            } else {
              // 无效 student uid，拦截
              this.allowed = false;
              this.blockReason = 'guest';
              this._showGateUI();
              return;
            }
          }
        } catch (_) {}
      }

      if (!this.studentName) this.studentName = this.studentUid || '育博学生';

      // 从 Supabase 加载该学生云端存档
      let foundCloud = false;
      try {
        const res = await fetch(
          `${SB_URL}/rest/v1/${TABLE}?student_key=eq.${encodeURIComponent(this.studentKey)}&select=*&limit=1`,
          { headers: sbHeaders() }
        );
        if (res.ok) {
          const rows = await res.json();
          if (Array.isArray(rows) && rows.length > 0) {
            foundCloud = true;
            this._applyCloudRow(rows[0]);
          }
        }
      } catch (_) {}

      this.hydrated = true;
      this._emitHydrated();
      this._setSyncBadge('☁️ 已同步');

      // 首次游玩该游戏的学生，立即在云端建档
      if (!foundCloud) {
        this.dirty = true;
        this.flushNow(false);
      }

      // 页面切换或关闭时保底同步
      window.addEventListener('pagehide', () => {
        if (this.dirty) this.flushNow(true);
      });
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden' && this.dirty) {
          this.flushNow(true);
        }
      });
    }

    _applyCloudRow(row) {
      if (!row) return;
      if (row.student_name && !this.studentName) this.studentName = row.student_name;
      if (row.grade && !this.studentGrade) this.studentGrade = row.grade;

      if (window.dojoShop && typeof window.dojoShop.hydrateFromCloud === 'function') {
        window.dojoShop.hydrateFromCloud({
          coins: typeof row.coins === 'number' ? row.coins : undefined,
          unlockedBlades: Array.isArray(row.unlocked_blades) ? row.unlocked_blades : undefined,
          equippedBlade: typeof row.equipped_blade === 'string' ? row.equipped_blade : undefined,
          propLevels: row.prop_levels && typeof row.prop_levels === 'object' ? row.prop_levels : undefined,
          unlockedBgs: Array.isArray(row.unlocked_bgs) ? row.unlocked_bgs : undefined,
          equippedBg: typeof row.equipped_bg === 'string' ? row.equipped_bg : undefined
        });
      }

      if (window.ebbinghaus && typeof window.ebbinghaus.hydrateFromCloud === 'function') {
        if (row.ebbinghaus_records && typeof row.ebbinghaus_records === 'object') {
          window.ebbinghaus.hydrateFromCloud(row.ebbinghaus_records);
        }
      }

      if (row.best_scores && typeof row.best_scores === 'object') {
        this.bestScores = Object.assign({}, this.bestScores, row.best_scores);
      }
      if (typeof row.total_games === 'number') {
        this.totalGames = Math.max(this.totalGames, row.total_games);
      }
      this._saveLocalMeta();
    }

    _buildCloudPayload() {
      const shop = window.dojoShop ? window.dojoShop.data : null;
      const eb = window.ebbinghaus && typeof window.ebbinghaus.exportForCloud === 'function'
        ? window.ebbinghaus.exportForCloud(400)
        : (window.ebbinghaus ? window.ebbinghaus.records : {});

      return {
        student_key: this.studentKey,
        student_uid: this.studentUid || '',
        student_name: this.studentName || '育博学生',
        grade: this.studentGrade || '',
        coins: shop ? Math.max(0, Math.floor(Number(shop.coins) || 0)) : 60,
        unlocked_blades: shop && Array.isArray(shop.unlockedBlades) ? shop.unlockedBlades : ['ink'],
        equipped_blade: shop && shop.equippedBlade ? shop.equippedBlade : 'ink',
        prop_levels: shop && shop.propLevels ? shop.propLevels : { fever: 1, frost: 1 },
        unlocked_bgs: shop && Array.isArray(shop.unlockedBgs) ? shop.unlockedBgs : ['bg_dojo'],
        equipped_bg: shop && shop.equippedBg ? shop.equippedBg : 'bg_dojo',
        best_scores: this.bestScores || {},
        ebbinghaus_records: eb || {},
        total_games: Math.max(0, Math.floor(Number(this.totalGames) || 0)),
        updated_at: new Date().toISOString()
      };
    }

    notifyChange(_reason, immediate) {
      if (!this.allowed || !this.hydrated) return;
      this.dirty = true;
      if (this.saveTimer) {
        clearTimeout(this.saveTimer);
        this.saveTimer = null;
      }
      if (immediate) {
        this.flushNow(false);
      } else {
        this.saveTimer = setTimeout(() => {
          this.saveTimer = null;
          this.flushNow(false);
        }, 1200);
      }
    }

    async flushNow(useKeepalive) {
      if (!this.allowed || !this.hydrated || !this.studentKey) return false;
      this.dirty = false;
      const payload = this._buildCloudPayload();
      try {
        const res = await fetch(`${SB_URL}/rest/v1/${TABLE}?on_conflict=student_key`, {
          method: 'POST',
          headers: sbHeaders({ Prefer: 'resolution=merge-duplicates,return=minimal' }),
          body: JSON.stringify(payload),
          keepalive: !!useKeepalive
        });
        if (res.ok) {
          this._setSyncBadge('☁️ 已保存');
          return true;
        }
        this.dirty = true;
        return false;
      } catch (_) {
        this.dirty = true;
        return false;
      }
    }
  }

  window.yuboCloud = new YuboCloudSync();
})();
