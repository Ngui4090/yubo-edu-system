(function (global) {
  'use strict';

  var STORAGE_KEY = 'academy_lucky_draw_sticks_v1';
  var SCHEMA_VERSION = 1;

  var DEFAULT_STUDENTS = [
    '林知夏', '陈砚秋', '周明远', '苏晚晴',
    '顾清越', '沈予安', '陆景行', '温书瑶',
    '江辞云', '许清禾', '宋望舒', '叶庭深'
  ];

  function createId(prefix) {
    return (prefix || 'id') + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }

  function defaultState() {
    return {
      schemaVersion: SCHEMA_VERSION,
      activeClassId: 'default',
      classes: [
        {
          id: 'default',
          name: '示例班级（一班）',
          students: DEFAULT_STUDENTS.slice(),
          drawnNames: [],
          history: []
        }
      ],
      settings: {
        drawCount: 1,
        noRepeat: true,
        autoReveal: false,
        soundEnabled: true
      }
    };
  }

  function parseStudentList(rawText) {
    if (!rawText || typeof rawText !== 'string') {
      return { students: [], duplicateCount: 0 };
    }
    var tokens = rawText
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .split(/[\n,，;；\t]+/g)
      .map(function (s) { return s.trim(); })
      .filter(function (s) { return s.length > 0; });

    var seen = Object.create(null);
    var students = [];
    var duplicateCount = 0;

    for (var i = 0; i < tokens.length; i++) {
      var name = tokens[i];
      if (seen[name]) {
        duplicateCount++;
        continue;
      }
      seen[name] = true;
      students.push(name);
    }

    return { students: students, duplicateCount: duplicateCount };
  }

  function normalizeState(raw) {
    var fallback = defaultState();
    if (!raw || typeof raw !== 'object') return fallback;

    var classes = Array.isArray(raw.classes) && raw.classes.length > 0
      ? raw.classes.map(function (cls, idx) {
          var students = Array.isArray(cls.students)
            ? cls.students.map(function (s) { return String(s).trim(); }).filter(Boolean)
            : [];
          var studentSet = Object.create(null);
          students.forEach(function (s) { studentSet[s] = true; });
          var drawnNames = Array.isArray(cls.drawnNames)
            ? cls.drawnNames.filter(function (s) { return studentSet[s]; })
            : [];
          var history = Array.isArray(cls.history) ? cls.history.slice(0, 300) : [];
          return {
            id: typeof cls.id === 'string' && cls.id ? cls.id : 'class_' + idx,
            name: typeof cls.name === 'string' && cls.name.trim() ? cls.name.trim() : '班级 ' + (idx + 1),
            students: students,
            drawnNames: drawnNames,
            history: history
          };
        })
      : fallback.classes;

    var activeExists = classes.some(function (c) { return c.id === raw.activeClassId; });
    var settingsRaw = raw.settings && typeof raw.settings === 'object' ? raw.settings : {};
    var drawCount = parseInt(settingsRaw.drawCount, 10);
    if (isNaN(drawCount) || drawCount < 1) drawCount = 1;
    if (drawCount > 10) drawCount = 10;

    return {
      schemaVersion: SCHEMA_VERSION,
      activeClassId: activeExists ? raw.activeClassId : classes[0].id,
      classes: classes,
      settings: {
        drawCount: drawCount,
        noRepeat: typeof settingsRaw.noRepeat === 'boolean' ? settingsRaw.noRepeat : true,
        autoReveal: typeof settingsRaw.autoReveal === 'boolean' ? settingsRaw.autoReveal : false,
        soundEnabled: typeof settingsRaw.soundEnabled === 'boolean' ? settingsRaw.soundEnabled : true
      }
    };
  }

  function loadState() {
    try {
      var text = global.localStorage.getItem(STORAGE_KEY);
      if (!text) return defaultState();
      return normalizeState(JSON.parse(text));
    } catch (e) {
      return defaultState();
    }
  }

  function saveState(state) {
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      return true;
    } catch (e) {
      return false;
    }
  }

  function getActiveClass(state) {
    for (var i = 0; i < state.classes.length; i++) {
      if (state.classes[i].id === state.activeClassId) {
        return state.classes[i];
      }
    }
    return state.classes[0];
  }

  function getRemainingStudents(cls, noRepeat) {
    if (!noRepeat) return cls.students.slice();
    var drawnSet = Object.create(null);
    for (var i = 0; i < cls.drawnNames.length; i++) {
      drawnSet[cls.drawnNames[i]] = true;
    }
    return cls.students.filter(function (s) { return !drawnSet[s]; });
  }

  function exportHistoryCsv(cls) {
    var rows = [['序号', '姓名', '抽中时间', '批次']];
    var list = cls.history || [];
    for (var i = 0; i < list.length; i++) {
      var item = list[i];
      var d = new Date(item.timestamp || Date.now());
      var timeStr = d.getFullYear() + '-' +
        String(d.getMonth() + 1).padStart(2, '0') + '-' +
        String(d.getDate()).padStart(2, '0') + ' ' +
        String(d.getHours()).padStart(2, '0') + ':' +
        String(d.getMinutes()).padStart(2, '0') + ':' +
        String(d.getSeconds()).padStart(2, '0');
      rows.push([
        String(i + 1),
        String(item.name || '').replace(/"/g, '""'),
        timeStr,
        String(item.batchId || '')
      ]);
    }
    var csv = '\uFEFF' + rows.map(function (r) {
      return r.map(function (cell) { return '"' + cell + '"'; }).join(',');
    }).join('\r\n');
    return csv;
  }

  global.LuckyStorage = {
    createId: createId,
    defaultState: defaultState,
    parseStudentList: parseStudentList,
    loadState: loadState,
    saveState: saveState,
    getActiveClass: getActiveClass,
    getRemainingStudents: getRemainingStudents,
    exportHistoryCsv: exportHistoryCsv
  };
})(window);
