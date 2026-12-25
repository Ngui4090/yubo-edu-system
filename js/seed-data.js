// 演示模式预置种子数据（已自动导入 Mutiara Rini 真实班级/学生/商店数据 + 17 款游戏工具）
import { encodeStudentEmail, encodeStaffEmail, getTodayStr } from './config.js';
import { MUTIARA_RINI_CLASSROOM_DB } from './mutiara-rini-data.js';

export function inferGradeFromClassName(name = '') {
  const upper = String(name).toUpperCase();
  const mP = upper.match(/(?:^|[^A-Z])(?:P|Y|YEAR)\s*([1-6])(?:\b|$)/);
  if (mP) return 'Y' + mP[1];
  const mF = upper.match(/(?:^|[^A-Z])(?:F|FORM)\s*([1-3])(?:\b|$)/);
  if (mF) return 'F' + mF[1];
  return 'Y4';
}

export function buildImportedClassroomState(rawDb, baseUsers = {}, defaultPassword = '123456') {
  const users = {};
  Object.values(baseUsers).forEach(u => {
    if (u && u.role !== 'student') {
      users[u.uid] = { ...u };
    }
  });

  const existingStuByUid = {};
  Object.values(baseUsers).forEach(u => {
    if (u && u.role === 'student') existingStuByUid[u.uid] = u;
  });

  const usedEmails = new Set(Object.values(users).map(u => u.email));
  const rawClasses = Array.isArray(rawDb?.classesList) ? rawDb.classesList : [];

  const classroomDatabase = {
    currentClass: rawDb?.currentClass || (rawClasses[0]?.id || ''),
    classesList: [],
    customShopItems: Array.isArray(rawDb?.customShopItems)
      ? JSON.parse(JSON.stringify(rawDb.customShopItems))
      : []
  };

  let studentCount = 0;

  rawClasses.forEach(cls => {
    if (!cls || !cls.id) return;
    const clsGrade = cls.grade || inferGradeFromClassName(cls.name);
    classroomDatabase.classesList.push({ id: cls.id, name: cls.name, grade: clsGrade });

    const srcArr = Array.isArray(rawDb[cls.id]) ? rawDb[cls.id] : [];
    const normalizedArr = srcArr.map((st, idx) => {
      const clone = JSON.parse(JSON.stringify(st || {}));
      const cleanName = String(clone.name || `学生${idx + 1}`).trim();
      const stuGrade = clone.grade || clsGrade;
      const uid = clone.uid || `stu_${String(cls.id).replace(/[^a-zA-Z0-9]/g, '')}_${clone.id ?? idx}`;
      const scoreNum = Number(clone.score);
      const expNum = Number(clone.exp);
      const codex = (clone.codex && typeof clone.codex === 'object') ? clone.codex : {};
      const showcasePetId = clone.showcasePetId || clone.petTypeId || Object.keys(codex)[0] || null;
      const ownedStages = (showcasePetId && Array.isArray(codex[showcasePetId]) && codex[showcasePetId].length)
        ? codex[showcasePetId]
        : [0];
      const showcaseStage = typeof clone.showcaseStage === 'number'
        ? clone.showcaseStage
        : (typeof clone.displayStage === 'number' ? clone.displayStage : Math.max(...ownedStages));

      const normalizedStu = {
        ...clone,
        id: clone.id ?? (Date.now() + idx),
        uid,
        name: cleanName,
        grade: stuGrade,
        score: Number.isFinite(scoreNum) ? scoreNum : 0,
        exp: Number.isFinite(expNum) ? expNum : 0,
        hp: typeof clone.hp === 'number' ? clone.hp : 100,
        fullness: typeof clone.fullness === 'number' ? clone.fullness : 100,
        petTypeId: clone.petTypeId || null,
        showcasePetId,
        showcaseStage,
        inventory: {
          bread: 0,
          pizza: 0,
          potion: 0,
          biscuit: 0,
          snackVoucher: 0,
          gameCard: 0,
          doubleBuff: 0,
          ...(clone.inventory || {})
        },
        codex
      };

      let email = encodeStudentEmail(stuGrade, cleanName);
      if (usedEmails.has(email)) {
        email = encodeStudentEmail(stuGrade, `${cleanName}_${idx + 1}`);
      }
      usedEmails.add(email);

      const prev = existingStuByUid[uid];
      users[uid] = {
        uid,
        role: 'student',
        name: cleanName,
        grade: stuGrade,
        classId: cls.id,
        email,
        password: prev?.password || defaultPassword,
        lastLoginAt: prev?.lastLoginAt || 0
      };

      studentCount++;
      return normalizedStu;
    });

    classroomDatabase[cls.id] = normalizedArr;
  });

  if (!classroomDatabase.classesList.some(c => c.id === classroomDatabase.currentClass)) {
    classroomDatabase.currentClass = classroomDatabase.classesList[0]?.id || '';
  }

  return {
    users,
    classroomDatabase,
    classCount: classroomDatabase.classesList.length,
    studentCount,
    shopItemCount: classroomDatabase.customShopItems.length
  };
}

