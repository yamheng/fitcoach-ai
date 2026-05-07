# FitCoach AI — ML 训练流水线

## 1. 合成数据

基于规则参数化生成 4 类动作（深蹲 / 俯卧撑 / 弓步 / 开合跳）的 30 帧关键点序列。
每类生成 "标准" 和 "不标准" 两种样本，不标准样本通过缩小动作幅度、增加躯干前倾、塌腰等扰动得到。

```
python ml/synth_data.py --n 800
# 输出 ml/data/X.npy (3200, 30, 99), Y.npy (3200,)
```

## 2. 训练 LSTM

输入 (B, 30, 99) → LSTM (hidden=64, layers=2) → Linear+Sigmoid → 质量分 [0, 1]

```
pip install -r ml/requirements.txt
python ml/train.py --epochs 20
# 产出 ml/models/quality_lstm.pth 与 quality_lstm.onnx
```

## 3. 导出为 TensorFlow.js

前端使用 `tf.loadGraphModel('/models/quality/model.json')` 加载。

```
python ml/export_tfjs.py
# 产出 frontend/public/models/quality/model.json + *.bin
```

> 若 TensorFlow.js 转换链在本机安装困难（tensorflowjs 对 TF/Py 版本敏感），
> 前端已内置回退：未检测到模型文件时自动使用纯规则分，不影响闭环演示。

## 4. 模型说明

- **BlazePose (MediaPipe)** 负责端侧 33 关键点输出（x, y, z, visibility），已内置于前端，无需训练。
- **LSTM Quality Scorer** 给出对"整段动作序列是否标准"的整体评分，弥补规则评分只看当前帧的缺陷。
- 前端最终分数 = `0.6 * 规则分 + 0.4 * LSTM 分`（若 LSTM 可用）。
