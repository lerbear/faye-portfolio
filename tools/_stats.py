import math

SIZE = 256


def u32(v): return v & 0xFFFFFFFF


def s32(v):
    v &= 0xFFFFFFFF
    return v - 0x100000000 if v >= 0x80000000 else v


def hash2d(ix, iy, period, seed):
    x = ((ix % period) + period) % period
    y = ((iy % period) + period) % period
    n = x * 374761393 + y * 668265263 + seed * 1442695041
    a = s32(u32(n))
    t = s32(u32(a ^ (a >> 13)))
    t = s32(u32(t * 1274126177))
    b = s32(u32(t))
    return u32(b ^ (b >> 16)) / 4294967295.0


def periodic_noise(x, y, freq, seed):
    fx = (x / SIZE) * freq
    fy = (y / SIZE) * freq
    x0 = math.floor(fx); y0 = math.floor(fy)
    tx = fx - x0; ty = fy - y0
    u = tx * tx * (3 - 2 * tx); v = ty * ty * (3 - 2 * ty)
    c00 = hash2d(x0, y0, freq, seed); c10 = hash2d(x0 + 1, y0, freq, seed)
    c01 = hash2d(x0, y0 + 1, freq, seed); c11 = hash2d(x0 + 1, y0 + 1, freq, seed)
    nx0 = c00 * (1 - u) + c10 * u
    nx1 = c01 * (1 - u) + c11 * u
    return (nx0 * (1 - v) + nx1 * v) - 0.5


tot = [0, 0, 0, 0, 0]
for y in range(SIZE):
    for x in range(SIZE):
        tot[0] += periodic_noise(x, y, 32, 11)
        tot[1] += periodic_noise(x, y, 64, 29)
        tot[2] += periodic_noise(x, y, 128, 53)
        tot[3] += hash2d(x, y, SIZE, 97) - 0.5
n = SIZE * SIZE
print('各项均值:', ['%.5f' % (t / n) for t in tot])
