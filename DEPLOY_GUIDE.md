# 上线部署与 Firebase / Cloudflare R2 切换指南

当前项目默认运行在 **安全本地演示模式 (`DATA_MODE: 'local'`)**，不会触碰你任何线上 Firebase 生产数据。当你验收完网页效果、准备正式上线时，按以下 4 步切换即可：

## 第一步：在 Netlify 配置环境变量
在 Netlify 控制台 `Site configuration -> Environment variables` 添加：
- `FIREBASE_SERVICE_ACCOUNT_JSON`：Firebase 项目服务账号 JSON 字符串（用于管理员批量建号与重置密码）
- `FIREBASE_DATABASE_URL`：你的 Firebase Realtime Database 地址
- `R2_ACCOUNT_ID`：Cloudflare 账号 ID
- `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY`：Cloudflare R2 API 令牌（读写权限）
- `R2_BUCKET_NAME`：R2 存储桶名称
- `R2_PUBLIC_BASE_URL`：R2 公开访问域名（如 `https://pub-xxx.r2.dev` 或自定义域名）

## 第二步：配置 Cloudflare R2 CORS 规则
在 R2 存储桶 Settings -> CORS Policy 中允许你的 Netlify 域名执行 `PUT` 与 `GET` 请求。

## 第三步：在 `js/config.js` 开启云端模式
将 `js/config.js` 中的 `DATA_MODE` 改为 `'firebase'`，并填入你的 `firebaseConfig`。

## 第四步：部署到 Netlify
推送至 GitHub 并连接 Netlify 自动部署即可，Netlify 会自动识别 `netlify.toml` 与 `netlify/functions/` 下的无服务器函数。
