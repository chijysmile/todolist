# 把用户图片转成 build/icon.ico（多尺寸，Win11 圆角风格）
# 用法: python tools/make_icon_from_image.py <source.png|jpg>
# 逻辑: 按脸部位置裁正方形(垂直中心 57%) -> 放大到 512 再缩 256 -> 圆角+透明底 -> 写 16/32/48/256 ico
import os
import sys

from PIL import Image

# 原图 1608x2008，脸部中心约在高度 57% 处；方形裁剪取 1608x1608
CROP = (0, 341, 1608, 1949)          # 对应 1608x2008 的 boat-part-rain.jpg
RADIUS = 46                          # 256 基准下的圆角半径（Win11 squircle 视觉）

src = sys.argv[1]
im = Image.open(src).convert("RGB")
print("source:", im.size)

# 若源图尺寸与 CROP 不匹配（换了图），退化为居中方形裁切
if im.size != (1608, 2008):
    side = min(im.size)
    left, top = (im.width - side) // 2, (im.height - side) // 2
    CROP = (left, top, left + side, top + side)
    print("non-matching source, center-crop:", CROP)

box = im.crop(CROP).resize((256, 256), Image.LANCZOS)

# 圆角蒙版（1x 就够，PIL 放大后边缘更平滑）
mask = Image.new("L", (256, 256), 0)
from PIL import ImageDraw

ImageDraw.Draw(mask).rounded_rectangle((0, 0, 255, 255), RADIUS, fill=255)

out = box.convert("RGBA")
out.putalpha(mask)

base = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "build", "icon.ico")
base = os.path.normpath(base)
out.save(base, format="ICO", sizes=[(16, 16), (32, 32), (48, 48), (256, 256)])
print("wrote:", base, os.path.getsize(base), "bytes")

# 256 预览图（聊天里给用户看效果）
preview = os.path.join(os.path.dirname(os.path.abspath(__file__)), "icon_preview.png")
out.save(preview)
print("preview:", preview)