function makeDemoComicSvg(title, subtitle, bg1, bg2, emoji, pageNum) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1000" viewBox="0 0 800 1000">
    <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${bg1}"/><stop offset="100%" stop-color="${bg2}"/></linearGradient></defs>
    <rect width="800" height="1000" rx="32" fill="url(#g)"/>
    <rect x="36" y="36" width="728" height="928" rx="24" fill="#FFFDF9" stroke="#5A3E2D" stroke-width="10"/>
    <rect x="70" y="76" width="220" height="54" rx="27" fill="#F5B041" stroke="#5A3E2D" stroke-width="5"/>
    <text x="180" y="112" text-anchor="middle" font-size="24" font-weight="900" fill="#3C281E">第 ${pageNum} 页 · 漫画笔记</text>
    <text x="400" y="360" text-anchor="middle" font-size="160">${emoji}</text>
    <rect x="80" y="470" width="640" height="160" rx="24" fill="#EBF5FB" stroke="#5A3E2D" stroke-width="6"/>
    <text x="400" y="540" text-anchor="middle" font-size="40" font-weight="900" fill="#3C281E">${title}</text>
    <text x="400" y="595" text-anchor="middle" font-size="26" font-weight="700" fill="#5D6D7E">${subtitle}</text>
    <rect x="80" y="680" width="640" height="220" rx="24" fill="#FEF9E7" stroke="#5A3E2D" stroke-width="5" stroke-dasharray="14 10"/>
    <text x="400" y="765" text-anchor="middle" font-size="28" font-weight="800" fill="#7D6608">💡 老师可以在后台直接批量上传</text>
    <text x="400" y="820" text-anchor="middle" font-size="26" font-weight="700" fill="#7D6608">真实手绘漫画 / 课本笔记照片（自动压缩 WebP）</text>
  </svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

