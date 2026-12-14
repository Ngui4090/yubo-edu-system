// 平台全局配置与工具函数
export const PLATFORM_CONFIG = {
  // 'supabase' = 统一云端模式（育博系统 + Delta Scholar Ops + Shopkeeper Math 共用同一新加坡 Supabase 数据库）
  // 'local' = 离线本地兜底模式（绝不触碰旧版线上 Firebase pokemon-classroom-2）
  DATA_MODE: 'supabase',

  APP_NAME: '宝可梦趣味学习与互动平台',
  SYNTHETIC_EMAIL_DOMAIN: 'school.local',

  // 统一新加坡 Supabase 云端数据库配置
  supabaseConfig: {
    url: 'https://miqqybmwkoojbqqdpzdv.supabase.co',
    publishableKey: 'sb_publishable_kep5-CAChp2ifjLnzy12Lg_xIAeD7cq'
  },

  // 正式上线切换 DATA_MODE = 'firebase' 时填写
  firebaseConfig: {
    apiKey: '',
    authDomain: '',
    databaseURL: '',
    projectId: '',
    storageBucket: '',
    messagingSenderId: '',
    appId: ''
  },

  // Netlify Functions 端点
  endpoints: {
    adminUsers: '/.netlify/functions/admin-users',
    r2Presign: '/.netlify/functions/r2-presign'
  }
};

export const GRADES = [
  { id: 'Y1', label: 'Year 1（一年级）', short: 'Year 1' },
  { id: 'Y2', label: 'Year 2（二年级）', short: 'Year 2' },
  { id: 'Y3', label: 'Year 3（三年级）', short: 'Year 3' },
  { id: 'Y4', label: 'Year 4（四年级）', short: 'Year 4' },
  { id: 'Y5', label: 'Year 5（五年级）', short: 'Year 5' },
  { id: 'Y6', label: 'Year 6（六年级）', short: 'Year 6' },
  { id: 'F1', label: 'Form 1（初一）', short: 'Form 1' },
  { id: 'F2', label: 'Form 2（初二）', short: 'Form 2' },
  { id: 'F3', label: 'Form 3（初三）', short: 'Form 3' }
];

export const SUBJECTS = [
  { id: '华文', label: '华文', icon: '🀄', color: '#E74C3C' },
  { id: '马来文', label: '马来文', icon: '🇲🇾', color: '#F39C12' },
  { id: '英文', label: '英文', icon: '🔤', color: '#3498DB' },
  { id: '数学', label: '数学', icon: '➗', color: '#9B59B6' },
  { id: '科学', label: '科学', icon: '🔬', color: '#27AE60' }
];

export const AUDIENCE_OPTIONS = [
  { id: 'student', label: '🎮 仅学生游戏大厅' },
  { id: 'teacher', label: '🧰 仅老师课堂工具箱' },
  { id: 'both', label: '🌟 师生双端可见' }
];

export const TOOLBOX_CATEGORIES = [
  { id: 'classroom_tool', label: '🧰 课堂工具' },
  { id: 'rollcall_tool', label: '🎯 点名工具' },
  { id: 'classroom_game', label: '🎮 课堂游戏' }
];

export function inferToolboxCategory(item) {
  if (!item) return 'classroom_game';
  if (TOOLBOX_CATEGORIES.some(c => c.id === item.toolboxCategory)) {
    return item.toolboxCategory;
  }
  const id = String(item.id || '');
  const url = String(item.url || '').toLowerCase();
  const title = String(item.title || '');
  if (id.startsWith('p4_') || url.startsWith('page_')) return 'classroom_tool';
  if (url.includes('picker') || title.includes('点名') || title.includes('探照灯') || title.includes('抽答')) {
    return 'rollcall_tool';
  }
  return 'classroom_game';
}

export function getGradeLabel(gradeId) {
  return GRADES.find(g => g.id === gradeId)?.label || gradeId || '未分配';
}

export function getGradeShort(gradeId) {
  return GRADES.find(g => g.id === gradeId)?.short || gradeId || '-';
}

export function getNextGrade(gradeId) {
  const idx = GRADES.findIndex(g => g.id === gradeId);
  if (idx === -1 || idx >= GRADES.length - 1) return null;
  return GRADES[idx + 1].id;
}

/**
 * 将「年级 + 姓名」编码为合法且唯一的 Firebase 合成邮箱
 * 支持中文、马来文、英文、空格及数字后缀（如 "陈小明" -> "g_y4_e99988e5b08fe6988e@school.local"）
 */
export function encodeStudentEmail(grade, name) {
  const cleanGrade = String(grade || '').trim().toLowerCase();
  const cleanName = String(name || '').trim().toLowerCase().replace(/\s+/g, '');
  const bytes = new TextEncoder().encode(cleanName);
  let hex = '';
  for (const b of bytes) hex += b.toString(16).padStart(2, '0');
  return `g_${cleanGrade}_${hex}@${PLATFORM_CONFIG.SYNTHETIC_EMAIL_DOMAIN}`;
}

export function encodeStaffEmail(username) {
  const clean = String(username || '').trim().toLowerCase();
  if (clean.includes('@')) return clean;
  return `${clean}@${PLATFORM_CONFIG.SYNTHETIC_EMAIL_DOMAIN}`;
}

export function formatDuration(totalSeconds) {
  const sec = Math.max(0, Math.floor(totalSeconds || 0));
  if (sec < 60) return `${sec} 秒`;
  const mins = Math.floor(sec / 60);
  const remSec = sec % 60;
  if (mins < 60) return remSec > 0 ? `${mins} 分 ${remSec} 秒` : `${mins} 分钟`;
  const hrs = Math.floor(mins / 60);
  const remMin = mins % 60;
  return `${hrs} 小时 ${remMin} 分`;
}

