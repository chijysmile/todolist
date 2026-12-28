"""生成 build/icon.ico：16/32/48/256 多尺寸，Win11 accent 蓝圆角卡片 + 白色对勾。
一次性工具，跑完即可删。"""
import os

from PIL import Image, ImageDraw

OUT = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "build", "icon.ico"
)


def make(size: int) -> Image.Image:
    s = size * 8  # 超采样抗锯齿
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    m = int(s * 0.10)
    r = int(s * 0.20)
    d.rounded_rectangle([m, m, s - m, s - m], radius=r, fill=(0, 103, 192, 255))
    w = max(3, int(s * 0.055))  # 对勾线宽
    d.line([s * 0.30, s * 0.52, s * 0.44, s * 0.66], fill=(255, 255, 255, 255), width=w)
    d.line([s * 0.44, s * 0.66, s * 0.72, s * 0.38], fill=(255, 255, 255, 255), width=w)
    return img.resize((size, size), Image.LANCZOS)


sizes = [16, 32, 48, 256]
# 从最大尺寸往下缩放写各档（ICO 的 256 档允许 PNG 压缩内嵌）
base = make(256)
base.save(OUT, format="ICO", sizes=[(x, x) for x in sizes])
print("icon saved:", OUT, os.path.getsize(OUT), "bytes")
