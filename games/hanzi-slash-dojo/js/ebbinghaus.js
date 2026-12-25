/**
 * 艾宾浩斯遗忘曲线复习引擎（Ebbinghaus Spaced Repetition）
 * 自动记录学生回答过的每道华文题目，根据答对/答错动态安排下一次复习时间
 * 间隔阶梯：5分钟 -> 30分钟 -> 12小时 -> 1天 -> 2天 -> 4天 -> 7天 -> 15天
 */
(function () {
  function getStorageKey() {
    return window.yuboCloud && typeof window.yuboCloud.getStorageKey === 'function'
      ? window.yuboCloud.getStorageKey('hsd_ebbinghaus_v2')
      : 'hsd_ebbinghaus_v1';
  }
  const INTERVAL_MINUTES = [5, 30, 720, 1440, 2880, 5760, 10080, 21600];
  const STAGE_LABELS = ['初记', '5分复', '30分复', '半日复', '1日复', '2日复', '4日复', '已牢记'];

  class EbbinghausEngine {
    constructor() {
      this.records = this._load();
    }

    _load() {
      try {
        const raw = localStorage.getItem(getStorageKey());
        return raw ? JSON.parse(raw) : {};
      } catch (e) {
        return {};
      }
    }

    _save(skipCloud = false) {
      const key = getStorageKey();
      try {
        localStorage.setItem(key, JSON.stringify(this.records));
      } catch (e) {
        // 避免超出存储限额，裁剪最旧的已牢记记录
        const entries = Object.values(this.records).sort((a, b) => a.lastSeen - b.lastSeen);
        while (entries.length > 400) {
          const drop = entries.shift();
          delete this.records[drop.id];
        }
        try { localStorage.setItem(key, JSON.stringify(this.records)); } catch (_) {}
      }
      if (!skipCloud && window.yuboCloud) {
        window.yuboCloud.notifyChange('ebbinghaus', false);
      }
    }

    hydrateFromCloud(cloudRecords) {
      if (!cloudRecords || typeof cloudRecords !== 'object') return;
      this.records = Object.assign({}, cloudRecords);
      this._save(true);
    }

    exportForCloud(maxCount = 400) {
      const entries = Object.values(this.records || {});
      if (entries.length <= maxCount) return this.records || {};
      const now = Date.now();
      const sorted = entries.sort((a, b) => {
        const aDue = (a.nextReview || 0) <= now ? 0 : 1;
        const bDue = (b.nextReview || 0) <= now ? 0 : 1;
        if (aDue !== bDue) return aDue - bDue;
        return (b.lastSeen || 0) - (a.lastSeen || 0);
      }).slice(0, maxCount);
      const out = {};
      sorted.forEach((r) => { if (r && r.id) out[r.id] = r; });
      return out;
    }

    /**
     * 记录一次作答结果
     * @param {Object} meta { id, mode, grade, display, tip, payload }
     * @param {boolean} isCorrect
     */
    record(meta, isCorrect) {
      if (!meta || !meta.id) return;
      const now = Date.now();
      let rec = this.records[meta.id];
      if (!rec) {
        rec = {
          id: meta.id,
          mode: meta.mode,
          grade: meta.grade,
          display: meta.display,
          tip: meta.tip || '',
          payload: meta.payload || null,
          stage: 0,
          seen: 0,
          correct: 0,
          wrong: 0,
          lastSeen: now,
          nextReview: now
        };
        this.records[meta.id] = rec;
      }

      rec.seen += 1;
      rec.lastSeen = now;
      if (meta.display) rec.display = meta.display;
      if (meta.tip) rec.tip = meta.tip;
      if (meta.payload) rec.payload = meta.payload;

      if (isCorrect) {
        rec.correct += 1;
        rec.stage = Math.min(INTERVAL_MINUTES.length - 1, rec.stage + 1);
        rec.nextReview = now + INTERVAL_MINUTES[rec.stage] * 60 * 1000;
      } else {
        rec.wrong += 1;
        rec.stage = 0;
        // 答错后 20 秒即进入待复习队列，下一局马上优先巩固
        rec.nextReview = now + 20 * 1000;
      }
      this._save();
    }

    getDueItems(mode = null, grade = null) {
      const now = Date.now();
      return Object.values(this.records)
        .filter((r) => {
          if (r.nextReview > now) return false;
          if (mode && r.mode !== mode) return false;
          if (grade && r.grade !== grade) return false;
          return true;
        })
        .sort((a, b) => a.stage - b.stage || a.nextReview - b.nextReview);
    }

    getStats() {
      const now = Date.now();
      const all = Object.values(this.records);
      let due = 0, learning = 0, mastered = 0;
      for (const r of all) {
        if (r.nextReview <= now) due++;
        else if (r.stage >= 6) mastered++;
        else learning++;
      }
      return { total: all.length, due, learning, mastered };
    }

    getAllSorted(limit = 60) {
      const now = Date.now();
      return Object.values(this.records)
        .sort((a, b) => {
          const aDue = a.nextReview <= now ? 0 : 1;
          const bDue = b.nextReview <= now ? 0 : 1;
          if (aDue !== bDue) return aDue - bDue;
          return a.stage - b.stage || a.nextReview - b.nextReview;
        })
        .slice(0, limit);
    }

    formatCountdown(nextReview) {
      const diff = nextReview - Date.now();
      if (diff <= 0) return '需复习';
      const min = Math.ceil(diff / 60000);
      if (min < 60) return `${min}分后`;
      const hr = Math.ceil(min / 60);
      if (hr < 24) return `${hr}时后`;
      return `${Math.ceil(hr / 24)}天后`;
    }

    getStageLabel(stage) {
      return STAGE_LABELS[Math.min(STAGE_LABELS.length - 1, Math.max(0, stage))];
    }
  }

  window.ebbinghaus = new EbbinghausEngine();
})();
