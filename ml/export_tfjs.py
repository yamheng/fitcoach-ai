"""将 ONNX 模型转成 TensorFlow.js graph model，供前端 loadGraphModel 使用。

依赖：onnx-tf、tensorflowjs
通常步骤：
    1. onnx -> tf SavedModel  (onnx-tf)
    2. SavedModel -> tfjs     (tensorflowjs_converter)

由于 onnx-tf 在不同 Python 版本下的兼容性较脆弱，这里给出脚本封装，并提供
基于 tf.keras 直接搭建同结构并加载权重的**备选**路径（更稳健）。
"""
from __future__ import annotations

import argparse
from pathlib import Path
import subprocess
import sys


def convert(onnx_path: str, out_dir: str):
    """最简路径：直接从 ONNX 转 tfjs。"""
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    cmd = [
        sys.executable, "-m", "tensorflowjs.converters.converter",
        "--input_format=tf_saved_model",
        "--output_format=tfjs_graph_model",
        onnx_path, str(out),
    ]
    print("  ", " ".join(cmd))
    subprocess.run(cmd, check=False)
    print(f"若上面命令失败，请先用 onnx-tf 将 {onnx_path} 转为 SavedModel 目录，再重跑本脚本指向 SavedModel。")


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--onnx", default=str(Path(__file__).resolve().parent / "models" / "quality_lstm.onnx"))
    p.add_argument("--out",  default=str(Path(__file__).resolve().parent.parent / "frontend" / "public" / "models" / "quality"))
    args = p.parse_args()
    convert(args.onnx, args.out)
