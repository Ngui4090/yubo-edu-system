# 育博教育系统 · 项目交接与进度总结 (HANDOFF)

> **项目路径**：`C:\Users\nguiz\.gemini\antigravity\scratch\pokemon-learning-platform`
> **GitHub 仓库**：`https://github.com/Ngui4090/yubo-edu-system`
> **正式公网地址（Netlify）**：
> - 🎓 **学生端**：`https://yubo-edu-system.netlify.app/student`（主域名 `/` 同样指向学生端）
> - 👩‍🏫 **老师端（点击直达免登录）**：`https://yubo-edu-system.netlify.app/teacher`
> - **Netlify Site ID**：`b28b5f02-3b51-4084-ab97-2ba0b8758f20`（Team: `ngui4090`）
> **统一云端数据库（新加坡 Supabase）**：`https://miqqybmwkoojbqqdpzdv.supabase.co`（Project ID: `miqqybmwkoojbqqdpzdv`，**严禁连接或修改旧版 Firebase 生产库 `pokemon-classroom-2`**）

---

## 一、今日已完成的核心升级（2026-12-12）

### 1. 师生双端独立链接 & 会话完全隔离
- **🎓 学生端**（`student.html` / `index.html` / `/student`）：
  - 仅保留学生登录表单（输入 **学生姓名 + 密码**，全员初始密码 `123456`），无任何老师入口。
  - 学生端顶部右上角提供 **「🔑 修改密码」** 功能，可自助改密并实时写入云端。
  - 主页新增 **「📋 今日学习任务」** 打卡卡片（自动追踪登录/游玩/阅读 + 一键课后温习打卡）。
  - 学生喂食宠物 / 购买食物仅同步更新饱腹度、生命值、背包和积分，不再向老师行为流水刷屏汇报。
- **👩‍🏫 老师端**（`teacher.html` / `/teacher`）：
  - **点击链接直接进入工作台**（无需输入账号密码），统一为单一老师身份（已移除“总管理员/林老师”区分）。
  - 顶部栏清爽极简（已移除“共享数据实时同步 / 复制学生链接 / 同步 / 重置演示”多余按钮，同步完全由数据库 Realtime 自动完成）。
  - **「⚖️ 班级与积分」**（`page_score.html`）：
    - 移除手动「🌙 每日结算」按钮，统一仅由系统每天中午 **12:00** 自动结算。
    - 学生弹窗新增 **「✏️ 修改名字」** 按钮，改名实时同步班级与学生登录账号。
  - **「👥 账号管理」**（`js/teacher-admin-modules.js`）：
    - 已移除“导入 Firebase JSON 备份”与“批量导入”，仅保留**学生账号管理**、**「➕ 新增学生账号」**、**「📝 批量修改学生」**、**弹窗改名/年级**、**密码重置**及**一键批量升年级**（升年级自动把学生迁移到新年级班级并补建 `FORM 1`/`FORM 3`）。

### 2. 三端统一至同一个新加坡 Supabase 高并发数据库
已将**育博教育系统 + Delta Scholar Ops + Shopkeeper Math 2026** 全部统一到 `miqqybmwkoojbqqdpzdv.supabase.co`：
- **并发安全按行分表**（稳撑 100+ 学生与多位老师同时在线，零互相覆盖）：
  - `yubo_students`：1 名学生 = 1 行（差量更新，只写变动行）
  - `yubo_game_stats` + 原子 RPC `yubo_record_game_stat`：1 学生 × 1 游戏 = 1 行（服务端原子累加时长与次数，防挂机每 30 秒及退出时上报）
  - `yubo_activity_logs`：纯追加写入学生行为流水表
  - `yubo_platform_sections`：存放低频配置（`classroomMeta` / `gamesAndTools` / `materials` / `platformRules` / `lastDailySettleDate`）
  - `shopkeeper_students`：Shopkeeper Math 2026 已从 Firebase Firestore 彻底迁至此表（114 名学生已入库并重新部署至 `https://shopkeeper-math-2026.web.app`）
  - Delta Scholar Ops 原生同库（`profiles`、`raid_history`、`user_question_progress` 等），全员 114 名学生已开通进授权名单。
- **三端全部开启 Supabase Realtime 毫秒级推送**。

### 3. 两款核心游戏免登录直连（SSO）与老师端学情聚合
- **免登录直进游戏**：学生在育博游戏大厅点开 **Delta Scholar Ops** 或 **Shopkeeper Math 2026** 时，`js/game-player.js` 自动透传 `?yubo_student=姓名&yubo_grade=年级`，两款游戏均已修改源码并上线，自动跳过登录页直接进入游玩并记录数据到同一 Supabase。
- **老师端「📊 活跃度看板」三合一**：
  1. **📊 育博平台总览**：全 12 款游戏游玩次数/有效时长、复习已读、任务打卡与实时行为流水。
  2. **🚀 Delta Scholar Ops**：通过 Netlify Function (`netlify/functions/delta-proxy.js`) 实时拉取答题正确率、进退步诊断、**分年级高频易错题汇总**与授权名单管理。
  3. **🏪 Shopkeeper Math 2026**：直连 Supabase `shopkeeper_students` 查看通关数、星级、限时最佳成绩与各店铺进度。