export function formatTimeAgo(ts) {
  if (!ts) return '从未登录';
  const diff = Date.now() - ts;
  if (diff < 60000) return '刚刚';
  if (diff < 3600000) return `${Math.floor(diff / 60000)} 分钟前`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)} 小时前`;
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function getTodayStr(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function countActiveDaysLast7(dailyMap = {}) {
  let count = 0;
  const now = new Date();
  for (let i = 0; i < 7; i++) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    if (dailyMap[getTodayStr(d)]) count++;
  }
  return count;
}

export const POKEMON_NAMES = {
  pet1: { base: '杰尼龟', final: '水箭龟' },
  pet2: { base: '小火龙', final: '喷火龙' },
  pet3: { base: '妙蛙种子', final: '妙蛙花' },
  pet4: { base: '皮卡丘', final: '雷丘' },
  pet5: { base: '走路草', final: '霸王花' },
  pet6: { base: '利欧路', final: '路卡利欧' },
  pet7: { base: '藤藤蛇', final: '君主蛇' },
  pet8: { base: '火球鼠', final: '火暴兽' },
  pet9: { base: '木守宫', final: '蜥蜴王' },
  pet10: { base: '火稚鸡', final: '火焰鸡' },
  pet11: { base: '水跃鱼', final: '巨沼怪' },
  pet12: { base: '刺尾虫', final: '狩猎凤蝶' },
  pet13: { base: '青绵鸟', final: '七夕青鸟' },
  pet14: { base: '拉鲁拉丝', final: '沙奈朵' },
  pet15: { base: '怨影娃娃', final: '诅咒娃娃' },
  pet16: { base: '小火焰猴', final: '烈焰猴' },
  pet17: { base: '波加曼', final: '帝王拿波' },
  pet18: { base: '虫宝包', final: '保姆虫' },
  pet19: { base: '小猫怪', final: '伦琴猫' },
  pet20: { base: '圆陆鲨', final: '烈咬陆鲨' },
  pet21: { base: '百合根娃娃', final: '裙儿小姐' },
  pet22: { base: '甜竹竹', final: '甜冷美后' },
  pet23: { base: '火斑喵', final: '炽焰咆哮虎' },
  pet24: { base: '木木枭', final: '狙射树枭' },
  pet25: { base: '黏黏宝', final: '黏美龙' },
  pet26: { base: '粉蝶虫', final: '彩粉蝶' },
  pet27: { base: '小箭雀', final: '烈箭鹰' },
  pet28: { base: '呱呱泡蛙', final: '甲贺忍蛙' },
  pet29: { base: '火狐狸', final: '妖火红狐' },
  pet30: { base: '单卵细胞球', final: '人造细胞卵' },
  pet31: { base: '独角虫', final: '大针蜂' },
  pet32: { base: '蚊香蝌蚪', final: '蚊香泳士' },
  pet33: { base: '单首龙', final: '三首恶龙' },
  pet34: { base: '迷布莉姆', final: '布莉姆温' },
  pet35: { base: '墨海马', final: '刺龙王' },
  pet36: { base: '鸭嘴宝宝', final: '鸭嘴炎兽' },
  pet37: { base: '橡实果', final: '狡猾天狗' },
  pet38: { base: '迷你龙', final: '快龙' },
  pet39: { base: '毽子草', final: '毽子棉' },
  pet40: { base: '新叶喵', final: '魔幻假面喵' },
  pet41: { base: '烛光灵', final: '水晶灯火灵' },
  pet42: { base: '炎兔儿', final: '闪焰王牌' },
  pet43: { base: '球球海狮', final: '西狮海壬' },
  pet44: { base: '咩利羊', final: '电龙' },
  pet45: { base: '布拨', final: '巴布土拨' },
  pet46: { base: '小碎钻', final: '蒂安希' },
  pet47: { base: '迷你冰', final: '双倍多多冰' },
  pet48: { base: '哥德宝宝', final: '哥德小姐' },
  pet49: { base: '多龙梅西亚', final: '多龙巴鲁托' },
  pet50: { base: '花蓓蓓', final: '花洁夫人' }
};

export function buildPetDatabase(count = 50) {
  const list = [];
  for (let i = 1; i <= count; i++) {
    const id = `pet${i}`;
    const info = POKEMON_NAMES[id] || { base: `宝可梦 ${i} 号`, final: `宝可梦 ${i} 号` };
    list.push({
      id,
      num: i,
      teacherLabel: `${i}号`,
      name: info.base,
      finalName: info.final,
      displayName: `${info.base} · ${info.final}`,
      defaultIcon: '🐾',
      stages: {
        0: `assets/pets/pet${i}/egg.png?v=3`,
        1: `assets/pets/pet${i}/stage1.png?v=3`,
        2: `assets/pets/pet${i}/stage2.png?v=3`,
        3: `assets/pets/pet${i}/stage3.png?v=3`
      }
    });
  }
  return list;
}

export function getPetStageIndex(expValue) {
  const exp = expValue || 0;
  if (exp >= 500) return 3;
  if (exp >= 300) return 2;
  if (exp >= 100) return 1;
  return 0;
}

export function getPetStageText(stageIndex) {
  return ['阶段 1 · 精灵蛋', '阶段 2 · 初阶形态', '阶段 3 · 进阶形态', '阶段 4 · 终极进化'][stageIndex] || '阶段 1 · 精灵蛋';
}
