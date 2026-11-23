/*
 * Canva 风格「justify rows」画廊布局算法
 *
 * 实测结论（来源：Canva /s/designs 移动端 SingleFile 快照，8/8 行精确吻合）
 * --------------------------------------------------------------
 * 1. Canva 不是 CSS columns，也不是 CSS grid。
 *    它是 JS 布局引擎：先算好每行高度和每张卡宽度，
 *    再写成 CSS 自定义属性 --x-width / --x-height 下发给 DOM。
 *
 * 2. 行的几何规则（justify rows）：
 *      行内所有卡片等高 h
 *      每张卡宽度 = 它的画幅比例 r_i × h
 *      整行恰好撑满容器内容宽 W：
 *        Σ(r_i × h) + (n-1) × G = W
 *      =>  h = (W - (n-1) × G) / Σr_i
 *    实测 8 行全部吻合到小数第 4 位。
 *
 * 3. 混合画幅会出现在同一行：
 *    16:9 与 9:16 并排时，16:9 被压窄（253px）去迁就 9:16（101px），
 *    两者等高 142px。行宽仍然是 370px（满宽）。
 *
 * 4. 间距：桌面 24px，移动端 16px。
 *
 * 5. 分行时机：Canva 用的是「几何 + 内容」双判据。
 *    实测存在比例完全相同的两张卡（都是 16:9 + 9:16）却一次成对、
 *    一次被拆开 —— 所以它内部还有一层按设计类型配对的逻辑。
 *    本实现用纯几何判据（贪心 + 行高上下限 + 不允许孤立超高卡），
 *    得到的行构成与 Canva 实测高度接近。
 */

(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.CanvaLayout = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  // 画幅比例表：key 与 videos.json 里的 aspect 字段一致
  const ASPECT_RATIO = {
    "16:9": 16 / 9,      // 1.7778 横版
    "9:16": 9 / 16,      // 0.5625 竖版
    "1:1": 1,            // 1.0 方版
    "4:3": 4 / 3,        // 1.3333
    "3:4": 3 / 4,        // 0.75
    "4:5": 4 / 5,        // 0.8
    "5:4": 5 / 4,        // 1.25
    "3:2": 3 / 2,        // 1.5
    "2:3": 2 / 3,        // 0.6667
  };

  // 视口宽度 -> 布局参数（对应 Canva 实测值）
  function paramsFor(width) {
    if (width <= 720) {
      return { gap: 16, minH: 140, maxH: 280 };   // 移动端
    }
    if (width <= 1024) {
      return { gap: 20, minH: 165, maxH: 300 };   // 平板
    }
    return { gap: 24, minH: 180, maxH: 300 };       // 桌面（Canva 实测 24px）
  }

  // 一行按 justify 规则应有的高度
  function justifiedHeight(ratios, W, G) {
    if (!ratios.length) return 0;
    let sum = 0;
    for (const r of ratios) sum += r;
    if (sum <= 0) return 0;
    return (W - (ratios.length - 1) * G) / sum;
  }

  /**
   * @param {number[]} ratios  按顺序排列的画幅比例
   * @param {number}   W       容器内容宽度（px）
   * @param {object}   [opts]  { gap, minH }
   * @returns {{height:number, widths:number[], ratios:number[]}[]}
   */
  function layoutRows(ratios, W, opts) {
    const o = opts || {};
    const G = o.gap != null ? o.gap : 24;
    const minH = o.minH != null ? o.minH : 150;
    const maxH = o.maxH != null ? o.maxH : 300;

    const rows = [];
    let cur = [];

    for (let i = 0; i < ratios.length; i++) {
      const r = ratios[i];

      if (cur.length === 0) {
        cur = [r];
        continue;
      }

      const trial = cur.concat(r);
      const h = justifiedHeight(trial, W, G);

      // 竖版卡（比例 < 1）单独成行会离谱地高：
      // 9:16 在 362px 宽的容器里单独一行 = 643px 高。
      // 所以哪怕会挤扁一点，也优先拉一张来凑同行。
      const lonePortrait = cur.length === 1 && cur[0] < 1;
      if (lonePortrait && h >= Math.min(minH * 0.6, 90)) {
        cur = trial;
        continue;
      }

      // 加入后行高会低于可读下限，就收尾开新行
      if (h < minH) {
        rows.push(cur);
        cur = [r];
      } else {
        cur = trial;
      }
    }
    if (cur.length) rows.push(cur);

    // 后处理：不允许出现「孤立竖版行」（最后一行没有后继卡片可拉）
    for (let i = 0; i < rows.length; i++) {
      if (rows[i].length === 1 && rows[i][0] < 1) {
        if (i + 1 < rows.length) {
          rows[i] = rows[i].concat(rows[i + 1]);
          rows.splice(i + 1, 1);
        } else if (i > 0) {
          rows[i - 1].push(rows[i][0]);
          rows.splice(i, 1);
          i--;
        }
      }
    }

    // 关键：只在行高超过上限时才夹取。
    // 一旦把 h 夹住，这一行就撑不满容器宽度（Canva 实测每一行都精确等于 W），
    // 这种行标记为 partial，由调用方居中显示 —— 竖版卡在宽屏上才不会被撑成巨型卡。
    return rows.map((row) => {
      const ratioSum = row.reduce((s, r) => s + r, 0);
      const avail = W - (row.length - 1) * G;
      const rawH = avail / ratioSum;

      const capped = rawH > maxH;
      const h = capped ? maxH : rawH;

      // 宽度不做取整 —— Canva 用的是小数像素（如 253.2245445400693px），
      // 取整会累积误差导致整行溢出、并让卡片轻微变形。
      const widths = row.map((r) => r * h);

      return { height: h, widths, ratios: row, filled: !capped };
    });
  }

  return { ASPECT_RATIO, paramsFor, layoutRows, justifiedHeight };
});
