// 对照实验室页面里的算法，逐点比对 Python 移植是否一致
function hash2D(ix, iy, period, seed) {
  const x = ((ix % period) + period) % period;
  const y = ((iy % period) + period) % period;
  let n = x * 374761393 + y * 668265263 + seed * 1442695041;
  n = (n ^ (n >> 13)) * 1274126177;
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}
for (const [x, y, p, s] of [[0, 0, 32, 11], [1, 2, 32, 11], [100, 200, 256, 97], [5, 5, 64, 29], [13, 200, 256, 193]]) {
  console.log(x, y, p, s, '→', hash2D(x, y, p, s).toFixed(6));
}
