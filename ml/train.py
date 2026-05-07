"""训练 LSTM 动作质量模型。

输入：(N, 30, 99) 归一化关键点序列
输出：(N,) [0,1] 质量分
"""
from __future__ import annotations

import argparse
from pathlib import Path

import numpy as np
import torch
import torch.nn as nn
from torch.utils.data import DataLoader, TensorDataset


class QualityLSTM(nn.Module):
    def __init__(self, feat_dim: int = 99, hidden: int = 64, layers: int = 2):
        super().__init__()
        self.lstm = nn.LSTM(feat_dim, hidden, num_layers=layers, batch_first=True, dropout=0.2)
        self.head = nn.Sequential(
            nn.Linear(hidden, 32), nn.ReLU(),
            nn.Linear(32, 1), nn.Sigmoid(),
        )

    def forward(self, x):  # (B, T, F)
        _, (h, _) = self.lstm(x)
        return self.head(h[-1]).squeeze(-1)  # (B,)


def main(data_dir: str, epochs: int, out_dir: str):
    data = Path(data_dir)
    X = np.load(data / "X.npy")
    Y = np.load(data / "Y.npy")
    print(f"data: X {X.shape}, Y {Y.shape}")

    # 以髋部中点为原点做平移归一化（抗平移 / 尺度），减轻模型记忆绝对坐标
    # MediaPipe 索引 23/24 为左右髋；99 = 33*3，对应 x, y, z
    X = X.reshape(X.shape[0], X.shape[1], 33, 3).copy()
    hip = (X[:, :, 23, :] + X[:, :, 24, :]) / 2.0  # (N, T, 3)
    X -= hip[:, :, None, :]
    # 以两肩距离作为尺度
    shoulder_dist = np.linalg.norm(X[:, :, 11, :2] - X[:, :, 12, :2], axis=-1, keepdims=True)  # (N, T, 1)
    scale = np.mean(shoulder_dist, axis=1, keepdims=True) + 1e-6  # (N, 1, 1)
    X = X / scale[..., None]
    X = X.reshape(X.shape[0], X.shape[1], 99).astype(np.float32)

    n = len(X)
    split = int(n * 0.9)
    xt, xv = X[:split], X[split:]
    yt, yv = Y[:split], Y[split:]
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")

    train_ds = TensorDataset(torch.from_numpy(xt), torch.from_numpy(yt))
    val_ds = TensorDataset(torch.from_numpy(xv), torch.from_numpy(yv))
    tr = DataLoader(train_ds, batch_size=64, shuffle=True)
    vl = DataLoader(val_ds, batch_size=128)

    model = QualityLSTM().to(device)
    opt = torch.optim.Adam(model.parameters(), lr=1e-3)
    loss_fn = nn.MSELoss()

    best = 1e9
    out_path = Path(out_dir)
    out_path.mkdir(parents=True, exist_ok=True)

    for ep in range(1, epochs + 1):
        model.train()
        total = 0.0
        for x, y in tr:
            x, y = x.to(device), y.to(device)
            pred = model(x)
            loss = loss_fn(pred, y)
            opt.zero_grad(); loss.backward(); opt.step()
            total += loss.item() * len(x)
        tr_loss = total / len(train_ds)

        model.eval()
        tot = 0.0
        with torch.no_grad():
            for x, y in vl:
                x, y = x.to(device), y.to(device)
                pred = model(x)
                tot += loss_fn(pred, y).item() * len(x)
        va_loss = tot / len(val_ds)
        print(f"ep {ep:02d}  train {tr_loss:.4f}  val {va_loss:.4f}")
        if va_loss < best:
            best = va_loss
            torch.save(model.state_dict(), out_path / "quality_lstm.pth")

    # 导出 ONNX
    model.load_state_dict(torch.load(out_path / "quality_lstm.pth", map_location=device))
    model.eval()
    dummy = torch.randn(1, 30, 99, device=device)
    onnx_path = out_path / "quality_lstm.onnx"
    torch.onnx.export(
        model, dummy, str(onnx_path),
        input_names=["input"], output_names=["score"],
        dynamic_axes={"input": {0: "batch"}, "score": {0: "batch"}},
        opset_version=14,
    )
    print(f"exported {onnx_path}")


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--data", default=str(Path(__file__).resolve().parent / "data"))
    p.add_argument("--out", default=str(Path(__file__).resolve().parent / "models"))
    p.add_argument("--epochs", type=int, default=20)
    args = p.parse_args()
    main(args.data, args.epochs, args.out)
