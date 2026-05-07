# 部署指南：Vercel 前端 + Render 后端

面向零运维基础，照做就能上线。全程免费，约 30–45 分钟完成。

---

## 你会得到什么

- 全球可访问的 HTTPS 网址，例如 `https://fitcoach-xxx.vercel.app`
- 后端 API 托管在 `https://fitcoach-api.onrender.com`
- 自动 HTTPS + CDN 分发
- 推送代码到 GitHub 自动重新部署

## 要注意的限制

| 项 | Render 免费 | 应对 |
|---|---|---|
| 15 分钟无访问自动休眠，冷启动 30 秒 | ✅ | 接受，或升级 $7/mo 保活 |
| Web Service 文件系统临时，SQLite 数据会丢 | ⚠️ | 方案 1：接受（demo 可用）；方案 2：挂 Postgres（见末尾） |
| 每月 750 小时实例时长 | ✅ | 单实例够用 |

Vercel 免费层对静态站无实际限制。

---

## 准备工作

1. 一个 **GitHub** 账号（代码托管）
2. 一个 **Vercel** 账号（可用 GitHub 登录）
3. 一个 **Render** 账号（可用 GitHub 登录）

以上三个平台均无需备案、无需信用卡。

## 步骤 0：推送代码到 GitHub

```powershell
cd D:\CC\finalproject
git init
git add .
git commit -m "Initial commit"
git branch -M main
# 在 GitHub 网页创建空仓库 fitcoach-ai，然后：
git remote add origin https://github.com/<你的用户名>/fitcoach-ai.git
git push -u origin main
```

## 步骤 1：部署后端到 Render

### 方式 A：用 Blueprint（推荐，一键）

1. 登录 [Render Dashboard](https://dashboard.render.com) → 点左侧 **Blueprints** → **New Blueprint Instance**
2. 选择刚才推送的 GitHub 仓库 → 选中 `main` 分支
3. Render 会自动识别 `render.yaml`，展示要创建的资源（1 个 Web Service）
4. 环境变量里要求你手动填 `CORS_ORIGINS`：**先留空或填 `*`**（后面拿到 Vercel 域名再回来改）
5. 点 **Apply**

等待约 5 分钟，看到 `Live` 绿色标记就部署成功了。记下分配的域名，形如 `https://fitcoach-api-xxxx.onrender.com`。

### 方式 B：手动创建 Web Service

如果 Blueprint 有问题，可以手动操作：

1. Dashboard → **New +** → **Web Service** → 接入 GitHub 仓库
2. 配置：
   - **Name**: `fitcoach-api`
   - **Region**: Singapore（最靠近中国）
   - **Root Directory**: `backend`
   - **Runtime**: Python 3
   - **Build Command**: `pip install --prefer-binary -r requirements.txt`
   - **Start Command**: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
   - **Plan**: Free
3. **Environment** 面板添加：
   - `SECRET_KEY`: 随机长字符串，例如 `openssl rand -hex 32` 的输出
   - `CORS_ORIGINS`: 暂时填 `*`

### 验证后端

浏览器访问 `https://fitcoach-api-xxxx.onrender.com/api/health`，应返回 `{"status":"healthy"}`。

## 步骤 2：部署前端到 Vercel

1. 登录 [Vercel Dashboard](https://vercel.com/new) → **Add New Project** → 选中 GitHub 仓库
2. **Root Directory**：点 Edit，选择 `frontend`
3. **Framework Preset**：自动识别为 Vite
4. **Build & Output Settings**：保持默认（`npm run build` / `dist`）
5. **Environment Variables** 添加一条：
   - `VITE_API_BASE` = `https://fitcoach-api-xxxx.onrender.com` （**不加末尾斜杠**）
6. 点 **Deploy**

等待约 3 分钟。部署完成后得到 `https://fitcoach-xxx.vercel.app`。

## 步骤 3：回填 CORS，放开前端域名

1. 回 Render Dashboard → 找到 `fitcoach-api` → **Environment** 标签
2. 修改 `CORS_ORIGINS` 为：`https://fitcoach-xxx.vercel.app`（就是 Vercel 那个域名，**不加末尾斜杠**）
3. 如果有自定义域名，用逗号分隔：`https://fitcoach-xxx.vercel.app,https://fit.yourdomain.com`
4. 保存 → Render 会自动重启服务（约 1 分钟）

## 步骤 4：验证

手机浏览器打开 `https://fitcoach-xxx.vercel.app`：

1. 页面正常加载
2. 注册账号 → 能登录
3. 点一个动作 → 允许摄像头权限 → 看到骨架叠加
4. 训练结束 → 报告页正常显示
5. 浏览器菜单"添加到主屏幕" → 桌面出现 App 图标

---

## 可选升级

### 💾 让训练数据永久保存

Render 免费 Web Service 休眠后 SQLite 会丢。两个方案：

**方案 1：Render 免费 Postgres（最简单）**

1. Render Dashboard → **New +** → **PostgreSQL** → Free → 创建
2. 复制 **Internal Database URL**（形如 `postgres://user:pass@...-internal:5432/db`）
3. 回到 `fitcoach-api` → Environment → 加 `DATABASE_URL` = 上面那串
4. 保存 → 自动重启

Render 免费 Postgres 90 天会过期，需要每 90 天重建一次。

**方案 2：Supabase 免费 Postgres（永久）**

1. [supabase.com](https://supabase.com) 注册项目 → **Project Settings → Database → Connection string**
2. 选 **URI** 模式，复制形如 `postgresql://postgres:...@db.xxx.supabase.co:5432/postgres`
3. 回到 Render，设 `DATABASE_URL` = 这串
4. 保存 → 自动重启

### 🔥 让后端不休眠

1. Render Dashboard → `fitcoach-api` → **Settings** → 升级到 **Starter** ($7/mo)
2. 或用第三方 keep-alive 服务（cron-job.org 免费）每 10 分钟 ping 一次 `/api/health`

### 🌏 自定义域名

- **Vercel**：Project → Settings → Domains → 添加 → 按提示加 CNAME
- **Render**：Service → Settings → Custom Domains → 添加 → 按提示加 CNAME
- 记得更新 `CORS_ORIGINS` 加入新域名

---

## 故障排查

| 现象 | 可能原因 | 处理 |
|---|---|---|
| 首页能打开，但登录提示 "Failed to fetch" | `VITE_API_BASE` 没设或错 | Vercel → Settings → Environment Variables 检查；改完要 **Redeploy** 才生效 |
| 浏览器 Console 报 CORS 错误 | Render 的 `CORS_ORIGINS` 没包含 Vercel 域名 | 回 Render 修改环境变量 |
| 第一次访问 30 秒没响应 | Render 冷启动 | 正常现象，刷新重试 |
| 摄像头无法打开 | 域名不是 HTTPS | 确认用 Vercel 分配的域名访问（默认 HTTPS） |
| MediaPipe 模型加载慢 | 用了 Google CDN 回退 | 检查 Vercel 上 `/models/pose/pose_landmarker_lite.task` 是否 200 |
| 后端启动失败 | `SECRET_KEY` 未设 | Blueprint 应该自动生成；手动模式下必须手动加 |
