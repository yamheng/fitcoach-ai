"""合成深蹲 / 俯卧撑 / 弓步蹲 / 开合跳的姿态序列。

基本思路：用正弦曲线在各关键关节角度之间摆动，映射回归一化的 33 个 2D 关键点坐标，
叠加高斯抖动作为"正确"样本；然后按规则生成几种典型错误（幅度不足、驼背、塌腰等），
对同一段标准动作做几何扰动，作为"不标准"样本。

输出：X.npy (N, 30, 99)  Y.npy (N,)   每条序列长度 30 帧。
"""
from __future__ import annotations

import argparse
from pathlib import Path

import numpy as np

WINDOW = 30
LM_COUNT = 33
FEAT = LM_COUNT * 3  # x, y, z

RNG = np.random.default_rng(42)


def _base_skeleton():
    """返回一个长度 33 × 3 的基线站立姿态（归一化坐标）。"""
    pose = np.zeros((LM_COUNT, 3), dtype=np.float32)
    # 简化：只设置我们会用到的关键点
    pose[0] = (0.50, 0.12, 0.0)   # nose
    pose[11] = (0.43, 0.25, 0.0); pose[12] = (0.57, 0.25, 0.0)  # shoulder
    pose[13] = (0.40, 0.40, 0.0); pose[14] = (0.60, 0.40, 0.0)  # elbow
    pose[15] = (0.38, 0.55, 0.0); pose[16] = (0.62, 0.55, 0.0)  # wrist
    pose[23] = (0.45, 0.55, 0.0); pose[24] = (0.55, 0.55, 0.0)  # hip
    pose[25] = (0.45, 0.72, 0.0); pose[26] = (0.55, 0.72, 0.0)  # knee
    pose[27] = (0.45, 0.92, 0.0); pose[28] = (0.55, 0.92, 0.0)  # ankle
    pose[31] = (0.45, 0.96, 0.0); pose[32] = (0.55, 0.96, 0.0)  # foot
    return pose


def synth_squat(n_frames: int, quality: float):
    """quality ∈ [0, 1]，越大动作越标准（幅度越大，腰越直）。"""
    seq = np.zeros((n_frames, LM_COUNT, 3), dtype=np.float32)
    base = _base_skeleton()
    depth = 0.02 + 0.28 * quality
    back_tilt = 0.15 * (1 - quality)
    for t in range(n_frames):
        phase = np.sin(2 * np.pi * t / n_frames) * 0.5 + 0.5
        frame = base.copy()
        drop = phase * depth
        frame[[11, 12, 13, 14, 15, 16], 1] += drop
        frame[[11, 12, 13, 14, 15, 16], 0] += phase * back_tilt
        frame[[23, 24], 1] += drop * 1.1
        frame[[25, 26], 1] += drop * 0.5
        frame[[25, 26], 1] -= phase * (0.02 + 0.20 * quality)
        frame += RNG.normal(0, 0.003, frame.shape).astype(np.float32)
        seq[t] = frame
    return seq


def synth_pushup(n_frames: int, quality: float):
    seq = np.zeros((n_frames, LM_COUNT, 3), dtype=np.float32)
    base = _base_skeleton().copy()
    base[[11, 12]] = [(0.25, 0.50, 0.0), (0.25, 0.54, 0.0)]
    base[[13, 14]] = [(0.40, 0.50, 0.0), (0.40, 0.54, 0.0)]
    base[[15, 16]] = [(0.55, 0.50, 0.0), (0.55, 0.54, 0.0)]
    base[[23, 24]] = [(0.60, 0.52, 0.0), (0.60, 0.54, 0.0)]
    base[[25, 26]] = [(0.75, 0.52, 0.0), (0.75, 0.54, 0.0)]
    base[[27, 28]] = [(0.90, 0.52, 0.0), (0.90, 0.54, 0.0)]
    depth = 0.01 + 0.20 * quality
    sag = 0.14 * (1 - quality)
    for t in range(n_frames):
        phase = np.sin(2 * np.pi * t / n_frames) * 0.5 + 0.5
        frame = base.copy()
        drop = phase * depth
        frame[[11, 12, 23, 24, 25, 26, 27, 28], 1] += drop
        frame[[23, 24], 1] += sag
        frame[[15, 16], 0] -= phase * (0.01 + 0.10 * quality)
        frame += RNG.normal(0, 0.003, frame.shape).astype(np.float32)
        seq[t] = frame
    return seq


def synth_lunge(n_frames: int, quality: float):
    seq = np.zeros((n_frames, LM_COUNT, 3), dtype=np.float32)
    base = _base_skeleton()
    depth = 0.02 + 0.22 * quality
    for t in range(n_frames):
        phase = np.sin(2 * np.pi * t / n_frames) * 0.5 + 0.5
        frame = base.copy()
        frame[25, 0] -= 0.05; frame[27, 0] -= 0.08
        drop = phase * depth
        frame[[11, 12, 23, 24, 25, 26], 1] += drop
        frame[25, 1] -= phase * (0.01 + 0.10 * quality)
        frame += RNG.normal(0, 0.003, frame.shape).astype(np.float32)
        seq[t] = frame
    return seq


def synth_jumping_jack(n_frames: int, quality: float):
    seq = np.zeros((n_frames, LM_COUNT, 3), dtype=np.float32)
    base = _base_skeleton()
    arm_reach = 0.05 + 0.35 * quality
    feet_reach = 0.01 + 0.18 * quality
    for t in range(n_frames):
        phase = np.sin(2 * np.pi * t / n_frames) * 0.5 + 0.5
        frame = base.copy()
        frame[[15, 16], 1] -= phase * arm_reach
        frame[15, 0] -= phase * 0.05; frame[16, 0] += phase * 0.05
        frame[27, 0] -= phase * feet_reach; frame[28, 0] += phase * feet_reach
        frame += RNG.normal(0, 0.003, frame.shape).astype(np.float32)
        seq[t] = frame
    return seq


GENERATORS = {
    "squat": synth_squat,
    "pushup": synth_pushup,
    "lunge": synth_lunge,
    "jumping_jack": synth_jumping_jack,
}


def main(n_per_class: int = 800, out_dir: str = "ml/data"):
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)

    xs, ys = [], []
    for _ex, gen in GENERATORS.items():
        for _ in range(n_per_class):
            q = float(RNG.random())  # 连续 [0,1] 的质量标签
            seq = gen(WINDOW, q)
            # 随机水平翻转
            if RNG.random() < 0.5:
                seq = seq.copy()
                seq[..., 0] = 1 - seq[..., 0]
            # 随机尺度 / 平移
            seq[..., :2] = seq[..., :2] * RNG.uniform(0.95, 1.05) + RNG.uniform(-0.03, 0.03, size=(1, 1, 2))
            xs.append(seq.reshape(WINDOW, FEAT))
            ys.append(q)
    X = np.stack(xs).astype(np.float32)
    Y = np.array(ys, dtype=np.float32)
    # 打乱
    idx = RNG.permutation(len(X))
    X, Y = X[idx], Y[idx]
    np.save(out / "X.npy", X)
    np.save(out / "Y.npy", Y)
    print(f"wrote {out/'X.npy'} shape={X.shape}")
    print(f"wrote {out/'Y.npy'} shape={Y.shape}")


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--n", type=int, default=800, help="每类样本数")
    p.add_argument("--out", default=str(Path(__file__).resolve().parent / "data"))
    args = p.parse_args()
    main(args.n, args.out)
