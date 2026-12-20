(function (global) {
  'use strict';

  var Storage = global.LuckyStorage;
  var AudioFX = global.LuckyAudio;
  var Particles = global.LuckyParticles;

  var state = Storage.loadState();
  var yuboData = (global.YuboRollcallRoster && typeof global.YuboRollcallRoster.loadYuboClasses === 'function')
    ? global.YuboRollcallRoster.loadYuboClasses()
    : null;
  var yuboStore = (yuboData && yuboData.classes && yuboData.classes.length)
    ? global.YuboRollcallRoster.createSessionStore(yuboData)
    : null;
  if (yuboStore) {
    state.classes = yuboStore.classes.map(function (c) {
      return { id: c.id, name: c.name, students: [], drawnNames: [], history: [] };
    });
    state.activeClassId = yuboStore.getActiveClassId();
  }
  function persistState() {
    if (!yuboStore) Storage.saveState(state);
  }
  var phase = 'IDLE'; // IDLE | SHAKING | EJECTING | LANDED
  var activeSticks = []; // [{ id, name, order, revealed, el, slotPos }]
  var shakeRaf = null;
  var shakeStartTime = 0;
  var lastTickTime = 0;
  var isHoldingShake = false;
  var holdTimer = null;
  var autoShakeTimeout = null;
  var pendingPoolAction = null;
  var toastTimer = null;
  var revealWaveTimers = [];

  var el = {};

  function $(id) {
    return document.getElementById(id);
  }

  function cacheElements() {
    el.app = $('app');
    el.bgImage = $('bgImage');
    el.cupAssetImg = $('cupAssetImg');
    el.cupRig = $('cupRig');
    el.cupShadow = $('cupShadow');
    el.cupBundle = $('cupBundle');
    el.bundleSticks = Array.prototype.slice.call(el.cupBundle.querySelectorAll('.bundle-stick'));
    el.sticksLayer = $('sticksLayer');
    el.stage = $('stage');
    el.stageHint = $('stageHint');
    el.activeClassLabel = $('activeClassLabel');
    el.poolCountBadge = $('poolCountBadge');
    el.soundToggleBtn = $('soundToggleBtn');
    el.soundWavePath = $('soundWavePath');
    el.fullscreenBtn = $('fullscreenBtn');
    el.rosterToggleBtn = $('rosterToggleBtn');
    el.countMinusBtn = $('countMinusBtn');
    el.countPlusBtn = $('countPlusBtn');
    el.drawCountValue = $('drawCountValue');
    el.quickChips = Array.prototype.slice.call(document.querySelectorAll('.quick-chip'));
    el.shakeBtn = $('shakeBtn');
    el.shakeBtnLabel = $('shakeBtnLabel');
    el.shakeBtnSub = $('shakeBtnSub');
    el.revealAllBtn = $('revealAllBtn');
    el.resetRoundBtn = $('resetRoundBtn');
    el.inspectModal = $('inspectModal');
    el.inspectBackdrop = $('inspectBackdrop');
    el.inspectStickBg = $('inspectStickBg');
    el.inspectOrder = $('inspectOrder');
    el.inspectName = $('inspectName');
    el.drawerBackdrop = $('drawerBackdrop');
    el.rosterDrawer = $('rosterDrawer');
    el.closeDrawerBtn = $('closeDrawerBtn');
    el.classSelect = $('classSelect');
    el.addClassBtn = $('addClassBtn');
    el.renameClassBtn = $('renameClassBtn');
    el.deleteClassBtn = $('deleteClassBtn');
    el.noRepeatSwitch = $('noRepeatSwitch');
    el.autoRevealSwitch = $('autoRevealSwitch');
    el.drawerPoolSummary = $('drawerPoolSummary');
    el.resetPoolBtn = $('resetPoolBtn');
    el.rosterTextarea = $('rosterTextarea');
    el.yuboRosterMount = $('yuboRosterMount');
    el.importFileLabel = $('importFileLabel');
    el.importFileInput = $('importFileInput');
    el.saveRosterBtn = $('saveRosterBtn');
    el.loadDemoBtn = $('loadDemoBtn');
    el.historyList = $('historyList');
    el.exportHistoryBtn = $('exportHistoryBtn');
    el.clearHistoryBtn = $('clearHistoryBtn');
    el.poolDialog = $('poolDialog');
    el.poolDialogTitle = $('poolDialogTitle');
    el.poolDialogDesc = $('poolDialogDesc');
    el.poolDrawRestBtn = $('poolDrawRestBtn');
    el.poolResetAndDrawBtn = $('poolResetAndDrawBtn');
    el.poolCancelBtn = $('poolCancelBtn');
    el.toast = $('toast');
  }

  function showToast(msg, duration) {
    el.toast.textContent = msg;
    el.toast.classList.add('is-show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      el.toast.classList.remove('is-show');
    }, duration || 2200);
  }

  function cryptoRandomInt(max) {
    if (global.crypto && global.crypto.getRandomValues && max > 0) {
      var arr = new Uint32Array(1);
      global.crypto.getRandomValues(arr);
      return arr[0] % max;
    }
    return Math.floor(Math.random() * max);
  }

  function shuffle(array) {
    var a = array.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = cryptoRandomInt(i + 1);
      var tmp = a[i];
      a[i] = a[j];
      a[j] = tmp;
    }
    return a;
  }

  function tryLoadImage(candidates, onSuccess) {
    var idx = 0;
    function next() {
      if (idx >= candidates.length) return;
      var src = candidates[idx++];
      var probe = new Image();
      probe.onload = function () { onSuccess(src); };
      probe.onerror = next;
      probe.src = src;
    }
    next();
  }

  var stickFrontAssetUrl = '';
  var stickBackAssetUrl = '';

  function probeOptionalAssets() {
    tryLoadImage(['assets/bg-stage.webp'], function (src) {
      el.bgImage.src = src;
      el.app.classList.add('has-asset-bg');
    });
    tryLoadImage(['assets/cup.png'], function (src) {
      el.cupAssetImg.src = src;
      el.app.classList.add('has-asset-cup');
    });
  }

  function updateSoundUI() {
    AudioFX.setEnabled(state.settings.soundEnabled);
    el.soundToggleBtn.classList.toggle('is-muted', !state.settings.soundEnabled);
    el.soundWavePath.style.display = state.settings.soundEnabled ? '' : 'none';
  }

  function updateHeaderAndDrawer() {
    var cls = Storage.getActiveClass(state);
    var total = cls.students.length;
    var remaining = Storage.getRemainingStudents(cls, state.settings.noRepeat).length;
    var drawn = total - remaining;

    el.activeClassLabel.textContent = cls.name;
    el.poolCountBadge.textContent = state.settings.noRepeat
      ? '待抽 ' + remaining + ' / ' + total
      : '共 ' + total + ' 人';
    el.drawerPoolSummary.textContent = state.settings.noRepeat
      ? '共 ' + total + ' 人 · 待抽 ' + remaining + ' 人 · 已抽 ' + drawn + ' 人'
      : '共 ' + total + ' 人（允许重复抽取）';

    el.drawCountValue.textContent = String(state.settings.drawCount);
    el.quickChips.forEach(function (chip) {
      var n = parseInt(chip.getAttribute('data-count'), 10);
      chip.classList.toggle('is-active', n === state.settings.drawCount);
    });

    el.noRepeatSwitch.checked = state.settings.noRepeat;
    el.autoRevealSwitch.checked = state.settings.autoReveal;

    // 班级下拉
    el.classSelect.innerHTML = '';
    state.classes.forEach(function (c) {
      var opt = document.createElement('option');
      opt.value = c.id;
      if (yuboStore) {
        var cnt = yuboStore.getCounts(c.id);
        opt.textContent = c.name + '（已选 ' + cnt.totalSelected + '/' + cnt.totalAvailable + '）';
      } else {
        opt.textContent = c.name + '（' + c.students.length + '人）';
      }
      if (c.id === cls.id) opt.selected = true;
      el.classSelect.appendChild(opt);
    });
    el.deleteClassBtn.disabled = state.classes.length <= 1;

    renderHistory(cls);
  }

  function renderHistory(cls) {
    var list = cls.history || [];
    if (list.length === 0) {
      el.historyList.innerHTML = '<div class="history-empty">暂无抽签记录</div>';
      return;
    }
    var html = '';
    for (var i = 0; i < Math.min(list.length, 60); i++) {
      var item = list[i];
      var d = new Date(item.timestamp || Date.now());
      var t = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
      html += '<div class="history-item">' +
        '<span class="history-name">' + escapeHtml(item.name) + '</span>' +
        '<span class="history-time">' + t + '</span>' +
        '</div>';
    }
    el.historyList.innerHTML = html;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function setDrawCount(nextVal) {
    var n = parseInt(nextVal, 10);
    if (isNaN(n)) n = 1;
    n = Math.max(1, Math.min(10, n));
    state.settings.drawCount = n;
    Storage.saveState(state);
    updateHeaderAndDrawer();
  }

  function setHint(text) {
    el.stageHint.textContent = text;
  }

  function updateButtons() {
    var busy = phase === 'SHAKING' || phase === 'EJECTING';
    var hasSticks = activeSticks.length > 0;
    var unrevealedCount = activeSticks.filter(function (s) { return !s.revealed; }).length;

    el.shakeBtn.disabled = phase === 'EJECTING';
    if (phase === 'SHAKING') {
      el.shakeBtnLabel.textContent = '摇签中…';
      el.shakeBtnSub.textContent = isHoldingShake ? '松手即出签' : '即将掉出竹签';
    } else if (phase === 'EJECTING') {
      el.shakeBtnLabel.textContent = '出签中…';
      el.shakeBtnSub.textContent = '请接好竹签';
    } else if (hasSticks) {
      el.shakeBtnLabel.textContent = '再摇一次';
      el.shakeBtnSub.textContent = '点击或按住蓄力';
    } else {
      el.shakeBtnLabel.textContent = '摇 签';
      el.shakeBtnSub.textContent = '点击或按住蓄力';
    }

    el.revealAllBtn.disabled = busy || !hasSticks || unrevealedCount === 0;
    el.resetRoundBtn.disabled = busy || !hasSticks;
    el.app.classList.toggle('has-sticks', hasSticks);
  }

  function clearWaveTimers() {
    revealWaveTimers.forEach(function (t) { clearTimeout(t); });
    revealWaveTimers = [];
  }

  function clearSticks() {
    clearWaveTimers();
    activeSticks = [];
    el.sticksLayer.innerHTML = '';
    closeInspect();
    if (phase === 'LANDED') phase = 'IDLE';
    setHint('点击下方「摇签」或按空格键摇晃签筒');
    updateButtons();
  }

  function resetCupTransform() {
    el.cupRig.style.transform = '';
    el.cupShadow.style.transform = '';
    el.bundleSticks.forEach(function (b) {
      b.style.transform = '';
    });
  }

  function getCupMouthCenter() {
    var rect = el.cupRig.getBoundingClientRect();
    return {
      x: rect.left + rect.width * 0.5,
      y: rect.top + rect.height * 0.24
    };
  }

  function computeLayout(count) {
    var vw = el.sticksLayer.clientWidth || global.innerWidth;
    var vh = el.sticksLayer.clientHeight || global.innerHeight;
    var centerX = 0;
    var slots = [];

    if (count === 1) {
      slots.push({ x: centerX, y: Math.min(vh * 0.02, 10), rot: 0, scale: Math.min(1.06, vw < 520 ? 0.92 : 1.06) });
      return slots;
    }

    var isCompact = vw < 720;
    var rows = count > 6 || (isCompact && count > 4) ? 2 : 1;

    if (rows === 1) {
      var spread = Math.min(vw * 0.78, count * (isCompact ? 76 : 112));
      var step = count > 1 ? spread / (count - 1) : 0;
      var maxRot = count <= 3 ? 6 : 9;
      var scale = count <= 3 ? (isCompact ? 0.9 : 1.02) : (isCompact ? 0.78 : 0.92);
      var baseY = Math.min(vh * 0.09, 58);

      for (var i = 0; i < count; i++) {
        var ratio = count > 1 ? (i / (count - 1)) * 2 - 1 : 0;
        var arcY = (1 - ratio * ratio) * -22;
        slots.push({
          x: -spread / 2 + i * step,
          y: baseY + arcY,
          rot: ratio * maxRot,
          scale: scale
        });
      }
      return slots;
    }

    // 双排防重叠排版（7~10 支，或窄屏 5~6 支）
    var topCount = Math.ceil(count / 2);
    var bottomCount = count - topCount;
    var rowSpread = Math.min(vw * 0.84, Math.max(topCount, bottomCount) * (isCompact ? 68 : 102));
    var scale2 = isCompact ? 0.64 : 0.76;

    function pushRow(n, yOffset) {
      var st = n > 1 ? rowSpread / (n - 1) : 0;
      for (var k = 0; k < n; k++) {
        var r = n > 1 ? (k / (n - 1)) * 2 - 1 : 0;
        slots.push({
          x: n > 1 ? -rowSpread / 2 + k * st : 0,
          y: yOffset + Math.abs(r) * 8,
          rot: r * 5,
          scale: scale2
        });
      }
    }

    pushRow(topCount, -Math.min(vh * 0.14, 72));
    pushRow(bottomCount, Math.min(vh * 0.16, 128));
    return slots;
  }

  function pickDrawNames(requestedCount) {
    var cls = Storage.getActiveClass(state);
    if (cls.students.length === 0) {
      showToast('请先在右侧「名单与设置」中输入学生名单');
      openDrawer();
      return null;
    }
    var remaining = Storage.getRemainingStudents(cls, state.settings.noRepeat);
    if (state.settings.noRepeat && remaining.length === 0) {
      openPoolDialog('本轮已全部抽完', '当前班级 ' + cls.students.length + ' 名学生都已抽过一次。是否重置本轮重新开始？', true);
      return null;
    }
    if (state.settings.noRepeat && remaining.length < requestedCount) {
      openPoolDialog(
        '待抽人数不足',
        '设置同时抽取 ' + requestedCount + ' 人，但本轮仅剩 ' + remaining.length + ' 人未抽。你可以只抽剩余人数，或重置本轮重新抽取。',
        false,
        remaining.length
      );
      return null;
    }
    return shuffle(remaining).slice(0, Math.min(requestedCount, remaining.length));
  }

  function openPoolDialog(title, desc, emptyOnly, restCount) {
    el.poolDialogTitle.textContent = title;
    el.poolDialogDesc.textContent = desc;
    el.poolDrawRestBtn.style.display = emptyOnly ? 'none' : '';
    if (!emptyOnly) {
      el.poolDrawRestBtn.textContent = '仅抽剩余 ' + restCount + ' 人';
    }
    pendingPoolAction = { emptyOnly: emptyOnly, restCount: restCount };
    el.poolDialog.classList.add('is-open');
    el.poolDialog.setAttribute('aria-hidden', 'false');
  }

  function closePoolDialog() {
    el.poolDialog.classList.remove('is-open');
    el.poolDialog.setAttribute('aria-hidden', 'true');
    pendingPoolAction = null;
  }

  function startShake(isHold) {
    AudioFX.unlock();
    if (phase === 'EJECTING' || phase === 'SHAKING') return;

    var cls = Storage.getActiveClass(state);
    if (cls.students.length === 0) {
      showToast('请先录入学生名单再摇签');
      openDrawer();
      return;
    }
    var remaining = Storage.getRemainingStudents(cls, state.settings.noRepeat);
    if (state.settings.noRepeat && remaining.length === 0) {
      openPoolDialog('本轮已全部抽完', '当前班级 ' + cls.students.length + ' 名学生都已抽过一次。是否重置本轮重新开始？', true);
      return;
    }
    if (state.settings.noRepeat && remaining.length < state.settings.drawCount) {
      openPoolDialog(
        '待抽人数不足',
        '设置同时抽取 ' + state.settings.drawCount + ' 人，但本轮仅剩 ' + remaining.length + ' 人未抽。你可以只抽剩余人数，或重置本轮重新抽取。',
        false,
        remaining.length
      );
      return;
    }

    if (activeSticks.length > 0) {
      clearSticks();
    }

    phase = 'SHAKING';
    isHoldingShake = !!isHold;
    shakeStartTime = performance.now();
    lastTickTime = 0;
    setHint(isHoldingShake ? '正在蓄力摇签，松手即可出签……' : '摇晃签筒中……');
    updateButtons();

    el.cupRig.classList.add('is-anticipating');
    setTimeout(function () {
      el.cupRig.classList.remove('is-anticipating');
    }, 150);

    function animateShake(now) {
      if (phase !== 'SHAKING') return;
      var elapsed = (now - shakeStartTime) / 1000;
      var ramp = Math.min(1, elapsed / 0.16);
      var energy = isHoldingShake
        ? Math.min(1.18, 0.78 + elapsed * 0.35) * ramp
        : (0.72 + 0.28 * Math.sin(Math.min(Math.PI, elapsed * 3.0))) * ramp;

      // 真实手腕摇筒：微倾向前 + 上下顿挫起伏
      var tiltBias = 9 + Math.min(8, elapsed * 6);
      var swing = Math.sin(elapsed * 22) * 10.5 * energy + Math.sin(elapsed * 37) * 2.2 * energy;
      var angle = tiltBias * 0.45 + swing;
      // 向上顿挫时加速度感更强，往下顿时略停滞
      var bobWave = Math.sin(elapsed * 22 - 0.5);
      var dy = (bobWave < 0 ? bobWave * 16 : bobWave * 9) * energy;
      var dx = Math.sin(elapsed * 22 + 0.3) * 8 * energy;

      el.cupRig.style.transform = 'translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px) rotate(' + angle.toFixed(2) + 'deg)';
      el.cupShadow.style.transform = 'translateX(-46%) scale(' + (1 - Math.abs(dy) * 0.011).toFixed(3) + ')';
      el.cupShadow.style.opacity = String(Math.max(0.5, 1 - Math.abs(dy) * 0.018).toFixed(2));

      // 筒内竹签真实窜动：中间几支随着摇晃逐渐颠高，仿佛即将滑出
      var riseBias = Math.min(20, elapsed * 18);
      el.bundleSticks.forEach(function (b, i) {
        var baseRot = [-16, -10, -4, -1, 3, 8, 12, 17][i] || 0;
        var isHeroStick = (i === 3 || i === 4 || i === 5);
        var jolt = Math.abs(Math.sin(elapsed * 26 + i * 0.95)) * (isHeroStick ? 18 : 11) * energy;
        var progressiveLift = isHeroStick ? riseBias * (i === 4 ? 1.15 : 0.72) : riseBias * 0.25;
        var totalY = -(jolt + progressiveLift);
        var tilt = Math.cos(elapsed * 20 + i * 0.8) * 4.5 * energy;
        b.style.transform = 'translateY(' + totalY.toFixed(1) + 'px) rotate(' + (baseRot + tilt).toFixed(1) + 'deg)';
      });

      if (now - lastTickTime > (isHoldingShake ? 92 : 104)) {
        lastTickTime = now;
        AudioFX.playShakeTick(energy);
      }

      shakeRaf = global.requestAnimationFrame(animateShake);
    }

    shakeRaf = global.requestAnimationFrame(animateShake);

    if (!isHoldingShake) {
      if (autoShakeTimeout) clearTimeout(autoShakeTimeout);
      autoShakeTimeout = setTimeout(function () {
        finishShakeAndEject(state.settings.drawCount);
      }, 1050);
    }
  }

  function finishShakeAndEject(overrideCount) {
    if (phase !== 'SHAKING') return;
    if (shakeRaf !== null) {
      global.cancelAnimationFrame(shakeRaf);
      shakeRaf = null;
    }
    if (autoShakeTimeout) {
      clearTimeout(autoShakeTimeout);
      autoShakeTimeout = null;
    }
    isHoldingShake = false;
    el.shakeBtn.classList.remove('is-charging');
    resetCupTransform();

    var targetCount = overrideCount || state.settings.drawCount;
    var names = pickDrawNames(targetCount);
    if (!names || names.length === 0) {
      phase = 'IDLE';
      updateButtons();
      return;
    }

    // 写入历史与已抽集合
    var cls = Storage.getActiveClass(state);
    var batchId = 'B' + String(Date.now()).slice(-4);
    var nowTs = Date.now();
    names.forEach(function (name) {
      if (state.settings.noRepeat && cls.drawnNames.indexOf(name) === -1) {
        cls.drawnNames.push(name);
      }
      cls.history.unshift({ name: name, timestamp: nowTs, batchId: batchId });
    });
    cls.history = cls.history.slice(0, 300);
    Storage.saveState(state);
    updateHeaderAndDrawer();

    ejectSticks(names);
  }

  function createStickElement(name, order) {
    var slot = document.createElement('div');
    slot.className = 'stick-slot';
    slot.setAttribute('role', 'button');
    slot.setAttribute('tabindex', '0');
    slot.setAttribute('aria-label', '第 ' + order + ' 支竹签，点击拿起查看');

    var nameClass = 'stick-name';
    if (name.length >= 6) nameClass += ' is-xlong';
    else if (name.length >= 4) nameClass += ' is-long';

    var frontImgHtml = stickFrontAssetUrl ? '<img class="stick-front-img" src="' + stickFrontAssetUrl + '" alt="" />' : '<img class="stick-front-img" alt="" />';
    var backImgHtml = stickBackAssetUrl ? '<img class="stick-back-img" src="' + stickBackAssetUrl + '" alt="" />' : '<img class="stick-back-img" alt="" />';

    slot.innerHTML =
      '<div class="stick-card">' +
        '<div class="stick-face stick-back">' +
          backImgHtml +
          '<span class="stick-back-label">点击拾起</span>' +
          '<span class="stick-back-num">第 ' + order + ' 签</span>' +
        '</div>' +
        '<div class="stick-face stick-front">' +
          frontImgHtml +
          '<span class="stick-cap-tag">中选</span>' +
          '<div class="stick-name-wrap"><span class="' + nameClass + '">' + escapeHtml(name) + '</span></div>' +
          '<span class="stick-seal-mark">吉</span>' +
        '</div>' +
      '</div>';

    return slot;
  }

  function ejectSticks(names) {
    phase = 'EJECTING';
    updateButtons();
    setHint('倾筒出签中……');

    // 先做真实的「倾筒」动作，让签子顺着筒口轴线自然滑出
    var tiltAngle = names.length === 1 ? 20 : 14;
    el.cupRig.style.transition = 'transform 0.34s cubic-bezier(0.22, 1, 0.36, 1)';
    el.cupRig.style.transform = 'translate(6px, -6px) rotate(' + tiltAngle + 'deg)';
    el.cupShadow.style.transform = 'translateX(-42%) scale(0.94)';

    var slots = computeLayout(names.length);
    var layerRect = el.sticksLayer.getBoundingClientRect();
    var layerCenterX = layerRect.left + layerRect.width * 0.5;
    var layerCenterY = layerRect.top + layerRect.height * 0.5;
    var stagger = names.length > 5 ? 120 : 175;
    var landedCount = 0;

    setTimeout(function () {
      var mouth = getCupMouthCenter();
      var startX = mouth.x - layerCenterX;
      var startY = mouth.y - layerCenterY;

      names.forEach(function (name, idx) {
        var order = idx + 1;
        var target = slots[idx];
        var stickEl = createStickElement(name, order);
        stickEl.style.opacity = '0';
        // 初始位置紧贴筒口内，沿筒口倾角方向对齐
        var slideAngle = tiltAngle + (target.x < 0 ? -4 : 4);
        stickEl.style.transform = 'translate(' + startX.toFixed(1) + 'px,' + (startY + 26).toFixed(1) + 'px) scale(0.46) rotate(' + slideAngle + 'deg)';
        el.sticksLayer.appendChild(stickEl);

        var stickObj = {
          id: 'stick_' + order + '_' + Date.now(),
          name: name,
          order: order,
          revealed: false,
          el: stickEl,
          slotPos: target
        };
        activeSticks.push(stickObj);

        stickEl.addEventListener('click', function () {
          handleStickClick(stickObj);
        });
        stickEl.addEventListener('keydown', function (ev) {
          if (ev.key === 'Enter' || ev.key === ' ') {
            ev.preventDefault();
            handleStickClick(stickObj);
          }
        });

        setTimeout(function () {
          AudioFX.playStickEject();

          // 沿着签筒轴线方向顺滑「窜出」一段距离（模拟手腕轻抖把签甩出）
          var rad = (slideAngle - 90) * Math.PI / 180;
          var slideOutX = startX + Math.cos(rad) * 78;
          var slideOutY = startY + Math.sin(rad) * 68;
          // 重力拐点：稍微向外侧偏倾并开始下坠，不再做虚假的 360° 空中翻滚！
          var midX = slideOutX + (target.x - slideOutX) * 0.56;
          var midY = Math.min(slideOutY, target.y) - 18;
          var fallTilt = target.rot + (target.x < 0 ? -16 : 16);

          var anim = stickEl.animate([
            {
              offset: 0,
              transform: 'translate(' + startX + 'px,' + (startY + 28) + 'px) scale(0.46) rotate(' + slideAngle + 'deg)',
              opacity: 0
            },
            {
              offset: 0.16,
              transform: 'translate(' + (startX + (slideOutX - startX) * 0.55) + 'px,' + (startY + (slideOutY - startY) * 0.55) + 'px) scale(0.62) rotate(' + slideAngle + 'deg)',
              opacity: 1
            },
            {
              offset: 0.38,
              transform: 'translate(' + slideOutX + 'px,' + slideOutY + 'px) scale(0.76) rotate(' + (slideAngle + (target.x < 0 ? -8 : 8)) + 'deg)',
              opacity: 1
            },
            {
              offset: 0.66,
              transform: 'translate(' + midX + 'px,' + (midY + 42) + 'px) scale(' + (target.scale * 0.94) + ') rotate(' + fallTilt + 'deg)',
              opacity: 1
            },
            {
              offset: 0.82,
              transform: 'translate(' + target.x + 'px,' + (target.y + 7) + 'px) scale(' + (target.scale * 1.02) + ',' + (target.scale * 0.98) + ') rotate(' + (target.rot + (target.x < 0 ? -4 : 4)) + 'deg)',
              opacity: 1
            },
            {
              offset: 0.92,
              transform: 'translate(' + target.x + 'px,' + (target.y - 4) + 'px) scale(' + (target.scale * 0.99) + ',' + (target.scale * 1.01) + ') rotate(' + (target.rot + (target.x < 0 ? 1.5 : -1.5)) + 'deg)',
              opacity: 1
            },
            {
              offset: 1,
              transform: 'translate(' + target.x + 'px,' + target.y + 'px) scale(' + target.scale + ') rotate(' + target.rot + 'deg)',
              opacity: 1
            }
          ], {
            duration: 780,
            easing: 'cubic-bezier(0.25, 0.55, 0.32, 1)',
            fill: 'forwards'
          });

          // 签子每次滑出时，签筒轻轻顿一下（反作用力细节！）
          el.cupRig.style.transform = 'translate(' + (6 + (idx % 2 === 0 ? 2 : -1)) + 'px, -2px) rotate(' + (tiltAngle + 3) + 'deg)';
          setTimeout(function () {
            if (phase === 'EJECTING') {
              el.cupRig.style.transform = 'translate(6px, -6px) rotate(' + tiltAngle + 'deg)';
            }
          }, 95);

          anim.onfinish = function () {
            stickEl.style.opacity = '1';
            stickEl.style.transform = 'translate(' + target.x + 'px,' + target.y + 'px) scale(' + target.scale + ') rotate(' + target.rot + 'deg)';
            if (anim.cancel) anim.cancel();

            var rect = stickEl.getBoundingClientRect();
            Particles.burstLand(rect.left + rect.width * 0.5, rect.top + rect.height * 0.88);
            AudioFX.playStickLand(idx);

            landedCount++;
            if (landedCount === names.length) {
              // 所有签子落定后，签筒平稳回正并归位
              el.cupRig.style.transition = 'transform 0.5s cubic-bezier(0.22, 1, 0.36, 1)';
              resetCupTransform();
              setTimeout(function () {
                el.cupRig.style.transition = '';
              }, 520);

              phase = 'LANDED';
              setHint(state.settings.autoReveal ? '正在依次翻开亮名……' : '点击竹签「拿起翻转」查看姓名，或点「一键全翻」');
              updateButtons();
              if (state.settings.autoReveal) {
                revealAllWave();
              }
            }
          };
        }, idx * stagger);
      });
    }, 220);
  }

  function handleStickClick(stickObj) {
    AudioFX.unlock();
    if (phase === 'SHAKING' || phase === 'EJECTING') return;

    if (!stickObj.revealed) {
      revealStick(stickObj, activeSticks.indexOf(stickObj));
      if (activeSticks.length === 1) {
        setTimeout(function () {
          openInspect(stickObj);
        }, 420);
      }
      return;
    }

    openInspect(stickObj);
  }

  function revealStick(stickObj, soundIdx) {
    if (stickObj.revealed) return;
    stickObj.revealed = true;
    stickObj.el.classList.add('is-revealed');
    stickObj.el.setAttribute('aria-label', '第 ' + stickObj.order + ' 签：' + stickObj.name + '，点击放大查看');

    // 拿起签子：先向观众上方优雅抬升放大，同步 3D 翻面后再平稳落回展示位
    var p = stickObj.slotPos;
    stickObj.el.style.zIndex = '28';
    stickObj.el.style.transform = 'translate(' + p.x + 'px,' + (p.y - 28) + 'px) scale(' + (p.scale * 1.1) + ') rotate(' + (p.rot * 0.35) + 'deg)';
    setTimeout(function () {
      stickObj.el.style.transform = 'translate(' + p.x + 'px,' + p.y + 'px) scale(' + p.scale + ') rotate(' + p.rot + 'deg)';
      stickObj.el.style.zIndex = '';
    }, 360);

    var rect = stickObj.el.getBoundingClientRect();
    Particles.burstReveal(rect.left + rect.width * 0.5, rect.top + rect.height * 0.45, activeSticks.length === 1);
    AudioFX.playReveal(soundIdx || 0);

    var remainingHidden = activeSticks.filter(function (s) { return !s.revealed; }).length;
    if (remainingHidden === 0) {
      setHint('已全部亮名！点击任意签子可放大特写，或再摇一次');
      setTimeout(function () {
        if (phase === 'LANDED') AudioFX.playComplete();
      }, 260);
    }
    updateButtons();
  }

  function revealAllWave() {
    clearWaveTimers();
    var hidden = activeSticks.filter(function (s) { return !s.revealed; });
    hidden.forEach(function (stickObj, idx) {
      var timer = setTimeout(function () {
        revealStick(stickObj, idx);
      }, idx * 140);
      revealWaveTimers.push(timer);
    });
  }

  function openInspect(stickObj) {
    el.inspectOrder.textContent = '第 ' + stickObj.order + ' 签';
    el.inspectName.textContent = stickObj.name;
    el.inspectName.classList.toggle('is-long', stickObj.name.length >= 4);
    el.inspectModal.classList.add('is-open');
    el.inspectModal.setAttribute('aria-hidden', 'false');
    Particles.burstReveal(global.innerWidth * 0.5, global.innerHeight * 0.45, true);
  }

  function closeInspect() {
    el.inspectModal.classList.remove('is-open');
    el.inspectModal.setAttribute('aria-hidden', 'true');
  }

  function renderYuboRosterPanel() {
    if (!yuboStore || !el.yuboRosterMount) return;
    global.YuboRollcallRoster.renderChecklistPanel(el.yuboRosterMount, {
      store: yuboStore,
      theme: 'paper',
      showClassSelect: false,
      maxHeight: '240px',
      onChange: function () {
        applyYuboSelection(false);
      }
    });
  }

  function applyYuboSelection(showNotice) {
    if (!yuboStore) return;
    var cls = Storage.getActiveClass(state);
    cls.students = yuboStore.getSelectedNames();
    var validSet = Object.create(null);
    cls.students.forEach(function (s) { validSet[s] = true; });
    cls.drawnNames = cls.drawnNames.filter(function (s) { return validSet[s]; });
    updateHeaderAndDrawer();
    if (showNotice) showToast('已应用 ' + cls.students.length + ' 名学生');
  }

  function openDrawer() {
    var cls = Storage.getActiveClass(state);
    if (yuboStore) {
      el.rosterTextarea.style.display = 'none';
      if (el.importFileLabel) el.importFileLabel.style.display = 'none';
      el.loadDemoBtn.style.display = 'none';
      el.addClassBtn.style.display = 'none';
      el.renameClassBtn.style.display = 'none';
      el.deleteClassBtn.style.display = 'none';
      el.saveRosterBtn.textContent = '应用勾选名单';
      el.yuboRosterMount.style.display = 'block';
      renderYuboRosterPanel();
    } else {
      el.rosterTextarea.value = cls.students.join('\n');
    }
    updateHeaderAndDrawer();
    el.drawerBackdrop.classList.add('is-open');
    el.rosterDrawer.classList.add('is-open');
    el.rosterDrawer.setAttribute('aria-hidden', 'false');
  }

  function closeDrawer() {
    el.drawerBackdrop.classList.remove('is-open');
    el.rosterDrawer.classList.remove('is-open');
    el.rosterDrawer.setAttribute('aria-hidden', 'true');
  }

  function saveRosterFromTextarea() {
    if (yuboStore) {
      applyYuboSelection(true);
      closeDrawer();
      return;
    }
    var parsed = Storage.parseStudentList(el.rosterTextarea.value);
    var cls = Storage.getActiveClass(state);
    cls.students = parsed.students;
    var validSet = Object.create(null);
    cls.students.forEach(function (s) { validSet[s] = true; });
    cls.drawnNames = cls.drawnNames.filter(function (s) { return validSet[s]; });
    persistState();
    el.rosterTextarea.value = cls.students.join('\n');
    updateHeaderAndDrawer();
    if (parsed.duplicateCount > 0) {
      showToast('已保存 ' + parsed.students.length + ' 人（自动去除 ' + parsed.duplicateCount + ' 个重复姓名）');
    } else {
      showToast('已保存 ' + parsed.students.length + ' 名学生');
    }
  }

  function bindEvents() {
    el.soundToggleBtn.addEventListener('click', function () {
      state.settings.soundEnabled = !state.settings.soundEnabled;
      Storage.saveState(state);
      updateSoundUI();
      if (state.settings.soundEnabled) AudioFX.playReveal(2);
    });

    el.fullscreenBtn.addEventListener('click', function () {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen && document.documentElement.requestFullscreen().catch(function () {});
      } else {
        document.exitFullscreen && document.exitFullscreen().catch(function () {});
      }
    });

    el.rosterToggleBtn.addEventListener('click', openDrawer);
    el.closeDrawerBtn.addEventListener('click', closeDrawer);
    el.drawerBackdrop.addEventListener('click', closeDrawer);

    el.countMinusBtn.addEventListener('click', function () {
      setDrawCount(state.settings.drawCount - 1);
    });
    el.countPlusBtn.addEventListener('click', function () {
      setDrawCount(state.settings.drawCount + 1);
    });
    el.quickChips.forEach(function (chip) {
      chip.addEventListener('click', function () {
        setDrawCount(chip.getAttribute('data-count'));
      });
    });

    // 支持短按自动摇签 + 长按蓄力松手掉签
    function beginPress(ev) {
      if (ev.type === 'mousedown' && ev.button !== 0) return;
      if (phase === 'SHAKING' || phase === 'EJECTING') return;
      isHoldingShake = false;
      el.shakeBtn.classList.add('is-charging');
      if (holdTimer) clearTimeout(holdTimer);
      holdTimer = setTimeout(function () {
        startShake(true);
      }, 220);
    }

    function endPress() {
      if (holdTimer) {
        clearTimeout(holdTimer);
        holdTimer = null;
      }
      el.shakeBtn.classList.remove('is-charging');
      if (phase === 'SHAKING' && isHoldingShake) {
        finishShakeAndEject(state.settings.drawCount);
      } else if (phase === 'IDLE' || phase === 'LANDED') {
        startShake(false);
      }
    }

    el.shakeBtn.addEventListener('mousedown', beginPress);
    el.shakeBtn.addEventListener('touchstart', function (ev) {
      ev.preventDefault();
      beginPress(ev);
    }, { passive: false });
    global.addEventListener('mouseup', function () {
      if (holdTimer || isHoldingShake) endPress();
    });
    global.addEventListener('touchend', function () {
      if (holdTimer || isHoldingShake) endPress();
    });

    el.cupRig.addEventListener('click', function () {
      if (phase === 'IDLE' || phase === 'LANDED') startShake(false);
    });

    el.revealAllBtn.addEventListener('click', revealAllWave);
    el.resetRoundBtn.addEventListener('click', clearSticks);

    el.inspectBackdrop.addEventListener('click', closeInspect);
    el.inspectModal.addEventListener('click', function (ev) {
      if (ev.target === el.inspectModal || ev.target === el.inspectBackdrop) closeInspect();
    });

    // 抽屉事件
    el.classSelect.addEventListener('change', function () {
      state.activeClassId = el.classSelect.value;
      if (yuboStore) {
        yuboStore.setActiveClass(state.activeClassId);
        clearSticks();
        renderYuboRosterPanel();
        applyYuboSelection(false);
        return;
      }
      persistState();
      clearSticks();
      el.rosterTextarea.value = Storage.getActiveClass(state).students.join('\n');
      updateHeaderAndDrawer();
    });

    el.addClassBtn.addEventListener('click', function () {
      var name = global.prompt('请输入新班级名称：', '二班');
      if (!name || !name.trim()) return;
      var newCls = {
        id: Storage.createId('cls'),
        name: name.trim(),
        students: [],
        drawnNames: [],
        history: []
      };
      state.classes.push(newCls);
      state.activeClassId = newCls.id;
      Storage.saveState(state);
      clearSticks();
      el.rosterTextarea.value = '';
      updateHeaderAndDrawer();
      showToast('已创建班级「' + newCls.name + '」');
    });

    el.renameClassBtn.addEventListener('click', function () {
      var cls = Storage.getActiveClass(state);
      var name = global.prompt('修改班级名称：', cls.name);
      if (!name || !name.trim()) return;
      cls.name = name.trim();
      Storage.saveState(state);
      updateHeaderAndDrawer();
    });

    el.deleteClassBtn.addEventListener('click', function () {
      if (state.classes.length <= 1) return;
      var cls = Storage.getActiveClass(state);
      if (!global.confirm('确定删除班级「' + cls.name + '」吗？')) return;
      state.classes = state.classes.filter(function (c) { return c.id !== cls.id; });
      state.activeClassId = state.classes[0].id;
      Storage.saveState(state);
      clearSticks();
      el.rosterTextarea.value = Storage.getActiveClass(state).students.join('\n');
      updateHeaderAndDrawer();
    });

    el.noRepeatSwitch.addEventListener('change', function () {
      state.settings.noRepeat = el.noRepeatSwitch.checked;
      Storage.saveState(state);
      updateHeaderAndDrawer();
    });

    el.autoRevealSwitch.addEventListener('change', function () {
      state.settings.autoReveal = el.autoRevealSwitch.checked;
      Storage.saveState(state);
    });

    el.resetPoolBtn.addEventListener('click', function () {
      var cls = Storage.getActiveClass(state);
      cls.drawnNames = [];
      Storage.saveState(state);
      updateHeaderAndDrawer();
      showToast('已重置本轮待抽池');
    });

    el.saveRosterBtn.addEventListener('click', saveRosterFromTextarea);

    el.loadDemoBtn.addEventListener('click', function () {
      el.rosterTextarea.value = Storage.defaultState().classes[0].students.join('\n');
      saveRosterFromTextarea();
    });

    el.importFileInput.addEventListener('change', function () {
      var file = el.importFileInput.files && el.importFileInput.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function (ev) {
        el.rosterTextarea.value = String(ev.target.result || '');
        saveRosterFromTextarea();
      };
      reader.readAsText(file, 'utf-8');
      el.importFileInput.value = '';
    });

    el.exportHistoryBtn.addEventListener('click', function () {
      var cls = Storage.getActiveClass(state);
      if (!cls.history || cls.history.length === 0) {
        showToast('暂无可导出的抽签记录');
        return;
      }
      var csv = Storage.exportHistoryCsv(cls);
      var blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = cls.name + '_抽签记录.csv';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast('已导出 CSV 记录');
    });

    el.clearHistoryBtn.addEventListener('click', function () {
      var cls = Storage.getActiveClass(state);
      cls.history = [];
      Storage.saveState(state);
      updateHeaderAndDrawer();
      showToast('已清空本班记录');
    });

    // 人数不足弹窗
    el.poolDrawRestBtn.addEventListener('click', function () {
      var rest = pendingPoolAction ? pendingPoolAction.restCount : 1;
      closePoolDialog();
      setTimeout(function () {
        if (activeSticks.length > 0) clearSticks();
        var names = pickDrawNames(rest);
        if (names && names.length) {
          var cls = Storage.getActiveClass(state);
          var batchId = 'B' + String(Date.now()).slice(-4);
          var nowTs = Date.now();
          names.forEach(function (n) {
            if (state.settings.noRepeat && cls.drawnNames.indexOf(n) === -1) cls.drawnNames.push(n);
            cls.history.unshift({ name: n, timestamp: nowTs, batchId: batchId });
          });
          Storage.saveState(state);
          updateHeaderAndDrawer();
          ejectSticks(names);
        }
      }, 60);
    });

    el.poolResetAndDrawBtn.addEventListener('click', function () {
      var cls = Storage.getActiveClass(state);
      cls.drawnNames = [];
      Storage.saveState(state);
      updateHeaderAndDrawer();
      closePoolDialog();
      setTimeout(function () { startShake(false); }, 60);
    });

    el.poolCancelBtn.addEventListener('click', closePoolDialog);

    // 键盘快捷键
    global.addEventListener('keydown', function (ev) {
      var tag = ev.target && ev.target.tagName;
      if (tag === 'TEXTAREA' || tag === 'INPUT' || tag === 'SELECT') return;

      if (ev.key === 'Escape') {
        if (el.inspectModal.classList.contains('is-open')) closeInspect();
        else if (el.poolDialog.classList.contains('is-open')) closePoolDialog();
        else if (el.rosterDrawer.classList.contains('is-open')) closeDrawer();
      } else if (ev.key === ' ') {
        ev.preventDefault();
        if (el.inspectModal.classList.contains('is-open')) {
          closeInspect();
        } else if (phase === 'IDLE' || phase === 'LANDED') {
          startShake(false);
        }
      } else if (ev.key === 'a' || ev.key === 'A') {
        if (phase === 'LANDED') revealAllWave();
      } else if (ev.key === 'r' || ev.key === 'R') {
        if (phase === 'LANDED') clearSticks();
      }
    });

    // 视口变化时重新计算已落定签子位置
    global.addEventListener('resize', function () {
      if (activeSticks.length === 0 || phase !== 'LANDED') return;
      var slots = computeLayout(activeSticks.length);
      activeSticks.forEach(function (s, i) {
        if (!slots[i]) return;
        s.slotPos = slots[i];
        s.el.style.transform = 'translate(' + slots[i].x + 'px,' + slots[i].y + 'px) scale(' + slots[i].scale + ') rotate(' + slots[i].rot + 'deg)';
      });
    });
  }

  function init() {
    cacheElements();
    Particles.init($('particleCanvas'));
    updateSoundUI();
    updateHeaderAndDrawer();
    updateButtons();
    bindEvents();
    probeOptionalAssets();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);
