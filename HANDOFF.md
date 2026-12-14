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

## 二、后续待办与开发注意点
1. **继续验收线上公网版**：在手机/平板/电脑实测 `https://yubo-edu-system.netlify.app/student` 与 `/teacher` 的真实课堂体验。
2. **内容补充**：在老师端继续上传其余游戏封面图与正式复习漫画/笔记。
3. **开发注意点**：
   - 本机 Windows 上 `npx` 需使用 `npx.cmd`，`python` 不可用请使用 `node` 或 PowerShell 脚本。
   - 后续修改代码后，推送 GitHub (`Ngui4090/yubo-edu-system`) 并通过 Netlify MCP 部署到站点 ID `b28b5f02-3b51-4084-ab97-2ba0b8758f20` 即可更新公网。
   - 修改 `js/*.js` 或 `css/theme.css` 后记得递增 HTML 中的 `?v=N` 缓存版本号。
