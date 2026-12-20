/**
 * 育博系统 · 统一只读点名名单模块 (tools/yubo-rollcall-roster.js)
 *
 * 规则：
 * 1. 只读读取育博已创建班级和所有学生（优先 window.parent.classroomDatabase，
 *    其次 localStorage['yubo_rollcall_roster_cache_v1']，以便新标签页 ↗ 打开时仍可用）。
 * 2. 绝不写入/修改任何育博数据库、云端表或其他页面状态。
 * 3. 每次打开点名工具默认【不勾选任何学生】，由老师手动勾选或点「全选」；
 *    勾选状态与临时学生仅保留在当前工具打开会话内（不跨工具共享、不跨刷新持久化）。
 */
(function (global) {
  'use strict';

  var CACHE_KEY = 'yubo_rollcall_roster_cache_v1';

  var THEMES = {
    neon: {
      bg: '#090e18',
      panelBg: '#10182b',
      border: 'rgba(0, 255, 204, 0.32)',
      text: '#f1f5f9',
      muted: '#94a3b8',
      accent: '#00ffcc',
      accentText: '#04131c',
      chipBg: 'rgba(255, 255, 255, 0.06)',
      chipBorder: 'rgba(255, 255, 255, 0.16)',
      chipActiveBg: 'rgba(0, 255, 204, 0.2)',
      chipActiveBorder: '#00ffcc',
      inputBg: '#060a12',
      tempBg: 'rgba(255, 209, 102, 0.16)',
      tempBorder: 'rgba(255, 209, 102, 0.55)',
      tempText: '#ffd166',
      danger: '#ff6b81'
    },
    gold: {
      bg: '#160a1c',
      panelBg: '#1d0d24',
      border: 'rgba(223, 168, 55, 0.45)',
      text: '#f7e7c4',
      muted: '#c5ab7c',
      accent: '#dfa837',
      accentText: '#211202',
      chipBg: 'rgba(255, 255, 255, 0.05)',
      chipBorder: 'rgba(223, 168, 55, 0.28)',
      chipActiveBg: 'rgba(223, 168, 55, 0.24)',
      chipActiveBorder: '#ffeaa7',
      inputBg: '#0f0513',
      tempBg: 'rgba(255, 190, 92, 0.16)',
      tempBorder: 'rgba(255, 190, 92, 0.6)',
      tempText: '#ffeaa7',
      danger: '#ff7675'
    },
    spotlight: {
      bg: '#0f0e24',
      panelBg: '#181833',
      border: 'rgba(250, 204, 21, 0.35)',
      text: '#f8fafc',
      muted: '#94a3b8',
      accent: '#facc15',
      accentText: '#111827',
      chipBg: 'rgba(255, 255, 255, 0.06)',
      chipBorder: 'rgba(255, 255, 255, 0.14)',
      chipActiveBg: 'rgba(250, 204, 21, 0.22)',
      chipActiveBorder: '#facc15',
      inputBg: '#0b0a1a',
      tempBg: 'rgba(56, 189, 248, 0.16)',
      tempBorder: 'rgba(56, 189, 248, 0.5)',
      tempText: '#7dd3fc',
      danger: '#f87171'
    },
    wood: {
      bg: '#1f160f',
      panelBg: '#2b1e14',
      border: 'rgba(255, 209, 102, 0.38)',
      text: '#fff8e7',
      muted: '#d4a373',
      accent: '#ffd166',
      accentText: '#2b1100',
      chipBg: 'rgba(255, 255, 255, 0.07)',
      chipBorder: 'rgba(212, 163, 115, 0.35)',
      chipActiveBg: 'rgba(255, 209, 102, 0.24)',
      chipActiveBorder: '#ffd166',
      inputBg: '#150e09',
      tempBg: 'rgba(76, 201, 240, 0.18)',
      tempBorder: 'rgba(76, 201, 240, 0.5)',
      tempText: '#90e0ef',
      danger: '#ff758f'
    },
    paper: {
      bg: '#f7f0e2',
      panelBg: '#fcf7ed',
      border: 'rgba(143, 32, 24, 0.24)',
      text: '#2c1e16',
      muted: '#7a6350',
      accent: '#a82c24',
      accentText: '#fff8ee',
      chipBg: '#ffffff',
      chipBorder: 'rgba(143, 32, 24, 0.22)',
      chipActiveBg: 'rgba(168, 44, 36, 0.12)',
      chipActiveBorder: '#a82c24',
      inputBg: '#ffffff',
      tempBg: 'rgba(212, 166, 72, 0.16)',
      tempBorder: 'rgba(168, 120, 32, 0.45)',
      tempText: '#7d520d',
      danger: '#b91c1c'
    },
    cream: {
      bg: '#fffaf2',
      panelBg: '#ffffff',
      border: 'rgba(217, 119, 6, 0.24)',
      text: '#3b2b1e',
      muted: '#8c725c',
      accent: '#e67e22',
      accentText: '#ffffff',
      chipBg: '#fff5e6',
      chipBorder: 'rgba(217, 119, 6, 0.22)',
      chipActiveBg: 'rgba(230, 126, 34, 0.16)',
      chipActiveBorder: '#e67e22',
      inputBg: '#fffdf9',
      tempBg: 'rgba(16, 185, 129, 0.12)',
      tempBorder: 'rgba(16, 185, 129, 0.42)',
      tempText: '#047857',
      danger: '#dc2626'
    }
  };

  function getStudentKey(stu) {
    if (!stu) return '';
    return stu.uid ? ('uid:' + stu.uid) : ('name:' + String(stu.name || '').trim());
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function parseTempInput(raw) {
    return String(raw || '')
      .split(/[\n,，;；\t\s]+/)
      .map(function (s) { return s.trim(); })
      .filter(Boolean);
  }

  /**
   * 读取育博已创建的全部班级与学生名单（只读）。
   * 返回 { source: 'parent'|'cache', currentClassId: string, classes: [{ id, name, students: [{uid,name,grade,key}] }] }
   * 若完全没有育博数据，返回 null。
   */
  function loadYuboClasses() {
    // 1. 优先读取同源父窗口实时数据
    try {
      if (global.parent && global.parent !== global && global.parent.classroomDatabase) {
        var db = global.parent.classroomDatabase;
        if (Array.isArray(db.classesList) && db.classesList.length > 0) {
          var liveClasses = db.classesList.map(function (cls) {
            var arr = Array.isArray(db[cls.id]) ? db[cls.id] : [];
            var students = arr
              .filter(function (s) { return s && s.name && String(s.name).trim(); })
              .map(function (s) {
                var cleanName = String(s.name).trim();
                return {
                  uid: s.uid || '',
                  name: cleanName,
                  grade: s.grade || '',
                  key: getStudentKey({ uid: s.uid || '', name: cleanName })
                };
              });
            return {
              id: cls.id,
              name: cls.name || cls.id,
              students: students
            };
          });
          var liveCurrent = db.currentClass && liveClasses.some(function (c) { return c.id === db.currentClass; })
            ? db.currentClass
            : liveClasses[0].id;
          return { source: 'parent', currentClassId: liveCurrent, classes: liveClasses };
        }
      }
    } catch (e) {}

    // 2. 兜底读取本地只读快照（新标签页打开时使用）
    try {
      var raw = global.localStorage.getItem(CACHE_KEY);
      if (raw) {
        var snap = JSON.parse(raw);
        if (snap && Array.isArray(snap.classesList) && snap.classesList.length > 0) {
          var cachedClasses = snap.classesList.map(function (cls) {
            var arr = (snap.classes && Array.isArray(snap.classes[cls.id])) ? snap.classes[cls.id] : [];
            var students = arr
              .filter(function (s) { return s && s.name && String(s.name).trim(); })
              .map(function (s) {
                var cleanName = String(s.name).trim();
                return {
                  uid: s.uid || '',
                  name: cleanName,
                  grade: s.grade || '',
                  key: getStudentKey({ uid: s.uid || '', name: cleanName })
                };
              });
            return {
              id: cls.id,
              name: cls.name || cls.id,
              students: students
            };
          });
          var cachedCurrent = snap.currentClass && cachedClasses.some(function (c) { return c.id === snap.currentClass; })
            ? snap.currentClass
            : cachedClasses[0].id;
          return { source: 'cache', currentClassId: cachedCurrent, classes: cachedClasses };
        }
      }
    } catch (e) {}

    return null;
  }

  /**
   * 仅在当前页面内存（单次打开会话）中管理勾选状态与临时学生。
   * 每次打开点名工具都会重新初始化：默认全部【不勾选】。
   */
  function createSessionStore(yuboData) {
    var data = yuboData || { source: 'none', currentClassId: '', classes: [] };
    var classes = data.classes || [];
    var activeClassId = (data.currentClassId && classes.some(function (c) { return c.id === data.currentClassId; }))
      ? data.currentClassId
      : (classes[0] ? classes[0].id : '');

    // 每个班级独立的内存勾选 Set（默认空集合 = 默认不勾选）
    var selectedMap = Object.create(null);
    // 每个班级独立的内存临时学生 [{ id, name, checked }]
    var tempMap = Object.create(null);

    function getClass(classId) {
      var id = classId || activeClassId;
      for (var i = 0; i < classes.length; i++) {
        if (classes[i].id === id) return classes[i];
      }
      return classes[0] || null;
    }

    function getSelectedSet(classId) {
      var id = classId || activeClassId;
      if (!selectedMap[id]) selectedMap[id] = Object.create(null);
      return selectedMap[id];
    }

    function getTempList(classId) {
      var id = classId || activeClassId;
      if (!tempMap[id]) tempMap[id] = [];
      return tempMap[id];
    }

    function setActiveClass(classId) {
      if (classes.some(function (c) { return c.id === classId; })) {
        activeClassId = classId;
      }
      return getClass(activeClassId);
    }

    function toggleStudent(classId, key, checked) {
      var set = getSelectedSet(classId);
      if (checked === undefined) {
        if (set[key]) delete set[key];
        else set[key] = true;
      } else if (checked) {
        set[key] = true;
      } else {
        delete set[key];
      }
    }

    function selectAll(classId, onlyKeys) {
      var cls = getClass(classId);
      var set = getSelectedSet(classId);
      if (Array.isArray(onlyKeys)) {
        onlyKeys.forEach(function (k) { set[k] = true; });
        return;
      }
      if (cls) {
        cls.students.forEach(function (s) { set[s.key] = true; });
      }
      getTempList(classId).forEach(function (t) { t.checked = true; });
    }

    function clearAll(classId, onlyKeys) {
      var set = getSelectedSet(classId);
      if (Array.isArray(onlyKeys)) {
        onlyKeys.forEach(function (k) { delete set[k]; });
        return;
      }
      Object.keys(set).forEach(function (k) { delete set[k]; });
      getTempList(classId).forEach(function (t) { t.checked = false; });
    }

    function invertAll(classId, onlyKeys) {
      var cls = getClass(classId);
      var set = getSelectedSet(classId);
      if (Array.isArray(onlyKeys)) {
        onlyKeys.forEach(function (k) {
          if (set[k]) delete set[k];
          else set[k] = true;
        });
        return;
      }
      if (cls) {
        cls.students.forEach(function (s) {
          if (set[s.key]) delete set[s.key];
          else set[s.key] = true;
        });
      }
      getTempList(classId).forEach(function (t) { t.checked = !t.checked; });
    }

    function addTempNames(classId, rawText) {
      var names = parseTempInput(rawText);
      if (!names.length) return 0;
      var list = getTempList(classId);
      var added = 0;
      names.forEach(function (name) {
        // 避免和当前临时列表完全重名
        var exists = list.some(function (t) { return t.name === name; });
        if (!exists) {
          list.push({
            id: 'tmp_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6),
            name: name,
            checked: true
          });
          added++;
        }
      });
      return added;
    }

    function toggleTemp(classId, tempId) {
      var list = getTempList(classId);
      for (var i = 0; i < list.length; i++) {
        if (list[i].id === tempId) {
          list[i].checked = !list[i].checked;
          break;
        }
      }
    }

    function removeTemp(classId, tempId) {
      var id = classId || activeClassId;
      tempMap[id] = getTempList(id).filter(function (t) { return t.id !== tempId; });
    }

    function getCounts(classId) {
      var cls = getClass(classId);
      var set = getSelectedSet(classId);
      var temps = getTempList(classId);
      var classTotal = cls ? cls.students.length : 0;
      var classSelected = cls ? cls.students.filter(function (s) { return !!set[s.key]; }).length : 0;
      var tempSelected = temps.filter(function (t) { return t.checked; }).length;
      return {
        classTotal: classTotal,
        classSelected: classSelected,
        tempTotal: temps.length,
        tempSelected: tempSelected,
        totalSelected: classSelected + tempSelected,
        totalAvailable: classTotal + temps.length
      };
    }

    function getSelectedNames(classId) {
      var cls = getClass(classId);
      var set = getSelectedSet(classId);
      var names = [];
      if (cls) {
        cls.students.forEach(function (s) {
          if (set[s.key]) names.push(s.name);
        });
      }
      getTempList(classId).forEach(function (t) {
        if (t.checked && t.name) names.push(t.name);
      });
      return names;
    }

    function getActiveLabel() {
      var cls = getClass(activeClassId);
      var counts = getCounts(activeClassId);
      if (!cls) return '暂无班级';
      return cls.name + ' (' + counts.totalSelected + '/' + counts.totalAvailable + ')';
    }

    return {
      source: data.source,
      classes: classes,
      getActiveClassId: function () { return activeClassId; },
      getActiveClass: function () { return getClass(activeClassId); },
      getClass: getClass,
      setActiveClass: setActiveClass,
      getSelectedSet: getSelectedSet,
      getTempList: getTempList,
      toggleStudent: toggleStudent,
      selectAll: selectAll,
      clearAll: clearAll,
      invertAll: invertAll,
      addTempNames: addTempNames,
      toggleTemp: toggleTemp,
      removeTemp: removeTemp,
      getCounts: getCounts,
      getSelectedNames: getSelectedNames,
      getActiveLabel: getActiveLabel
    };
  }

  /**
   * 注入公共样式（仅注入一次）
   */
  function ensureStyles() {
    if (document.getElementById('yubo-rollcall-styles')) return;
    var style = document.createElement('style');
    style.id = 'yubo-rollcall-styles';
    style.textContent = [
      '.yrr-panel{display:flex;flex-direction:column;gap:10px;color:var(--yrr-text);font-family:"PingFang SC","Microsoft YaHei",sans-serif;font-size:13px;line-height:1.4;}',
      '.yrr-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap;}',
      '.yrr-select{flex:1;min-width:140px;padding:7px 10px;border-radius:9px;border:1.5px solid var(--yrr-border);background:var(--yrr-input-bg);color:var(--yrr-text);font-size:13px;font-weight:700;outline:none;cursor:pointer;}',
      '.yrr-badge{font-size:12px;font-weight:800;padding:4px 10px;border-radius:999px;background:var(--yrr-chip-active-bg);border:1px solid var(--yrr-chip-active-border);color:var(--yrr-text);white-space:nowrap;}',
      '.yrr-search{flex:1;min-width:120px;padding:6px 10px;border-radius:8px;border:1px solid var(--yrr-border);background:var(--yrr-input-bg);color:var(--yrr-text);font-size:12.5px;outline:none;}',
      '.yrr-mini-btn{padding:5px 10px !important;border-radius:8px !important;border:1px solid var(--yrr-border) !important;background:var(--yrr-chip-bg) !important;color:var(--yrr-text) !important;font-size:12px !important;font-weight:700 !important;cursor:pointer !important;box-shadow:none !important;transition:all 0.15s;}',
      '.yrr-mini-btn:hover{border-color:var(--yrr-accent) !important;background:var(--yrr-chip-active-bg) !important;}',
      '.yrr-mini-btn.yrr-primary{background:var(--yrr-accent) !important;color:var(--yrr-accent-text) !important;border-color:var(--yrr-accent) !important;}',
      '.yrr-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(108px,1fr));gap:7px;max-height:240px;overflow-y:auto;padding:8px;border-radius:10px;border:1px solid var(--yrr-border);background:var(--yrr-bg);}',
      '.yrr-chip{display:flex;align-items:center;gap:6px;padding:6px 8px;border-radius:8px;border:1.5px solid var(--yrr-chip-border);background:var(--yrr-chip-bg);color:var(--yrr-text);cursor:pointer;user-select:none;transition:all 0.14s;min-width:0;}',
      '.yrr-chip:hover{border-color:var(--yrr-accent);}',
      '.yrr-chip.is-checked{background:var(--yrr-chip-active-bg);border-color:var(--yrr-chip-active-border);font-weight:800;}',
      '.yrr-chip input{width:15px;height:15px;margin:0;accent-color:var(--yrr-accent);cursor:pointer;flex:0 0 auto;}',
      '.yrr-chip-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12.5px;}',
      '.yrr-empty{grid-column:1/-1;text-align:center;color:var(--yrr-muted);padding:18px 8px;font-size:12.5px;}',
      '.yrr-temp-box{border-top:1px dashed var(--yrr-border);padding-top:9px;display:flex;flex-direction:column;gap:7px;}',
      '.yrr-temp-label{font-size:12px;color:var(--yrr-muted);font-weight:700;}',
      '.yrr-temp-list{display:flex;flex-wrap:wrap;gap:6px;}',
      '.yrr-temp-pill{display:inline-flex;align-items:center;gap:5px;padding:4px 8px;border-radius:999px;border:1px solid var(--yrr-temp-border);background:var(--yrr-temp-bg);color:var(--yrr-temp-text);font-size:12px;font-weight:700;cursor:pointer;}',
      '.yrr-temp-pill.is-off{opacity:0.45;text-decoration:line-through;}',
      '.yrr-temp-del{background:none !important;border:none !important;color:var(--yrr-danger) !important;padding:0 2px !important;margin:0 !important;font-size:13px !important;line-height:1 !important;cursor:pointer !important;box-shadow:none !important;font-weight:900 !important;}',
      '.yrr-tip{font-size:11.5px;color:var(--yrr-muted);}'
    ].join('\n');
    document.head.appendChild(style);
  }

  /**
   * 渲染统一勾选名单面板到指定容器
   * options: {
   *   store, theme, showClassSelect, maxHeight, onChange, onClassChange
   * }
   */
  function renderChecklistPanel(container, options) {
    if (!container) return null;
    ensureStyles();
    var opts = options || {};
    var store = opts.store;
    var theme = THEMES[opts.theme] || THEMES.neon;
    var searchKeyword = '';

    var root = document.createElement('div');
    root.className = 'yrr-panel';
    root.style.setProperty('--yrr-bg', theme.bg);
    root.style.setProperty('--yrr-panel-bg', theme.panelBg);
    root.style.setProperty('--yrr-border', theme.border);
    root.style.setProperty('--yrr-text', theme.text);
    root.style.setProperty('--yrr-muted', theme.muted);
    root.style.setProperty('--yrr-accent', theme.accent);
    root.style.setProperty('--yrr-accent-text', theme.accentText);
    root.style.setProperty('--yrr-chip-bg', theme.chipBg);
    root.style.setProperty('--yrr-chip-border', theme.chipBorder);
    root.style.setProperty('--yrr-chip-active-bg', theme.chipActiveBg);
    root.style.setProperty('--yrr-chip-active-border', theme.chipActiveBorder);
    root.style.setProperty('--yrr-input-bg', theme.inputBg);
    root.style.setProperty('--yrr-temp-bg', theme.tempBg);
    root.style.setProperty('--yrr-temp-border', theme.tempBorder);
    root.style.setProperty('--yrr-temp-text', theme.tempText);
    root.style.setProperty('--yrr-danger', theme.danger);

    container.innerHTML = '';
    container.appendChild(root);

    function emitChange() {
      if (typeof opts.onChange === 'function') {
        opts.onChange(store.getSelectedNames(), store.getActiveClass(), store.getCounts());
      }
    }

    function renderInner() {
      var cls = store.getActiveClass();
      var classId = store.getActiveClassId();
      var selectedSet = store.getSelectedSet(classId);
      var temps = store.getTempList(classId);
      var counts = store.getCounts(classId);
      var kw = searchKeyword.trim().toLowerCase();

      var filteredStudents = (cls ? cls.students : []).filter(function (s) {
        if (!kw) return true;
        return s.name.toLowerCase().includes(kw);
      });

      var classRowHtml = '';
      if (opts.showClassSelect !== false) {
        var optionsHtml = store.classes.map(function (c) {
          var cCounts = store.getCounts(c.id);
          var sel = c.id === classId ? ' selected' : '';
          return '<option value="' + escapeHtml(c.id) + '"' + sel + '>' +
            escapeHtml(c.name) + '（已选 ' + cCounts.totalSelected + '/' + cCounts.totalAvailable + '）</option>';
        }).join('');
        classRowHtml =
          '<div class="yrr-row">' +
            '<select class="yrr-select" data-role="class-select">' + optionsHtml + '</select>' +
            '<span class="yrr-badge" data-role="count-badge">已选 ' + counts.totalSelected + ' / 共 ' + counts.totalAvailable + ' 人</span>' +
          '</div>';
      } else {
        classRowHtml =
          '<div class="yrr-row" style="justify-content:space-between;">' +
            '<span class="yrr-tip">默认不勾选，请手动勾选或点「全选」</span>' +
            '<span class="yrr-badge" data-role="count-badge">已选 ' + counts.totalSelected + ' / 共 ' + counts.totalAvailable + ' 人</span>' +
          '</div>';
      }

      var gridStyle = opts.maxHeight ? ' style="max-height:' + escapeHtml(opts.maxHeight) + ';"' : '';
      var studentHtml = '';
      if (!cls || cls.students.length === 0) {
        studentHtml = '<div class="yrr-empty">该班级暂时没有学生，可在下方「临时输入框」添加。</div>';
      } else if (!filteredStudents.length) {
        studentHtml = '<div class="yrr-empty">没有匹配「' + escapeHtml(searchKeyword) + '」的学生。</div>';
      } else {
        studentHtml = filteredStudents.map(function (s) {
          var checked = !!selectedSet[s.key];
          return '<label class="yrr-chip' + (checked ? ' is-checked' : '') + '" data-key="' + escapeHtml(s.key) + '">' +
            '<input type="checkbox"' + (checked ? ' checked' : '') + ' data-role="stu-chk" data-key="' + escapeHtml(s.key) + '" />' +
            '<span class="yrr-chip-name" title="' + escapeHtml(s.name) + '">' + escapeHtml(s.name) + '</span>' +
          '</label>';
        }).join('');
      }

      var tempPillsHtml = temps.map(function (t) {
        return '<span class="yrr-temp-pill' + (t.checked ? '' : ' is-off') + '" data-role="temp-toggle" data-id="' + escapeHtml(t.id) + '" title="点击切换勾选">' +
          '<span>' + (t.checked ? '✓ ' : '') + escapeHtml(t.name) + '</span>' +
          '<button type="button" class="yrr-temp-del" data-role="temp-del" data-id="' + escapeHtml(t.id) + '" title="移除">×</button>' +
        '</span>';
      }).join('');

      root.innerHTML =
        classRowHtml +
        '<div class="yrr-row">' +
          '<input type="text" class="yrr-search" data-role="search" placeholder="搜索学生姓名..." value="' + escapeHtml(searchKeyword) + '" />' +
          '<button type="button" class="yrr-mini-btn yrr-primary" data-role="select-all">全选</button>' +
          '<button type="button" class="yrr-mini-btn" data-role="clear-all">全不选</button>' +
          '<button type="button" class="yrr-mini-btn" data-role="invert-all">反选</button>' +
        '</div>' +
        '<div class="yrr-grid"' + gridStyle + '>' + studentHtml + '</div>' +
        '<div class="yrr-temp-box">' +
          '<div class="yrr-temp-label">➕ 临时添加学生（支持逗号/空格一次加多个，不影响育博正式班级）：</div>' +
          '<div class="yrr-row">' +
            '<input type="text" class="yrr-search" data-role="temp-input" placeholder="例如：试听生小明 小红" />' +
            '<button type="button" class="yrr-mini-btn yrr-primary" data-role="temp-add">添加</button>' +
          '</div>' +
          (tempPillsHtml ? '<div class="yrr-temp-list">' + tempPillsHtml + '</div>' : '') +
        '</div>';

      // Bind events
      var classSelect = root.querySelector('[data-role="class-select"]');
      if (classSelect) {
        classSelect.addEventListener('change', function (e) {
          store.setActiveClass(e.target.value);
          searchKeyword = '';
          renderInner();
          if (typeof opts.onClassChange === 'function') {
            opts.onClassChange(store.getActiveClass(), store.getSelectedNames(), store.getCounts());
          }
          emitChange();
        });
      }

      var searchEl = root.querySelector('[data-role="search"]');
      if (searchEl) {
        searchEl.addEventListener('input', function (e) {
          var val = e.target.value;
          var pos = e.target.selectionStart;
          searchKeyword = val;
          renderInner();
          var next = root.querySelector('[data-role="search"]');
          if (next) {
            next.focus();
            try { next.setSelectionRange(pos, pos); } catch (err) {}
          }
        });
      }

      root.querySelector('[data-role="select-all"]').addEventListener('click', function () {
        store.selectAll(classId);
        renderInner();
        emitChange();
      });
      root.querySelector('[data-role="clear-all"]').addEventListener('click', function () {
        store.clearAll(classId);
        renderInner();
        emitChange();
      });
      root.querySelector('[data-role="invert-all"]').addEventListener('click', function () {
        store.invertAll(classId);
        renderInner();
        emitChange();
      });

      root.querySelectorAll('[data-role="stu-chk"]').forEach(function (chk) {
        chk.addEventListener('change', function (e) {
          var key = e.target.getAttribute('data-key');
          store.toggleStudent(classId, key, e.target.checked);
          var label = e.target.closest('.yrr-chip');
          if (label) label.classList.toggle('is-checked', e.target.checked);
          var badge = root.querySelector('[data-role="count-badge"]');
          var c = store.getCounts(classId);
          if (badge) badge.textContent = '已选 ' + c.totalSelected + ' / 共 ' + c.totalAvailable + ' 人';
          // Also update current option label if dropdown exists
          var sel = root.querySelector('[data-role="class-select"]');
          if (sel && sel.selectedOptions && sel.selectedOptions[0] && cls) {
            sel.selectedOptions[0].textContent = cls.name + '（已选 ' + c.totalSelected + '/' + c.totalAvailable + '）';
          }
          emitChange();
        });
      });

      var tempInput = root.querySelector('[data-role="temp-input"]');
      var doAddTemp = function () {
        if (!tempInput) return;
        var added = store.addTempNames(classId, tempInput.value);
        if (added > 0) {
          tempInput.value = '';
          renderInner();
          emitChange();
        }
      };
      root.querySelector('[data-role="temp-add"]').addEventListener('click', doAddTemp);
      if (tempInput) {
        tempInput.addEventListener('keydown', function (e) {
          if (e.key === 'Enter') {
            e.preventDefault();
            doAddTemp();
          }
        });
      }

      root.querySelectorAll('[data-role="temp-toggle"]').forEach(function (pill) {
        pill.addEventListener('click', function (e) {
          if (e.target.closest('[data-role="temp-del"]')) return;
          store.toggleTemp(classId, pill.getAttribute('data-id'));
          renderInner();
          emitChange();
        });
      });
      root.querySelectorAll('[data-role="temp-del"]').forEach(function (btn) {
        btn.addEventListener('click', function (e) {
          e.stopPropagation();
          store.removeTemp(classId, btn.getAttribute('data-id'));
          renderInner();
          emitChange();
        });
      });
    }

    renderInner();

    return {
      refresh: renderInner,
      getSelectedNames: function () { return store.getSelectedNames(); }
    };
  }

  global.YuboRollcallRoster = {
    loadYuboClasses: loadYuboClasses,
    createSessionStore: createSessionStore,
    renderChecklistPanel: renderChecklistPanel,
    parseTempInput: parseTempInput
  };
})(window);
