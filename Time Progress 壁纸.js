// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-purple; icon-glyph: photo;
// Time Progress — 锁屏壁纸生成
// Version 1.3
//
// 在 App 里运行这个脚本（不要挂桌面）：它按当前屏幕尺寸画一张壁纸，
// 存进相册，然后把图片弹出来给你看。
//
// 版面：上半部留白（系统时间 + 你的锁屏组件），下半部三块，统一成
// 「左边标题 + 大百分比，右边图形」：
//   今年 —— 右标尺
//   本月 —— 右日历格（日期数字，今天高亮）
//   本周 —— 右点阵
//
// 关于「设墙纸时要捏合一下」：iOS 的壁纸预览默认会把图放大并偏移，
// 所以这里先做反向补偿（见下面的 WALLPAPER_* 参数），画出来的图在
// 预览里就是最终该有的大小，不用再捏合。
//
// 注意：iOS 没有设置壁纸的接口，快捷指令里也没有这个动作，
// 所以每次都要手动去「设置 → 墙纸」选这张图。数据不会自己更新。

/* ------------------------------------------------------------ 可调参数 */

// 内容区起始位置（占整屏高度比例）。跟锁屏组件打架就往下调大。
const PANEL_TOP_RATIO = 0.40
// 左右边距（点）
const MARGIN = 22
// 左栏（标题 + 大数字 + 小注）的宽度（点）
const LABEL_W = 112
// 左栏与图形之间的空隙（点）
const COL_GAP = 10
// 三块之间的间隔（点）
const ROW_GAP = 10
// 是否额外画「今日」
const SHOW_TODAY = false

/* ---- 壁纸预览补偿（默认关闭） ----
   两次真机截图量出来的预览比例并不一致（一次 1.275，一次 1.43），说明 iOS 的
   预览初始取景不是固定值，写死补偿只会这次对下次错。所以默认按 1:1 出图：
   只要在设墙纸的预览页把右下角「视角缩放」关掉，显示就是 1:1，和脚本一致。
   如果你偏要补偿，把 PREVIEW_ZOOM 设成实测倍数、PREVIEW_SHIFT_* 设成实测偏移即可。 */
const PREVIEW_ZOOM = 1.0
const PREVIEW_SHIFT_X = 0.0
const PREVIEW_SHIFT_Y = 0.0

/* ------------------------------------------------------------ 开始绘制 */

const screen = Device.screenSize()
const W = screen.width
const H = screen.height

// 反向补偿：内容先缩小 1/ZOOM，再挪到预览裁切后的正确位置
const S = 1 / PREVIEW_ZOOM
const OFF_X = -PREVIEW_SHIFT_X * S * W
const OFF_Y = -PREVIEW_SHIFT_Y * S * H

// 设计坐标 → 画布坐标
const X = (v) => OFF_X + v * S
const Y = (v) => OFF_Y + v * S
const SIZE = (v) => v * S
const RECT = (x, y, w, h) => new Rect(X(x), Y(y), SIZE(w), SIZE(h))

const ctx = new DrawContext()
ctx.size = new Size(W, H)
ctx.opaque = true
ctx.respectScreenScale = true

const C = {
  top: "#161617",
  bottom: "#0A0A0B",
  text: "#FFFFFF",
  label: "#9A9A9F",
  dim: "#6E6E73",
  track: "#333336",
  past: "#E5E5EA",
  future: "#48484A",
  accent: "#FFD60A",
  accent2: "#30D158",
  accent3: "#0A84FF"
}

// 背景铺满整张画布，不参与补偿
drawGradient(ctx, W, H, C.top, C.bottom)

const now = new Date()
const stats = timeStats(now)

const rows = [
  {label: "今年已过", fraction: stats.year, kind: "ruler", color: C.accent, detail: `第 ${stats.dayOfYear} 天`, height: 76},
  {label: "本月已过", fraction: stats.month, kind: "calendar", color: C.accent2, detail: `剩 ${stats.daysInMonth - now.getDate()} 天`, height: 168},
  {label: "本周已过", fraction: stats.week, kind: "dots", color: C.accent3, detail: `第 ${stats.weekday} 天`, height: 76, total: 7, current: stats.weekday - 1}
]

