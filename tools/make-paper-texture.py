# -*- coding: utf-8 -*-
"""按「纸张纹理实验室」同款算法生成 50% 中性灰无缝纸纹贴图。
   - 周期性 value noise（多频段）+ 细颗粒 + 微量纤维杂点，围绕 #808080 起伏
   - soft-light / overlay 下不偏色相
用法：python tools/make-paper-texture.py [intensity] [输出路径]
"""
import sys
import math
from PIL import Image

INTENSITY = int(sys.argv[1]) if len(sys.argv) > 1 else 100
OUT = sys.argv[2] if len(sys.argv) > 2 else r'E:\MyProjects\作品集\canva-portfolio\assets\paper-texture.png'
SIZE = 256


def u32(v):
    return v & 0xFFFFFFFF


def s32(v):
    v &= 0xFFFFFFFF
    return v - 0x100000000 if v >= 0x80000000 else v


def hash2d(ix, iy, period, seed):
    """均匀哈希：原版用的 `((n^(n>>13))*C)^(n>>16)` 实测均值只有 0.25（整体偏暗），
    这里换成 splitmix 风格的三段混淆，输出 [0,1] 均匀分布。"""
    x = ((ix % period) + period) % period
    y = ((iy % period) + period) % period
    m = 0xFFFFFFFF
    n = (x * 0x9E3779B1 + y * 0x85EBCA6B + seed * 0xC2B2AE35) & m
    n = ((n ^ (n >> 16)) * 0x7FEB352D) & m
    n = ((n ^ (n >> 15)) * 0x846CA68B) & m
    n = n ^ (n >> 16)
    return n / m


def periodic_noise(x, y, freq, seed):
    fx = (x / SIZE) * freq
    fy = (y / SIZE) * freq
    x0 = math.floor(fx)
    y0 = math.floor(fy)
    tx = fx - x0
    ty = fy - y0
    u = tx * tx * (3 - 2 * tx)
    v = ty * ty * (3 - 2 * ty)
    c00 = hash2d(x0, y0, freq, seed)
    c10 = hash2d(x0 + 1, y0, freq, seed)
    c01 = hash2d(x0, y0 + 1, freq, seed)
    c11 = hash2d(x0 + 1, y0 + 1, freq, seed)
    nx0 = c00 * (1 - u) + c10 * u
    nx1 = c01 * (1 - u) + c11 * u
    return (nx0 * (1 - v) + nx1 * v) - 0.5


amplitude = (INTENSITY / 100.0) * 58
img = Image.new('RGB', (SIZE, SIZE))
px = img.load()
for y in range(SIZE):
    for x in range(SIZE):
        n1 = periodic_noise(x, y, 32, 11) * 0.45
        n2 = periodic_noise(x, y, 64, 29) * 0.65
        n3 = periodic_noise(x, y, 128, 53) * 0.85
        fine = (hash2d(x, y, SIZE, 97) - 0.5) * 0.95
        speck = hash2d(x, y, SIZE, 193)
        fiber = -0.85 if speck > 0.9965 else (0.65 if speck < 0.003 else 0.0)
        val = max(0, min(255, round(128 + (n1 + n2 + n3 + fine + fiber) * amplitude)))
        px[x, y] = (val, val, val)

img.save(OUT)
print('✔ 纸纹贴图 → %s（%d×%d，强度 %d%%，平均亮度约 128 的纯中性灰）' % (OUT, SIZE, SIZE, INTENSITY))