### 4. 图片性能优化 & Netlify 正式发布
- 将 200 张宝可梦图鉴原图批量压缩为高清 320px 透明 PNG（**97 MB → 15.95 MB，缩小 6 倍**），并开启 `loading="lazy" decoding="async"` + Netlify 1 年 CDN `immutable` 缓存。
- 已将 3 张游戏封面图（《英文三角洲》《算账大师》《舒尔特专注力训练大师》）从本地迁入 Supabase 云端；新上传封面/笔记自动以压缩 WebP 存云端，跨设备立即可见。
- 已通过 Netlify 插件正式发布至 `https://yubo-edu-system.netlify.app`，实测 `/student`、`/teacher`、`/api/integrations/delta/overview` 均返回 `HTTP 200`。

---

## 二、2026-12-14 最新升级与高并发加固
1. **学生端核心体验与 3D 宝可梦光闪卡**：
   - 背包移除「零食兑换券 / 游戏加时卡」，更新食物属性与价格（香甜面包 15分/+20饱腹、能量饼干 20分/+10生命、豪华披萨 25分/+50饱腹、活力药水 50分/+30生命），取消宠物下方喂食键改为直接点击背包卡片喂食。
   - 学生端「🏠 主页」与「🐾 图鉴」升级为 **5 层 3D 视差全息宝可梦 TCG 光闪卡**（`js/pokemon-card.js`，11 种属性主题、4 阶段稀有度递进 + 居中 3D 大图鉴赏弹窗）。
   - 排行榜拆分为 **积分 / 宝可梦数量 / 游戏时长** 三大榜单 × **当年级 / 全年级** 双模式，前三名 2 倍放大 + 金/银/铜简约流光线条边框。
   - 打卡任务移至左侧独立 **「📋 打卡」** 页面（6 项任务手动点「完成」打勾领分：登录 +10、游玩 1 次 +10、游玩 1 分钟 +20、看笔记 +20、喂食 +5、排行榜上升 5 名 +100）。
   - 学生端顶部改为 **「🔑 修改密码」** 文字按键；登录页提示改为 `许小明`。
2. **老师端课堂工具包与实时联动**：
   - 已从代码与线上库删除 7 款指定游戏；课堂工具包新增 **「🧰 课堂工具 / 🎯 点名工具 / 🎮 课堂游戏」** 三分区，并可在「🎮 游戏」页一键分配。
   - 老师修改游戏名称/图标/学生信息后，全站（含「📊 活跃度看板」子标签与行为流水）动态同步更新。
3. **50~100+ 人高并发与防爆额加固**：
   - 学生端 Realtime 精准过滤为仅订阅自己行（`uid=eq.<uid>`）+ 平台配置，消除 50 人广播风暴；30 秒游戏心跳仅走原子 RPC；老师端远程更新 0.8~1.2 秒防抖合并重绘。
   - 新建 Supabase Storage 公共桶 **`yubo-media`**，3 张游戏封面已迁至 CDN（`gamesAndTools` 从 373 KB 降至 3.04 KB），后续新上传图片自动走 Storage CDN。

---

## 三、新游戏接入与统一数据库规范（重要约定）
后续在 Antigravity 新开对话/页面开发任何新游戏并要求部署上线时，**默认遵循以下约定**：
1. **接入育博教育系统**：
   - 轻量纯前端 HTML/JS 小游戏或课堂工具：直接放入本项目的 `games/` 或 `tools/` 目录，随主站一起发布（不额外消耗 Netlify 站点与构建额度）。
   - 独立大型前端项目（如 React/Vite）：独立部署（推荐 Cloudflare Pages / Firebase Hosting / Netlify），再将 `https://...` 外链注册到育博系统 `gamesAndTools`。
2. **统一数据库连接与免登录透传（SSO）**：
   - 所有新游戏均连接同一新加坡 Supabase 数据库（`https://miqqybmwkoojbqqdpzdv.supabase.co`，Project ID: `miqqybmwkoojbqqdpzdv`），绝不触碰旧版 Firebase。
   - 新游戏需支持 URL 参数 `?yubo_student=姓名&yubo_grade=年级` 免登录直进，并与育博学生账号打通。
   - 遵循轻量存储原则：图片/多媒体上传至 Storage 桶 `yubo-media`（禁止将 Base64 大图写入 Postgres），业务表按行独立更新，便于老师端「活跃度看板」统一聚合。

---

## 四、后续待办与开发注意点
1. **继续验收线上公网版**：在手机/平板/电脑实测 `https://yubo-edu-system.netlify.app/student` 与 `/teacher` 的真实课堂体验。
2. **内容补充**：在老师端继续上传其余游戏封面图与正式复习漫画/笔记。
3. **开发注意点**：
   - 本机 Windows 上 `npx` 需使用 `npx.cmd`，`python` 不可用请使用 `node` 或 PowerShell 脚本。
   - 后续修改代码后，推送 GitHub (`Ngui4090/yubo-edu-system`) 并通过 Netlify MCP 部署到站点 ID `b28b5f02-3b51-4084-ab97-2ba0b8758f20` 即可更新公网。
   - 修改 `js/*.js` 或 `css/theme.css` 后记得递增 HTML 中的 `?v=N` 缓存版本号。
