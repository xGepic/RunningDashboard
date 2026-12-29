// Running Dashboard website: the four column charts of the story, as plain numbers and as flat drawings.
// The 3D scene (scene.js) stands the same columns on a floor. All lengths are chart units: the chart is CW x CH of them.
import { RUN, WEEK, YEAR, BEST } from './data.js';

export const CW = 620, CH = 440, BASE = 46, TOP = 40, PADX = 14;   // BASE: the room under the baseline for the axis labels
export const VIEWS = ['run', 'week', 'year', 'best'];
export const COLORS = { hot: ['#4a9eff', '#8cc4ff', '#2f6fc4'], dim: ['#34496b', '#4a6592', '#243450'], floor: ['#1a2434', '#243146', '#121a26'] };   // front, top, side
const PLOT = CH - BASE - TOP, FONT = '"Geist Mono", ui-monospace, Consolas, monospace';
const clamp = v => Math.min(1, Math.max(0, v)), ease = t => t * t * (3 - 2 * t), lerp = (a, b, t) => a + (b - a) * t;
export const clock = s => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
export const km = (m, de, digits = 1) => (m / 1000).toFixed(digits).replace('.', de ? ',' : '.');

// Columns side by side over the chart's width: `weights` are their widths, `gap` the room between two of them.
function row(weights, gap) {
  const sum = weights.reduce((a, b) => a + b, 0), unit = (CW - 2 * PADX - gap * (weights.length - 1)) / sum;
  let x = PADX;
  return weights.map(w => { const r = { x, w: w * unit }; x += r.w + gap; return r; });
}

// Each chart: its columns ({x, w, h, hot, top: the label above, foot: the label below}); `hot` is the one Run the story follows.
const DAYS = { de: ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'], en: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] };
const MONTHS = 'JFMAMJJASOND';   // the months' first letters are the same in both languages
export function chart(view, de = true) {
  if (view === 'run') {
    // a kilometre's column is as wide as the kilometre was long; a faster one is taller (the axis starts at 5:20 /km)
    const at = row(RUN.splits.map(s => s[0]), 8);
    return RUN.splits.map(([m, pace], i) => ({ ...at[i], h: PLOT * (320 - pace) / 32, hot: true, top: m > 500 ? clock(pace) : '', foot: m > 500 ? String(i + 1) : '' }));
  }
  if (view === 'week') {
    const at = row(WEEK.days.map(() => 1), 14);
    return WEEK.days.map((m, i) => ({ ...at[i], h: PLOT * m / 11000, hot: i === 4, top: m ? km(m, de) : '', foot: DAYS[de ? 'de' : 'en'][i] }));
  }
  if (view === 'year') {
    const at = row(YEAR.weeks.map(() => 1), 3);
    return YEAR.weeks.map((m, i) => ({ ...at[i], h: PLOT * m / 60000, hot: i === YEAR.at, top: i === YEAR.at ? km(m, de) : '', foot: i && YEAR.starts[i] !== YEAR.starts[i - 1] ? MONTHS[YEAR.starts[i] - 1] : '' }));
  }
  // the best time over 5 km each time it fell: a shorter column is a faster time (the axis starts at 20:00)
  const at = row(BEST.steps.map(() => 1), 16);
  return BEST.steps.map(([month, s], i) => ({ ...at[i], h: PLOT * (s - 1200) / 760, hot: i === BEST.steps.length - 1, top: clock(s), foot: `${month.slice(5)}/${month.slice(2, 4)}` }));
}

/** Where the chart before `view` gathers: the one column of `view` that stands for it. */
export const anchor = view => chart(view).find(c => c.hot);

/**
 * The columns of `view` as they stand right now. `grow` (0..1) raises them one after the other; `fold` (0..1) gathers them
 * into `into`, the column that stands for this whole chart in the next one. `lead`: the hot column is already there.
 */
export function columns(view, { grow = 1, fold = 0, lead = false, into } = {}, de = true) {
  const cols = chart(view, de), n = cols.length, f = ease(clamp(fold));
  return cols.map((c, i) => {
    const g = lead && c.hot ? 1 : ease(clamp((grow - i / n * .6) / .4));
    const now = { ...c, h: c.h * g, a: 1, label: g };
    if (!into || !f) return now;
    return { ...now, x: lerp(c.x, into.x, f), w: lerp(c.w, into.w, f), h: lerp(now.h, into.h, f), a: c.hot ? 1 : 1 - f, label: 1 - clamp(fold * 3) };
  });
}

/** The wall behind the columns: three faint lines and the baseline. */
export function drawBack(ctx, k) {
  ctx.clearRect(0, 0, CW * k, CH * k);
  ctx.fillStyle = '#1c2431';
  for (let i = 1; i <= 3; i++) ctx.fillRect(PADX * k, Math.round((CH - BASE - PLOT * i / 3) * k), (CW - 2 * PADX) * k, Math.max(1, k));
}

/** The labels of the columns in `cols`: what stands above each and below it, `size` chart units tall. */
export function drawLabels(ctx, k, cols, size = 13) {
  ctx.clearRect(0, 0, CW * k, CH * k);
  ctx.textAlign = 'center';
  for (const c of cols) {
    if (c.label <= 0) continue;
    const x = (c.x + c.w / 2) * k;
    ctx.globalAlpha = c.label;
    ctx.font = `500 ${size * k}px ${FONT}`; ctx.fillStyle = '#7c889b'; ctx.textBaseline = 'top';
    if (c.foot) ctx.fillText(c.foot, x, (CH - BASE + 15) * k);
    ctx.font = `600 ${size * k}px ${FONT}`; ctx.fillStyle = c.hot ? '#e8edf4' : '#a3aebe'; ctx.textBaseline = 'alphabetic';
    if (c.top) ctx.fillText(c.top, x, (CH - BASE - c.h - 12) * k);
  }
  ctx.globalAlpha = 1;
}

/** One chart as a flat picture: the wall, the floor's edge, the columns and their labels. */
export function drawFlat(ctx, k, view, de, size) {
  const cols = columns(view, {}, de);
  drawBack(ctx, k);
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  for (const c of cols) {
    if (c.h < .5) continue;
    const [front, top] = COLORS[c.hot ? 'hot' : 'dim'], x = c.x * k, y = (CH - BASE - c.h) * k;
    ctx.fillStyle = front; ctx.fillRect(x, y, c.w * k, c.h * k);
    ctx.fillStyle = top; ctx.fillRect(x, y, c.w * k, Math.min(3, c.h) * k);
  }
  ctx.fillStyle = COLORS.floor[1]; ctx.fillRect(0, (CH - BASE) * k, CW * k, 3 * k);
  ctx.fillStyle = COLORS.floor[0]; ctx.fillRect(0, (CH - BASE + 3) * k, CW * k, 5 * k);
  ctx.restore();
  // the labels go on top without wiping what is drawn
  const [lc, lx] = canvas(CW * k, CH * k); drawLabels(lx, k, cols, size); ctx.drawImage(lc, 0, 0);
}

export function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