if (SHOW_TODAY) {
  rows.unshift({label: "今日已过", fraction: stats.day, kind: "dots", color: "#FF453A", detail: `${now.getHours()}/24 小时`, height: 76, total: 24, current: now.getHours()})
}

// 缩放后仍然保持：内容顶部落在 PANEL_TOP_RATIO、左右居中
const topTarget = H * PANEL_TOP_RATIO
let y = (topTarget - OFF_Y) / S
const contentX = (W - W * S) / 2 + MARGIN * S
const contentW = (W - 2 * MARGIN) * S

for (const row of rows) {
  drawRow(ctx, row, contentX, y, contentW, row.height)
  y += row.height + ROW_GAP
}

const image = ctx.getImage()

// 存相册（没给相册权限也不影响下面预览）
try {
  Photos.save(image).catch((e) => console.log("相册保存失败：" + e))
} catch (e) {
  console.log("相册保存失败：" + e)
}

QuickLook.present(image)
Script.complete()

/* ------------------------------------------------------------ 单块绘制 */

function drawRow(ctx, row, x, top, width, height) {
  const percent = Math.round(row.fraction * 100)
  const f = (size) => size * S

  // 左栏：标题 / 大数字 / 小注
  drawText(ctx, row.label, RECT(x, top + 2, LABEL_W, 16), Font.mediumSystemFont(f(13)), new Color(C.label), "left")
  drawText(ctx, `${percent}%`, RECT(x, top + 18, LABEL_W, 38), Font.semiboldSystemFont(f(30)), new Color(C.text), "left")
  drawText(ctx, row.detail, RECT(x, top + 56, LABEL_W, 14), Font.regularSystemFont(f(10)), new Color(C.dim), "left")

  // 右栏：图形
  const gx = x + LABEL_W + COL_GAP
  const gw = width - LABEL_W - COL_GAP
  const color = new Color(row.color)

  if (row.kind === "ruler") {
    const gh = Math.min(26, height - 8)
    drawYearRuler(ctx, gx, top + (height - gh) / 2, gw, gh, row.fraction, color)
  } else if (row.kind === "calendar") {
    drawMonthGrid(ctx, gx, top, gw, height, now, color)
  } else {
    const gh = Math.min(26, height - 8)
    drawDotStrip(ctx, gx, top + (height - gh) / 2, gw, gh, row.total, row.current, color)
  }
}

// 年：一周一根短刻度，月初一根高刻度，当前位置一个倒三角
function drawYearRuler(ctx, x, top, width, height, fraction, color) {
  const year = now.getFullYear()
  const start = new Date(year, 0, 1).getTime()
  const endTime = new Date(year + 1, 0, 1).getTime()

  const baseline = top + height
  const longTick = height - 10
  const shortTick = longTick * 0.55
  const tickW = SIZE(1.5)

  for (let t = start; t < endTime; t += 7 * 86400000) {
    const ratio = (t - start) / (endTime - start)
    ctx.setFillColor(t <= now.getTime() ? color : new Color(C.track))
    ctx.fillRect(new Rect(X(x + ratio * width), Y(baseline - longTick), tickW, SIZE(longTick)))
  }

  for (let m = 0; m < 12; m++) {
    const t = new Date(year, m, 1).getTime()
    const ratio = (t - start) / (endTime - start)
    ctx.setFillColor(t <= now.getTime() ? color : new Color(C.track))
    ctx.fillRect(new Rect(X(x + ratio * width), Y(baseline - shortTick), tickW, SIZE(shortTick)))
  }

  const markerX = x + Math.min(1, Math.max(0, fraction)) * width
  ctx.setFillColor(color)
  for (let i = 0; i < 6; i++) {
    const w = 10 - i * 1.5
    ctx.fillRect(RECT(markerX - w / 2, top + i * 1.2, w, 1.4))
  }
}

