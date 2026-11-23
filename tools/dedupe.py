#!/usr/bin/env python3
"""去掉像素完全相同的重复媒体：只保留一份，改写所有 HTML 里的引用，删掉多余文件。
用法：python tools/dedupe.py [项目根目录]
"""
import os
import sys
import glob
import hashlib
from PIL import Image

ROOT = sys.argv[1] if len(sys.argv) > 1 else '.'
AD = os.path.join(ROOT, 'assets')

files = sorted(glob.glob(os.path.join(AD, '*')))
sig = {}
for f in files:
    try:
        im = Image.open(f).convert('RGBA')
        sig[f] = (im.size, hashlib.md5(im.tobytes()).hexdigest())
    except Exception:
        pass  # 非图片（字体等）跳过

seen = {}
alias = {}
for f, key in sig.items():
    if key in seen:
        alias[f] = seen[key]
    else:
        seen[key] = f

if not alias:
    print('✔ 没有重复媒体')
    sys.exit(0)

htmls = [os.path.join(ROOT, 'index.html')] + glob.glob(os.path.join(ROOT, 'components', '*.html'))
updated = 0
for h in htmls:
    if not os.path.exists(h):
        continue
    s = open(h, encoding='utf-8').read()
    orig = s
    for old, new in alias.items():
        s = s.replace('assets/' + os.path.basename(old), 'assets/' + os.path.basename(new))
    if s != orig:
        open(h, 'w', encoding='utf-8').write(s)
        updated += 1

for old in alias:
    os.remove(old)

print('✔ 去重 %d 个重复文件，更新 %d 个 HTML' % (len(alias), updated))
