# 育博教育系统 · 项目交接与进度总结 (HANDOFF)

> **项目路径**：`C:\Users\nguiz\.gemini\antigravity\scratch\pokemon-learning-platform`
> **本地预览启动命令**：`node C:\Users\nguiz\.gemini\antigravity\scratch\pokemon-learning-platform\server.js`（访问 `http://localhost:8080`）

---

## 一、已完成的核心功能

### 1. 架构与真实数据导入 (`mutiara_rini`)
- **安全约束**：当前运行在纯本地演示模式（`DATA_MODE: 'local'`，`localStorage` + `IndexedDB`），**严禁连接或修改旧版线上生产库 `pokemon-classroom-2`**。
- **真实数据已导入**（`js/mutiara-rini-data.js`、`js/seed-data.js`、`js/storage-adapter.js`）：
  - 完整提取了 `mutiara_rini` 分校的 **8 个班级**（自动映射年级：`P1`→`Y1` ~ `P6`→`Y6`、`FORM 2`→`F2`、`Demo`→`Y4`）。
  - **116 名真实学生**（保留积分、EXP、HP、饱腹度、宠物、图鉴、背包，并自动生成默认密码 `123456` 的登录账号）。
  - **30 个真实商店商品**（保留在 `page_shop.html` 商店中）。
  - 在老师/管理员 **「👥 账号管理」** 中新增 **「📥 导入 Firebase JSON 备份」** 按钮，随时可一键导入新备份。
- **快捷测试账号**（登录页底部）：
  - `🎓 P2 钟乐芯`、`🎓 P4 罗祤菡`、`☠️ P2 陈歆儿 (HP=0 封锁测试)`、`👩‍🏫 林老师 (teacher1 / 123456)`、`👑 总管理员 (admin / admin123)`。

### 2. 宝可梦素材精细化处理与命名
- `assets/pets/pet1..pet50/{egg,stage1,stage2,stage3}.png`（共 200 张，4 阶段完整保留）：
  - 完成全 50 只宝可梦去背景与第二次精修（清除 `pet37`–`pet50` 残留的深蓝灰精灵球圆底、卡片底框、细边条，以及 `pet31/33/34/36/41` 残留白底/手机状态栏），并在 `js/config.js` 加上 `?v=2` 缓存刷新。
  - **双端名称分离**：
    - **学生端**：显示识别后的官方简体中文名（`POKEMON_NAMES`）。
    - **老师端**（`page_score.html` 领养弹窗与提示）：保持使用编号（`1号`–`50号`）。

### 3. 学生端 UI（暗夜靛蓝游戏平台风，`body.theme-student`）
- **护眼暗色系**：全程无刺眼纯白 `#FFFFFF`。
- **视口锁定与滚动优化**（`css/theme.css?v=3`）：
  - 顶部栏（左：放大版头像+姓名/LV；中：`育博教育系统`；右：Mutiara Rini 育博教育补习中心 Logo `assets/yubo_logo.jpg` + 退出登录，已移除改密码按钮）与左侧放大版 5 键导航栏（`主页 / 游戏 / 复习 / 图鉴 / 排行`，已移除背包按钮）**始终固定不动**，仅右侧 `.gp-stage` 独立滚动。
- **核心页面**：
  - **我的主页**：纯宠物养成界面（展示宠物、HP/饱腹度条、积分、EXP、喂食宠物、购买食物、更换展示宠物、背包物品），无推荐游戏干扰。
  - **游戏大厅**：已整合 12 款学生游戏（含外链 `Delta Scholar Ops`、`Shopkeeper Math 2026` 与 Excel 词库版《马了个马》等），包含 `Form 3 (F3)` 筛选，支持展示老师上传的游戏封面图。
  - **复习大厅**：按年级锁定解锁的 5 科漫画/笔记阅读库。
  - **图鉴 & 排行**：直接在右侧主舞台展示（非弹窗）。图鉴采用**一行 4 格（对应 1 只宝可梦的 4 个形态）**，已解锁显示真身，未拥有显示剪影。
- **每日 12:00 真实时间自动结算 & 死亡封锁**：
  - 每天 12:00 准时扣除 50 点饱腹度；饱腹度不足则扣 10 点生命值；当 `hp <= 0` 时，宠物死亡并**全面封锁学生端所有功能**，直至老师在后台点击复活。

### 4. 老师/教务管理端 UI（原版 P4 卡通画框风，`body.theme-staff`）
- **统一视觉风格**：所有 7 个顶部横向标签页（`班级与积分`、`商店`、`活跃度看板`、`课堂工具包`、`游戏`、`笔记`、`账号管理`）统一采用原版 P4 暖米色画框、4px 深棕描边、32px 圆角与 3D 立体阴影，已去除刺眼纯白。
- **精简与重组**：
  - 删除学生端与老师端的「规则设置」，彻底删除「副本题库 (`page_dungeon.html`)」与「周打卡计划 (`page_weekly.html`)」。
  - 将「宠物对决、任务打卡、幸运抽奖、课堂安静」连同 5 款点名工具（外星飞船、盲盒、聚光灯、黄金矿工、数字炸弹）全部整合进 **「课堂工具包」**。
  - **班级与积分 (`page_score.html`)**：完整保留原版 P4 班级卡片与加减积分/EXP/饱腹度/复活弹窗、新增 **「📝 批量修改学生」** 功能，并已修复底部留白问题（全屏自适应撑满）。
  - **游戏管理**：支持为每个游戏上传/更换 WebP 封面图。

---

## 二、待继续事项（下次开发方向）
1. **细节走查与微调**：继续验收本地 `http://localhost:8080` 的学生端与老师端体验（如仍有视觉或交互微调需求随时修改）。
2. **内容填充**：在老师端上传各款游戏的专属封面图、补充正式复习漫画/笔记。
3. **接入全新云端后端并上线**：
   - 新建独立的 Firebase 项目（Firestore + Authentication）+ Cloudflare R2 图床（绝不碰旧版 `pokemon-classroom-2`）。
   - 将 `DATA_MODE` 从 `'local'` 切换为云端同步模式，实现老师课堂电脑改分 → 学生在家手机/平板实时同步。
   - 使用已准备好的 `netlify.toml`、`netlify/functions/admin-users.js`、`netlify/functions/r2-presign.js` 和 `DEPLOY_GUIDE.md` 部署到 Netlify。

---

## 三、开发注意点（给下一个 AI 会话）
- 本机 Windows 上的 `python` 是无效商店占位符，请使用 `node` 或 PowerShell C# 脚本。
- 修改 `css/theme.css` 或图片资源后，记得递增 `index.html` / `js/config.js` 中的 `?v=N` 防止浏览器缓存。
- `server.js` 若未运行，可通过 `node C:\Users\nguiz\.gemini\antigravity\scratch\pokemon-learning-platform\server.js` 启动在 `8080` 端口。
