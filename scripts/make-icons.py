"""Generate PWA icons at 192 and 512 px using PIL.
Run: python scripts/make-icons.py
"""
from PIL import Image, ImageDraw
from pathlib import Path
import math

OUT = Path(__file__).resolve().parent.parent / "frontend" / "public"
OUT.mkdir(parents=True, exist_ok=True)


def make_icon(size: int):
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)

    # 渐变背景
    bg_top = (6, 182, 212)
    bg_bot = (14, 116, 144)
    for y in range(size):
        t = y / size
        r = int(bg_top[0] * (1 - t) + bg_bot[0] * t)
        g = int(bg_top[1] * (1 - t) + bg_bot[1] * t)
        b = int(bg_top[2] * (1 - t) + bg_bot[2] * t)
        d.line([(0, y), (size, y)], fill=(r, g, b, 255))

    # 圆角蒙版
    mask = Image.new("L", (size, size), 0)
    md = ImageDraw.Draw(mask)
    radius = int(size * 0.22)
    md.rounded_rectangle([(0, 0), (size, size)], radius=radius, fill=255)
    rounded = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    rounded.paste(img, (0, 0), mask)

    d = ImageDraw.Draw(rounded)
    w = max(3, size // 20)

    # 人形小人
    cx = size // 2
    head_r = size // 10
    head_y = int(size * 0.30)
    d.ellipse(
        [(cx - head_r, head_y - head_r), (cx + head_r, head_y + head_r)],
        outline=(255, 255, 255, 255), width=w,
    )
    body_top = head_y + head_r
    body_bot = int(size * 0.65)
    d.line([(cx, body_top), (cx, body_bot)], fill=(255, 255, 255, 255), width=w)
    # 手臂（举起）
    arm_y = int(size * 0.45)
    arm_len = int(size * 0.22)
    d.line([(cx, arm_y), (cx - arm_len, arm_y - int(size * 0.06))], fill=(255, 255, 255, 255), width=w)
    d.line([(cx, arm_y), (cx + arm_len, arm_y - int(size * 0.06))], fill=(255, 255, 255, 255), width=w)
    # 腿
    leg_len = int(size * 0.25)
    d.line([(cx, body_bot), (cx - int(leg_len * 0.7), body_bot + leg_len)], fill=(255, 255, 255, 255), width=w)
    d.line([(cx, body_bot), (cx + int(leg_len * 0.7), body_bot + leg_len)], fill=(255, 255, 255, 255), width=w)

    return rounded


for s in (192, 512):
    icon = make_icon(s)
    icon.save(OUT / f"icon-{s}.png")
    print(f"wrote {OUT / f'icon-{s}.png'}")
