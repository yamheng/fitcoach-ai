# FitCoach AI — 实时 AI 健身教练 PWA

基于深度学习的手机端 AI 健身教练。打开手机浏览器即可使用，支持添加到主屏幕像原生 App 一样运行。

> 🚀 **想发布到公网？** 参见 [`DEPLOY.md`](./DEPLOY.md) — 免费 Vercel + Render 部署，30 分钟上线。

## 亮点

- **端侧姿态识别**：MediaPipe BlazePose（33 关键点，WebGL 加速，30+ FPS）
- **5 种动作**：深蹲、俯卧撑、弓步蹲、平板支撑、开合跳
- **双层评分**：关节角度规则（可解释，即时） + LSTM 时序质量模型（学习动作整体性）
- **实时纠错**：骨架叠加 + 语音播报（Web Speech API，4 秒去重）
- **完整业务闭环**：注册登录 → 课程选择 → 训练评分 → 报告 → 历史趋势 → 成就徽章
- **数据持久化**：账号体系 + JWT，训练数据后端存储，换设备登录不丢失
- **PWA**：添加到主屏幕即可离线使用，含启动画面、图标、Service Worker 缓存

## 目录

```
finalproject/
├── frontend/          # React + Vite + TS + Tailwind PWA
│   ├── src/pages/           # 登录、首页、训练、报告、历史、我的
│   ├── src/lib/
│   │   ├── pose.ts          # MediaPipe 初始化
│   │   ├── evaluators.ts    # 5 种动作的角度规则 + 状态机
│   │   ├── quality.ts       # LSTM 质量模型推理（TFJS）
│   │   ├── draw.ts          # 骨架 Canvas 渲染
│   │   └── speech.ts        # 语音提示队列
│   └── public/models/quality/   # 前端加载的 TFJS 模型（可选）
├── backend/           # FastAPI + SQLite + JWT
│   ├── app/routers/         # auth / exercises / workouts
│   └── app/models.py        # User / Workout / Achievement
├── ml/                # 深度学习训练流水线
│   ├── synth_data.py        # 合成训练数据（4 动作 × 连续质量标签）
│   ├── train.py             # LSTM 训练 + ONNX 导出
│   ├── export_tfjs.py       # ONNX → TFJS graph model
│   └── README.md            # ML 使用说明
└── scripts/           # 一键启动、二维码、图标生成
    ├── start.ps1            # 同时拉起前后端 + 打印二维码
    ├── start-https.ps1      # 自签 HTTPS（移动端必需摄像头权限）
    ├── show-qr.py           # 打印局域网访问二维码
    └── make-icons.py        # 生成 PWA 图标
```

## 快速开始

### 1. 环境

- Node 18+（项目在 Node 22 测试）
- Python 3.9+
- Windows / macOS / Linux 均可（示例使用 PowerShell）

### 2. 安装依赖

```powershell
# 后端
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install --prefer-binary -r requirements.txt

# 前端
cd ..\frontend
npm install

# ML（可选，仅当想自己训练模型）
cd ..\ml
python -m venv venv
.\venv\Scripts\python.exe -m pip install --prefer-binary -r requirements.txt
```

### 3. 启动

一行命令启动前后端 + 打印手机访问二维码：

```powershell
.\scripts\start.ps1
```

或分别启动：

```powershell
# 终端 1
cd backend; .\venv\Scripts\Activate.ps1; python run.py

# 终端 2
cd frontend; npm run dev -- --host
```

### 4. 手机访问

1. 电脑和手机接入同一 WiFi。
2. 运行 `python scripts\show-qr.py`，会打印局域网 URL 和二维码。
3. 手机浏览器扫码访问 → 允许摄像头权限 → 开始训练。
4. 浏览器菜单「添加到主屏幕」即可获得 App 图标。

> 📱 摄像头权限要求：大部分移动浏览器需要 HTTPS。若被拦截，改用 `.\scripts\start-https.ps1` 启动自签 HTTPS 版本（首次需在手机上点"继续访问"）。

## 训练 LSTM 质量模型

前端已内置纯规则评分作为主力，LSTM 模型作为增强项。若要复现训练：

```powershell
cd ml
.\venv\Scripts\python.exe synth_data.py --n 400
.\venv\Scripts\python.exe train.py --epochs 20
# 产出 ml/models/quality_lstm.pth 和 quality_lstm.onnx
# 收敛后验证 MSE 可降到 0.0012 左右（MAE ≈ 3.5 分 / 100）
```

转为前端可用的 TFJS 模型（需额外安装 `tensorflowjs`、`onnx-tf`，受环境兼容性影响，过程可选）：

```powershell
.\venv\Scripts\python.exe export_tfjs.py
# 产出 frontend/public/models/quality/model.json
```

若 TFJS 转换未完成，前端会自动回退到纯规则评分，不影响整体闭环。

## 技术实现要点

### 姿态识别

MediaPipe Pose Landmarker Lite（从 Google CDN 加载 `.task` 文件），端侧 WebGL 推理，输出 33 关键点的归一化 (x, y, z, visibility)。

### 动作评分

对每个动作：
1. 关键关节角度（三点夹角）随时间变化构建状态机：`up → going_down → down → going_up → up`
2. 一次 up→up 闭环即为一个 rep
3. 本次 rep 的评分由 3 个指标加权：
   - 深度分（最低点角度是否达标）
   - 姿态分（躯干/身体线是否挺直）
   - 幅度分（角度变化范围）
4. 同问题 4 秒内不重复语音播报，避免噪声

### LSTM 质量模型

- 输入：连续 30 帧 × 33 关键点 × (x, y, z) = (30, 99)
- 归一化：以髋中点为原点平移，以两肩距为尺度缩放 —— 抗平移、抗远近
- 模型：LSTM(64, 2 层, dropout=0.2) → Linear(32) → Sigmoid
- 输出：[0, 1] 的质量分
- 训练数据：以连续 quality 参数化合成 4 种动作的标准到非标准样本，随机翻转/缩放增强
- 最终融合分 = `0.6 × 规则分 + 0.4 × LSTM 分`

### 后端数据模型

- `User`：用户名、密码哈希（bcrypt）、昵称、身高、体重
- `Workout`：动作类型、时长、次数、均分、消耗卡路里、每次 rep 明细（JSON）
- `Achievement`：成就代码（first_workout / streak_3 / reps_200 / …）

8 个成就规则在 `workouts.py::ACHIEVEMENT_RULES` 中，每次提交新训练后自动判定解锁。

## License

课程项目，仅供学习使用。
