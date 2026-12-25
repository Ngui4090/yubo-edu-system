// 全屏游戏与工具播放容器 + 防挂机有效时长心跳统计
import { recordGameEnter, recordGameSeconds } from './storage-adapter.js';
import { formatDuration } from './config.js';

let activeSession = null;

function syncRollcallRosterSnapshot() {
  try {
    const db = window.classroomDatabase;
    if (!db || !Array.isArray(db.classesList)) return;
    const snapshot = {
      updatedAt: Date.now(),
      currentClass: db.currentClass || (db.classesList[0] && db.classesList[0].id) || '',
      classesList: db.classesList.map(c => ({ id: c.id, name: c.name })),
      classes: {}
    };
    db.classesList.forEach(c => {
      const list = Array.isArray(db[c.id]) ? db[c.id] : [];
      snapshot.classes[c.id] = list
        .filter(s => s && s.name)
        .map(s => ({ uid: s.uid || '', name: String(s.name).trim(), grade: s.grade || '' }));
    });
    localStorage.setItem('yubo_rollcall_roster_cache_v1', JSON.stringify(snapshot));
  } catch {}
}

export function launchGameOrTool(item, currentUser, onCloseCallback) {
  closePlayer();

  const isStudent = currentUser && currentUser.role === 'student';
  const isStudentTracking = isStudent && !item.noTrack;
  if (!isStudent && item.url && String(item.url).includes('tools/')) {
    syncRollcallRosterSnapshot();
  }
  let launchUrl = item.url;
  if (isStudent && launchUrl && (launchUrl.includes('delta-scholar-ops') || launchUrl.includes('shopkeeper-math-2026') || launchUrl.includes('starlight-multiplication') || launchUrl.includes('math-mine-quest') || launchUrl.includes('malay-whack-a-mole') || launchUrl.includes('word-escape-chase') || launchUrl.includes('hanzi-slash-dojo'))) {
    try {
      const u = new URL(launchUrl, window.location.href);
      if (currentUser.uid) u.searchParams.set('yubo_uid', currentUser.uid);
      u.searchParams.set('yubo_student', currentUser.name);
      if (currentUser.grade) u.searchParams.set('yubo_grade', currentUser.grade);
      launchUrl = u.toString();
    } catch {}
  } else if (!isStudent && launchUrl && launchUrl.includes('hanzi-slash-dojo')) {
    try {
      const u = new URL(launchUrl, window.location.href);
      u.searchParams.set('yubo_role', 'teacher');
      launchUrl = u.toString();
    } catch {}
  }

  const overlay = document.createElement('div');
  overlay.className = 'player-overlay';
  overlay.id = 'globalPlayerOverlay';

  overlay.innerHTML = `
    <div class="player-float-bar" id="playerFloatBar">
      <button class="btn btn-red btn-sm" id="btnExitPlayer">⬅️ 返回大厅</button>
      <span style="font-size:13px;font-weight:900;max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${item.icon || '🎮'} ${item.title}</span>
      ${isStudentTracking ? `<span id="playerLiveTimer" style="font-size:12px;font-weight:800;color:#196F3D;background:#EAFAF1;padding:2px 8px;border-radius:999px;border:1.5px solid #52BE80;">⏱ 0 秒</span>` : ''}
      <button class="btn btn-sm" id="btnToggleFs" title="全屏切换">⛶</button>
      <a class="btn btn-sm btn-primary" href="${launchUrl}" target="_blank" rel="noopener" style="text-decoration:none;" title="新标签打开">↗</a>
    </div>
    <iframe class="player-iframe" id="playerIframe" src="${launchUrl}" allow="fullscreen; autoplay; microphone" allowfullscreen></iframe>
  `;

  document.body.appendChild(overlay);
  document.body.style.overflow = 'hidden';

  if (isStudentTracking) {
    recordGameEnter(currentUser.uid, item.id, item.title);
  }

  let accumulatedSec = 0;
  let unFlushedSec = 0;
  let lastInteractionAt = Date.now();
  const IDLE_LIMIT_MS = 120000; // 2 分钟无任何交互自动暂停计时

  const markActive = () => { lastInteractionAt = Date.now(); };
  window.addEventListener('pointerdown', markActive, true);
  window.addEventListener('keydown', markActive, true);

  const flushSeconds = (isFinalFlush = false) => {
    if (isStudentTracking && (unFlushedSec > 0 || (isFinalFlush && accumulatedSec > 0))) {
      const delta = unFlushedSec > 0 ? unFlushedSec : 0;
      unFlushedSec = 0;
      if (delta > 0 || isFinalFlush) {
        recordGameSeconds(currentUser.uid, item.id, delta || 1, {
          gameTitle: item.title,
          isFinalFlush,
          sessionSeconds: accumulatedSec
        });
      }
    }
  };

  const tickTimer = setInterval(() => {
    if (!isStudentTracking) return;
    const isVisible = document.visibilityState === 'visible';
    const isActive = (Date.now() - lastInteractionAt) < IDLE_LIMIT_MS;
    if (isVisible && isActive) {
      accumulatedSec += 1;
      unFlushedSec += 1;
      const timerEl = document.getElementById('playerLiveTimer');
      if (timerEl) timerEl.textContent = `⏱ ${formatDuration(accumulatedSec)}`;
      if (unFlushedSec >= 30) flushSeconds(false);
    }
  }, 1000);

  const onVisibilityChange = () => {
    if (document.visibilityState === 'hidden') flushSeconds(false);
  };
  document.addEventListener('visibilitychange', onVisibilityChange);

  activeSession = {
    cleanup() {
      clearInterval(tickTimer);
      flushSeconds(true);
      window.removeEventListener('pointerdown', markActive, true);
      window.removeEventListener('keydown', markActive, true);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
      overlay.remove();
      document.body.style.overflow = '';
      if (typeof onCloseCallback === 'function') onCloseCallback();
    }
  };

  document.getElementById('btnExitPlayer').addEventListener('click', () => closePlayer());
  document.getElementById('btnToggleFs').addEventListener('click', () => {
    if (!document.fullscreenElement) overlay.requestFullscreen?.().catch(() => {});
    else document.exitFullscreen?.().catch(() => {});
  });
}

export function closePlayer() {
  if (activeSession) {
    const s = activeSession;
    activeSession = null;
    s.cleanup();
  }
}