// 月：7 列日历格（周一起始），只画日期数字；今天实心圆高亮
function drawMonthGrid(ctx, x, top, width, height, date, color) {
  const daysInMonth = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate()
  const firstWeekday = (new Date(date.getFullYear(), date.getMonth(), 1).getDay() + 6) % 7
  const cols = 7
  const rowCount = Math.ceil((firstWeekday + daysInMonth) / cols)
  const cellW = width / cols
  const cellH = height / rowCount
  const fontSize = Math.max(8, Math.min(cellW * 0.42, cellH * 0.52))

  for (let d = 1; d <= daysInMonth; d++) {
    const idx = firstWeekday + d - 1
    const cx = x + (idx % cols) * cellW + cellW / 2
    const cy = top + Math.floor(idx / cols) * cellH + cellH / 2

    if (d === date.getDate()) {
      const r = Math.min(cellW, cellH) * 0.32
      ctx.setFillColor(color)
      ctx.fillEllipse(RECT(cx - r, cy - r, r * 2, r * 2))
      drawText(ctx, String(d), RECT(cx - cellW / 2, cy - fontSize * 0.72, cellW, fontSize * 1.6), Font.semiboldSystemFont(SIZE(fontSize)), new Color("#101010"), "center")
    } else {
      const font = d < date.getDate() ? Font.regularSystemFont(SIZE(fontSize)) : Font.lightSystemFont(SIZE(fontSize))
      drawText(ctx, String(d), RECT(cx - cellW / 2, cy - fontSize * 0.72, cellW, fontSize * 1.6), font, new Color(d < date.getDate() ? C.past : C.future), "center")
    }
  }
}

// 周：单行点阵，当前那一格放大并用主色
function drawDotStrip(ctx, x, top, width, height, total, current, color) {
  const stepX = width / total
  const radius = Math.max(2.2, Math.min(stepX * 0.3, height * 0.36))
  const cy = top + height / 2

  for (let i = 0; i < total; i++) {
    const cx = x + stepX * (i + 0.5)
    const r = i === current ? radius * 1.25 : radius
    ctx.setFillColor(i === current ? color : i < current ? new Color(C.label) : new Color(C.track))
    ctx.fillEllipse(RECT(cx - r, cy - r, r * 2, r * 2))
  }
}

/* ------------------------------------------------------------ 工具 */

function drawGradient(ctx, width, height, from, to) {
  const a = hexToRgb(from)
  const b = hexToRgb(to)
  const step = 4

  for (let y = 0; y < height; y += step) {
    const t = y / height
    const hex = rgbToHex(
      a.r + (b.r - a.r) * t,
      a.g + (b.g - a.g) * t,
      a.b + (b.b - a.b) * t
    )
    ctx.setFillColor(new Color(hex))
    ctx.fillRect(new Rect(0, y, width, step))
  }
}

function rgbToHex(r, g, b) {
  const to = (v) => {
    const clamped = Math.max(0, Math.min(255, Math.round(v)))
    return clamped.toString(16).padStart(2, "0")
  }
  return "#" + to(r) + to(g) + to(b)
}

function hexToRgb(hex) {
  const value = hex.replace("#", "")
  return {
    r: parseInt(value.slice(0, 2), 16),
    g: parseInt(value.slice(2, 4), 16),
    b: parseInt(value.slice(4, 6), 16)
  }
}

function drawText(ctx, text, rect, font, color, align) {
  ctx.setFont(font)
  ctx.setTextColor(color)
  if (align === "right") ctx.setTextAlignedRight()
  else if (align === "center") ctx.setTextAlignedCenter()
  else ctx.setTextAlignedLeft()
  ctx.drawTextInRect(String(text), rect)
}

function timeStats(target) {
  const dayFraction = (target.getHours() * 60 + target.getMinutes()) / 1440
  const weekday = target.getDay() === 0 ? 7 : target.getDay()
  const weekFraction = (weekday - 1 + dayFraction) / 7

  const daysInMonth = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate()
  const monthFraction = (target.getDate() - 1 + dayFraction) / daysInMonth

  const yearStart = new Date(target.getFullYear(), 0, 1)
  const nextYearStart = new Date(target.getFullYear() + 1, 0, 1)
  const daysInYear = Math.round((nextYearStart - yearStart) / 86400000)
  const dayOfYear = Math.floor((target - yearStart) / 86400000) + 1
  const yearFraction = (dayOfYear - 1 + dayFraction) / daysInYear

  return {
    day: dayFraction,
    week: weekFraction,
    month: monthFraction,
    year: yearFraction,
    weekday,
    daysInMonth,
    daysInYear,
    dayOfYear
  }
}
