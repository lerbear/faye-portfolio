#!/usr/bin/env python3
"""把背景纹理转成灰度版，供 CSS 混合模式换色用。
用法：python tools/make-gray-texture.py <输入图> <输出图>
"""
import sys
from PIL import Image, ImageEnhance

src, dst = sys.argv[1], sys.argv[2]
im = Image.open(src).convert("L")              # 亮度灰度
im = ImageEnhance.Contrast(im).enhance(1.08)   # 轻微提对比，叠深色时不至于糊没
im.save(dst, quality=90)
print(dst)
