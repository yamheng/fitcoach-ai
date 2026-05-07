"""打印局域网 IPv4 和访问 URL，同时在终端用字符输出二维码。
Run: python scripts/show-qr.py [--port 5173]
"""
from __future__ import annotations

import argparse
import socket
import sys


def get_lan_ips() -> list[str]:
    """收集所有候选 IPv4，过滤掉回环 / link-local / CGNAT / 虚拟网段。"""
    ips: list[str] = []
    try:
        hostname = socket.gethostname()
        for info in socket.getaddrinfo(hostname, None, family=socket.AF_INET):
            ip = info[4][0]
            if ip in ips:
                continue
            ips.append(ip)
    except socket.gaierror:
        pass

    def is_good(ip: str) -> bool:
        if ip.startswith("127."):
            return False
        if ip.startswith("169.254."):
            return False
        if ip.startswith("198.18.") or ip.startswith("198.19."):
            return False  # 常见虚拟网卡（如某些 VPN）
        # 优先私有网段（家庭 WiFi）
        return True

    good = [ip for ip in ips if is_good(ip)]
    # 家庭 WiFi 最常见 192.168.x / 10.x，把它们排前面
    good.sort(key=lambda ip: (
        0 if ip.startswith("192.168.") else
        1 if ip.startswith("10.") else
        2 if ip.startswith("172.") else 9
    ))
    return good or ["127.0.0.1"]


def render_qr_ascii(url: str) -> bool:
    """打印二维码。支持 UTF-8 则用块字符，否则用 # 号，保证不崩。"""
    try:
        import qrcode  # type: ignore
    except ImportError:
        return False

    qr = qrcode.QRCode(border=1)
    qr.add_data(url)
    qr.make(fit=True)
    matrix = qr.get_matrix()

    enc = (sys.stdout.encoding or "").lower()
    unicode_ok = "utf" in enc
    # 有的 Windows cmd 虽然 codepage 改成了 65001，encoding 仍是 utf-8
    # 用 try 再兜一次
    def safe_print(line: str):
        try:
            print(line)
        except UnicodeEncodeError:
            print(line.encode("ascii", errors="replace").decode("ascii"))

    if unicode_ok:
        for y in range(0, len(matrix), 2):
            row1 = matrix[y]
            row2 = matrix[y + 1] if y + 1 < len(matrix) else [False] * len(row1)
            line = ""
            for x in range(len(row1)):
                top, bot = row1[x], row2[x]
                line += "█" if (top and bot) else "▀" if top else "▄" if bot else " "
            safe_print(line)
    else:
        # 降级为 ## 块
        for row in matrix:
            safe_print("".join("##" if c else "  " for c in row))
    return True


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--port", type=int, default=5173)
    p.add_argument("--scheme", default="http", choices=["http", "https"])
    args = p.parse_args()

    # 在 Windows 下把 stdout 切成 UTF-8，降低乱码概率
    if sys.platform == "win32":
        try:
            sys.stdout.reconfigure(encoding="utf-8")  # Py3.7+
        except Exception:
            pass

    ips = get_lan_ips()
    primary = ips[0]
    url = f"{args.scheme}://{primary}:{args.port}"
    local_url = f"{args.scheme}://localhost:{args.port}"

    print("=" * 56)
    print("FitCoach AI 访问地址:")
    print(f"  电脑本地:  {local_url}")
    print(f"  手机访问:  {url}")
    if len(ips) > 1:
        print(f"  其他网卡: {', '.join(ips[1:])}")
    print("=" * 56)
    print()
    if not render_qr_ascii(url):
        print("(提示: pip install qrcode 可显示扫码二维码)")
    print()
    print("使用步骤：")
    print("  1. 电脑和手机连接到同一 WiFi。")
    print(f"  2. 手机浏览器打开：{url}")
    print("     或用微信/浏览器扫上面的二维码。")
    print("  3. 允许摄像头权限。")
    print("  4. 浏览器菜单 -> 添加到主屏幕 = 变成 App 图标。")
    print()
    if args.scheme == "https":
        print("HTTPS 首次访问会警告证书不受信任，点\"高级\" -> \"继续访问\" 即可。")
    else:
        print("摄像头被拦截？ 使用 scripts\\start-https.bat 走 HTTPS。")


if __name__ == "__main__":
    main()