export function createInitialSeedData() {
  const now = Date.now();
  const today = getTodayStr();
  const yesterday = getTodayStr(new Date(now - 86400000));

  const baseStaffUsers = {
    teacher_main: {
      uid: 'teacher_main',
      role: 'teacher',
      username: 'teacher',
      email: encodeStaffEmail('teacher'),
      password: '',
      name: '育博老师',
      lastLoginAt: now - 300000
    }
  };

  const imported = buildImportedClassroomState(MUTIARA_RINI_CLASSROOM_DB, baseStaffUsers, '123456');
  const users = imported.users;
  const classroomDatabase = imported.classroomDatabase;

  const gamesAndTools = [
    // 学生游戏（外链 + 本地 HTML）
    { id: 'g_hanzi_slash_dojo', title: '墨刃切字道场', icon: '🗡️', coverUrl: 'https://miqqybmwkoojbqqdpzdv.supabase.co/storage/v1/object/public/yubo-media/covers/g_hanzi_slash_dojo.webp', url: 'games/hanzi-slash-dojo/index.html', desc: '国风手绘华文切水果道场（限学生游玩）：快刀斩错字、成语缺字斩、部首分类斩、近反义斩 4 大模式近 5000 道分级题库！支持艾宾浩斯遗忘曲线智能复习，闯关赚金币解锁 12 种刀光特效、9 个可升 3 级道具与 17 款水墨背景，云端永久保存进度！', grades: ['Y1', 'Y2', 'Y3', 'Y4', 'Y5', 'Y6'], subject: '华文', audience: 'student', toolboxCategory: 'classroom_game', enabled: true },
    { id: 'g_word_escape_chase', title: '单词大逃亡', icon: '🕵️', coverUrl: 'games/word-escape-chase/cover.webp', url: 'games/word-escape-chase/index.html', desc: '绘本风警察抓小偷英语连线追逐：你走一步、警察追一步，答对 4 选 1 英文词义吃光宝石连闯 8 大主题地图！内置马来西亚华小 1–3 年级 293 个精选听写词、3 条生命与 5 种战术道具。', grades: ['Y1', 'Y2', 'Y3'], subject: '英文', audience: 'student', toolboxCategory: 'classroom_game', enabled: true },
    { id: 'g_malay_whack_a_mole', title: '马来文打地鼠', icon: '🔨', coverUrl: 'games/malay-whack-a-mole/cover.webp', url: 'games/malay-whack-a-mole/index.html', desc: '原创绘本风马来文填空打地鼠：看华文词意，按顺序敲中空位字母的小地鼠！（内置马来西亚华小 KSSR 1–3 年级 388 词听写库，60/90 秒限时冲分 + 连击音效）', grades: ['Y1', 'Y2', 'Y3'], subject: '马来文', audience: 'student', toolboxCategory: 'classroom_game', enabled: true },
    { id: 'g_pinyin_sky_striker', title: '星际拼音战机', icon: '🚀', coverUrl: 'games/pinyin-sky-striker/cover.webp', url: 'games/pinyin-sky-striker/index.html', desc: '原创卡通机甲竖屏飞机大战：5 阶炫酷战机形态进化 + 满经验三选一超武构筑，瞄准正确汉语拼音小弟轰碎精英与巨型 Boss 护盾！（内置马来西亚华小 1–3 年级 372 词真实听写库）', grades: ['Y1', 'Y2', 'Y3'], subject: '华文', audience: 'student', toolboxCategory: 'classroom_game', enabled: true },
    { id: 'g_hanzi_spin', title: '汉字陀螺对决', icon: '🌀', coverUrl: 'games/hanzi-spin-duel/cover.webp', url: 'games/hanzi-spin-duel/index.html', desc: '原创国风物理汉字陀螺：手写任意汉字铸造晶石陀螺，笔画决定攻防与转速！支持单人无尽连胜擂台榜 + 2–4 人同屏混战！', grades: ['Y1', 'Y2', 'Y3', 'Y4', 'Y5', 'Y6'], subject: '华文', audience: 'student', toolboxCategory: 'classroom_game', enabled: true },
    { id: 'g_math_mine', title: '数学掘金 · 蒸汽矿脉', icon: '⛏️', coverUrl: 'games/math-mine-quest/cover.webp', url: 'games/math-mine-quest/index.html', desc: '原创蒸汽朋克乘法掘金：单表闯关 5×5 因数配对三星挑战 + 3 分钟全 12 表无尽填空冲刺连击榜与答题榜！', grades: ['Y1', 'Y2', 'Y3', 'Y4', 'Y5', 'Y6'], subject: '数学', audience: 'student', toolboxCategory: 'classroom_game', enabled: true },
    { id: 'g_starlight_mult', title: '星梦精灵 · 乘法奇旅', icon: '🐉', coverUrl: 'games/starlight-multiplication/cover.webp', url: 'games/starlight-multiplication/index.html', desc: '原创奇幻横版跳跃乘法冒险：顶开孤岛宝箱 1 变 3 选答案，4 位技能萌宠 + 互动马里奥机关与道具！', grades: ['Y1', 'Y2', 'Y3', 'Y4', 'Y5', 'Y6'], subject: '数学', audience: 'student', toolboxCategory: 'classroom_game', enabled: true },
    { id: 'g_delta', title: 'Delta Scholar Ops', icon: '🚀', url: 'https://delta-scholar-ops.netlify.app', desc: '星际学者行动：跨学科闯关挑战，锻炼逻辑与反应。', grades: ['Y4', 'Y5', 'Y6', 'F1', 'F2'], subject: '科学', audience: 'student', toolboxCategory: 'classroom_game', enabled: true },
    { id: 'g_shopkeeper', title: 'Shopkeeper Math 2026', icon: '🏪', url: 'https://shopkeeper-math-2026.web.app', desc: '小小店主数学挑战：在模拟开店中练习加减乘除与找零。', grades: ['Y2', 'Y3', 'Y4', 'Y5', 'Y6'], subject: '数学', audience: 'student', toolboxCategory: 'classroom_game', enabled: true },
    { id: 'g_words', title: '马了个马（Excel 多题库版）', icon: '🐑', url: 'games/game_words.html', desc: '马来文与华文词汇配对消消乐，支持多题库切换与 Excel 极速导入。', grades: ['Y1', 'Y2', 'Y3'], subject: '马来文', audience: 'student', toolboxCategory: 'classroom_game', enabled: true },
    { id: 'g_schulte', title: '舒尔特专注力训练大师', icon: '🎯', url: 'games/game_schulte.html', desc: '5×5 / 6×6 / 7×7 舒尔特方格，支持普通/困难/地狱动态洗牌挑战。', grades: ['Y1', 'Y2', 'Y3', 'Y4', 'Y5', 'Y6', 'F1', 'F2'], subject: '数学', audience: 'student', toolboxCategory: 'classroom_game', enabled: true },
    { id: 'g_witch', title: '女巫的毒药', icon: '🧪', url: 'games/game_witch_potion.html', desc: '魔法卡牌对决，设置暗黑陷阱与解毒朗读挑战。', grades: ['Y4', 'Y5', 'Y6'], subject: '英文', audience: 'student', toolboxCategory: 'classroom_game', enabled: true },
    { id: 'g_word_search', title: '趣味找单词', icon: '🔍', url: 'games/game_word_search.html', desc: '矩阵字母划线查找目标单词，考验眼力与拼写熟练度。', grades: ['Y1', 'Y2', 'Y3', 'Y4'], subject: '英文', audience: 'student', toolboxCategory: 'classroom_game', enabled: true },

    // 老师课堂工具（默认仅老师工具箱可见，后台随时可改为师生双端或调整分区）
    { id: 't_ufo', title: '星际飞船点名', icon: '🛸', url: 'tools/tool_ufo_picker.html', desc: 'UFO 光束捕获学生并悬浮展示，支持多班级存档。', grades: ['Y1', 'Y2', 'Y3', 'Y4', 'Y5', 'Y6', 'F1', 'F2'], subject: '课堂工具', audience: 'teacher', toolboxCategory: 'rollcall_tool', enabled: true },
    { id: 't_blindbox', title: '黑金盲盒点名系统', icon: '👑', url: 'tools/tool_blindbox_picker.html', desc: '酷炫爆炸粒子盲盒抽签点名，支持多教师账号与一键重置。', grades: ['Y1', 'Y2', 'Y3', 'Y4', 'Y5', 'Y6', 'F1', 'F2'], subject: '课堂工具', audience: 'teacher', toolboxCategory: 'rollcall_tool', enabled: true },
    { id: 't_spotlight', title: '小怪兽课堂探照灯', icon: '👾', url: 'tools/tool_spotlight_picker.html', desc: '全屏暗场探照灯随机扫描怪兽卡片锁定回答同学，空格一键触发。', grades: ['Y1', 'Y2', 'Y3', 'Y4', 'Y5', 'Y6', 'F1', 'F2'], subject: '课堂工具', audience: 'teacher', toolboxCategory: 'rollcall_tool', enabled: true },
    { id: 't_lucky_sticks', title: '书院摇签点名', icon: '🎋', url: 'tools/lucky-draw-sticks/index.html', desc: '东方书院风朱红竹签筒摇签点名，支持 1~10 支同时倾筒滑出、拿起 3D 翻面亮名、多班级名单与去重抽签。', grades: ['Y1', 'Y2', 'Y3', 'Y4', 'Y5', 'Y6', 'F1', 'F2'], subject: '课堂工具', audience: 'teacher', toolboxCategory: 'rollcall_tool', enabled: true },
    { id: 't_scratch_off', title: '幸运刮刮乐点名', icon: '🎫', url: 'tools/student-scratch-off/index.html', desc: '暖萌手账风仿真刮刮乐点名：名单放多少人就出现多少张刮刮卡，支持真实刮开银灰涂层、编号点号、多班级名单与一键洗牌重开。', grades: ['Y1', 'Y2', 'Y3', 'Y4', 'Y5', 'Y6', 'F1', 'F2'], subject: '课堂工具', audience: 'teacher', toolboxCategory: 'rollcall_tool', enabled: true },
    { id: 't_plinko_rollcall', title: '嘉年华弹珠点名机', icon: '🎱', url: 'tools/plinko-rollcall/index.html', desc: '复古木质弹珠机点名工具：1/3/5 珠同抽（纯物理预演绝不撞格）、6–15 个学生洞口与 20 款含斜坡/传送门/跳板/风车的轮换机关地图，连接育博统一班级名单。', grades: ['Y1', 'Y2', 'Y3', 'Y4', 'Y5', 'Y6', 'F1', 'F2'], subject: '课堂工具', audience: 'teacher', toolboxCategory: 'rollcall_tool', enabled: true },
    { id: 't_newyear_can_roll', title: '新春推罐子点名', icon: '🥫', url: 'tools/newyear-can-roll/index.html', desc: '新春红布推罐子趣味点名：点按蓄力推出 3D 旋转小羊福罐，滚到谁就是谁回答！连接育博统一班级名单，点击画面即推下一位。', grades: ['Y1', 'Y2', 'Y3', 'Y4', 'Y5', 'Y6', 'F1', 'F2'], subject: '课堂工具', audience: 'teacher', toolboxCategory: 'rollcall_tool', enabled: true },
    { id: 't_fish_rollcall', title: '池塘钓一钓点名', icon: '🎣', url: 'tools/fish-rollcall/index.html', desc: '吉卜力水彩风荷塘钓鱼点名：18 种不重样萌鱼、动态弯曲竹竿与抛物线跃水收竿，支持盲钓/明牌切换与三连钓，连接育博统一班级名单。', grades: ['Y1', 'Y2', 'Y3', 'Y4', 'Y5', 'Y6', 'F1', 'F2'], subject: '课堂工具', audience: 'teacher', toolboxCategory: 'rollcall_tool', enabled: true },
    { id: 't_nian_rollcall', title: '年兽点名追捕', icon: '🧧', url: 'tools/nian-rollcall/index.html', desc: '国潮 Q 版绘本风横版追逐点名：一群学生在陆地狂奔，可爱年兽紧追并支持空格键冲刺扑击，连接育博统一班级名单。', grades: ['Y1', 'Y2', 'Y3', 'Y4', 'Y5', 'Y6', 'F1', 'F2'], subject: '课堂工具', audience: 'teacher', toolboxCategory: 'rollcall_tool', enabled: true },
    { id: 't_chicken_egg_rollcall', title: '小鸡躲猫猫煎蛋点名', icon: '🍳', url: 'tools/chicken-egg-rollcall/index.html', desc: '温暖绘本水彩风互动点名：母鸡安心孵蛋被靠近吓跑，点击鸡蛋捡进铸铁平底锅打蛋滋啦煎出学生姓名，连接育博统一班级名单。', grades: ['Y1', 'Y2', 'Y3', 'Y4', 'Y5', 'Y6', 'F1', 'F2'], subject: '课堂工具', audience: 'teacher', toolboxCategory: 'rollcall_tool', enabled: true },
    { id: 't_pirate_barrel', title: '3D 海盗筒点名', icon: '🏴‍☠️', url: 'tools/pirate-barrel-rollcall/index.html', desc: '真 3D 可旋转海盗筒点名：12–24 个彩色编号插口（360° 正立不倒反），支持轮流/随机插签、大号弹动概率提示与弹簧海盗玩偶弹出，连接育博统一班级名单。', grades: ['Y1', 'Y2', 'Y3', 'Y4', 'Y5', 'Y6', 'F1', 'F2'], subject: '课堂工具', audience: 'teacher', toolboxCategory: 'rollcall_tool', enabled: true },
    { id: 't_animal_race', title: '小动物赛跑点名', icon: '🐾', url: 'tools/animal-race-rollcall/index.html', desc: '温暖绘本风小动物赛跑点名：固定草地 6 秒赛程、支持 20 人同屏显示与抽 1–10 名最慢/倒数同学，含火箭冲刺、香蕉皮打滑、打盹与终点前反超悬念，连接育博统一班级名单。', grades: ['Y1', 'Y2', 'Y3', 'Y4', 'Y5', 'Y6', 'F1', 'F2'], subject: '课堂工具', audience: 'teacher', toolboxCategory: 'rollcall_tool', enabled: true },
    { id: 't_capsule_claw', title: '幸运扭蛋抓娃娃机', icon: '🕹️', url: 'tools/capsule-claw-rollcall/index.html', desc: '扁平卡通物理抓娃娃机点名：每颗扭蛋为真实刚体实体，支持拖动摇杆/键盘/点击瞄准、吹风洗牌、100% 必抓成功与 3D 镂空开盖揭晓，连接育博统一班级名单。', grades: ['Y1', 'Y2', 'Y3', 'Y4', 'Y5', 'Y6', 'F1', 'F2'], subject: '课堂工具', audience: 'teacher', toolboxCategory: 'rollcall_tool', enabled: true },
    { id: 't_bomb', title: '终极数字炸弹 1-50', icon: '💣', url: 'tools/tool_number_bomb.html', desc: '1-50 范围收缩猜数字炸弹，热场破冰与惩罚互动神器。', grades: ['Y1', 'Y2', 'Y3', 'Y4', 'Y5', 'Y6', 'F1', 'F2'], subject: '课堂工具', audience: 'teacher', toolboxCategory: 'classroom_game', enabled: true }
  ];

  const materials = [
    {
      id: 'mat_demo_1',
      title: '【漫画】四年级科学 · 光的反射与折射冒险',
      grade: 'Y4',
      subject: '科学',
      mode: 'comic',
      coverUrl: makeDemoComicSvg('光的反射与折射', '为什么镜子能照出你的样子？', '#AED6F1', '#D6EAF8', '🔦', 1),
      pages: [
        { url: makeDemoComicSvg('光的直线传播', '光在同一种均匀介质里沿直线前进！', '#AED6F1', '#D6EAF8', '🔦', 1), caption: '第 1 话：光束出发！' },
        { url: makeDemoComicSvg('镜面反射小实验', '入射角 = 反射角，潜望镜就是这样工作的！', '#A9DFBF', '#D4EFDF', '🪞', 2), caption: '第 2 话：潜望镜原理' },
        { url: makeDemoComicSvg('光的折射奇观', '筷子放进水杯里看起来弯了，因为光速变慢啦！', '#F9E79F', '#FCF3CF', '🥤', 3), caption: '第 3 话：水杯里的魔术' }
      ],
      richContent: '',
      authorName: '林老师',
      createdAt: now - 86400000,
      published: true
    },
    {
      id: 'mat_demo_2',
      title: '【笔记】四年级数学 · 分数加减法速记口诀',
      grade: 'Y4',
      subject: '数学',
      mode: 'note',
      coverUrl: '',
      pages: [],
      richContent: `<h3>📌 核心口诀：分母相同直接算，分母不同先通分！</h3>
<p>在做分数加减法时，只要记住下面 <b>3 个黄金步骤</b>，再也不容易粗心扣分：</p>
<ul>
  <li><b>第一步：看分母</b> —— 分母相同直接把分子相加或相减，分母保持不变。</li>
  <li><b>第二步：找最小公倍数通分</b> —— 例如 <code>1/2 + 1/3</code>，先把分母统一变成 <code>6</code>，即 <code>3/6 + 2/6 = 5/6</code>。</li>
  <li><b>第三步：约成最简分数</b> —— 算出答案后，检查分子和分母能不能同时除以 2、3 或 5。</li>
</ul>
<div style="background:#FEF9E7;border:2px solid #F5B041;border-radius:12px;padding:12px 16px;margin-top:12px;">
  <b>⭐ 随堂小测：</b> 算一算 <code>3/4 - 1/8</code> 等于多少？（答案：<code>5/8</code>）
</div>`,
      authorName: '林老师',
      createdAt: now - 43200000,
      published: true
    },
    {
      id: 'mat_demo_3',
      title: '【漫画】二年级马来文 · Kata Kerja 动词小剧场',
      grade: 'Y2',
      subject: '马来文',
      mode: 'comic',
      coverUrl: makeDemoComicSvg('Kata Kerja 常见动词', 'makan / minum / lari / baca', '#FADBD8', '#FDEDEC', '🏃', 1),
      pages: [
        { url: makeDemoComicSvg('makan = 吃 / minum = 喝', 'Ali makan nasi dan minum air.', '#FADBD8', '#FDEDEC', '🍚', 1), caption: '高频动词 1' },
        { url: makeDemoComicSvg('membaca = 阅读', 'Siti membaca buku di perpustakaan.', '#D7BDE2', '#EBDEF0', '📚', 2), caption: '高频动词 2' }
      ],
      richContent: '',
      authorName: '林老师',
      createdAt: now - 36000000,
      published: true
    }
  ];

  const gameStats = {
    stu_y4_1: {
      lastLoginAt: now - 600000,
      dailyActiveDates: { [today]: true, [yesterday]: true },
      readMaterialIds: { mat_demo_1: now - 500000 },
      games: {
        g_delta: { plays: 4, totalSeconds: 745, lastPlayedAt: now - 1200000 },
        g_schulte: { plays: 3, totalSeconds: 320, lastPlayedAt: now - 3600000 }
      }
    },
    stu_y4_2: {
      lastLoginAt: now - 86400000,
      dailyActiveDates: { [yesterday]: true },
      readMaterialIds: { mat_demo_1: now - 85000000, mat_demo_2: now - 84000000 },
      games: {
        g_shopkeeper: { plays: 6, totalSeconds: 1120, lastPlayedAt: now - 86000000 }
      }
    },
    stu_y2_1: {
      lastLoginAt: now - 7200000,
      dailyActiveDates: { [today]: true },
      readMaterialIds: {},
      games: {
        g_words: { plays: 5, totalSeconds: 610, lastPlayedAt: now - 7000000 }
      }
    }
  };

  const platformRules = {
    title: '📜 平台积分与课堂使用规则',
    updatedAt: now,
    sections: [
      {
        type: 'plus',
        heading: '👍 加分明细',
        items: [
          '听写每题 +10 分，全对额外奖励 +100 分',
          '默写挑战完成固定基础积分 +100 分',
          '主动举手并正确回答问题 +10 分',
          '课堂表现专心且保持安静 +20 分',
          '课堂练习：第一次尝试全对每题 +10 分，第二次 +5 分'
        ]
      },
      {
        type: 'minus',
        heading: '👎 扣分明细',
        items: [
          '默写错字、写错或未写，每处 -10 分',
          '听写任务无故没有朗读 -20 分',
          '上课分心、态度不认真 -10 分',
          '课堂喧哗吵闹或与旁人打闹 -20 分',
          '言语不文明 -50 分；严重打架 -100 分'
        ]
      },
      {
        type: 'notice',
        heading: '📌 平台使用守则',
        items: [
          '请使用老师分发的「姓名 + 年级 + 密码」登录，不要把密码告诉其他同学。',
          '所有积分由老师根据课堂表现及原有养成系统统一发放，游戏游玩仅用于巩固复习。',
          '复习库已自动锁定你所在年级的 5 科漫画与笔记，欢迎课后多翻阅复习！'
        ]
      }
    ]
  };

  return { users, classroomDatabase, gamesAndTools, materials, gameStats, platformRules };
}
