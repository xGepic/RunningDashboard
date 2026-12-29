// Running Dashboard website: what the page shows at each point of the scroll. The 3D scene (scene.js) asks `frame` for it once per frame.
import { RUN, WEEK, YEAR, BEST, TOTALS } from './data.js';
import { VIEWS, columns, anchor, drawFlat, clock, km } from './chart.js';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const html = document.documentElement;
const clamp = v => Math.min(1, Math.max(0, v));
const sstep = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const TITLE = { de: 'Running Dashboard: meine Läufe von Strava, Woche für Woche', en: 'Running Dashboard: my runs from Strava, week by week' };
const isDe = () => html.lang === 'de';
const phone = matchMedia('(max-width: 760px)');
export const type = () => phone.matches ? 21 : 13;   // the size of the charts' labels: a phone shows a chart at half the width

// What the scroll makes of the story. `p` runs from 0 to 1 through the pinned scene: each chart stands, then gathers into
// one column (`fold`) of the next chart, whose other columns then rise (`grow`).
const AT = [.08, .3, .54, .78];
const FOLD = [[.24, .3], [.48, .54], [.72, .78]], GROW = [[0, 0], [.3, .4], [.54, .68], [.78, .9]];
export function scenes(p) {
  const at = AT.filter(v => p >= v).length, i = Math.max(0, at - 1);
  const span = ([a, b]) => b > a ? clamp((p - a) / (b - a)) : 1;
  const grow = span(GROW[i]);
  return {
    view: VIEWS[i], i, step: at - 1, tilt: 1 - sstep(.02, .1, p),
    grow, fold: i < 3 ? span(FOLD[i]) : 0,
    rows: Math.floor((i ? grow : clamp((p - .1) / .12)) * 4 + 1e-9)   // the numbers beside the chart come in one by one
  };
}
const STILL = { i: 0, grow: 1, fold: 0, rows: 4 };   // without the 3D scene each chart stands finished

/** The columns of the current chart as the state `s` has them. */
export const colsOf = s => columns(s.view, { grow: s.grow, fold: s.fold, lead: s.i > 0, into: s.i < 3 ? anchor(VIEWS[s.i + 1]) : undefined }, isDe());

const pin = $('[data-pin]'), stage = $('.stage'), fileLine = $('[data-file]'), steps = $('[data-steps]'), views = $$('[data-view]');
let keys = {}, sp;
const once = (key, value, fn) => { if (keys[key] !== value) { keys[key] = value; fn(); } };   // touches the page only when something changed
const whole = v => Math.round(v).toLocaleString(isDe() ? 'de-AT' : 'en-US');

// One view's numbers, set from a state.
function show(view, s) {
  $$('[data-row]', view).forEach((el, i) => el.classList.toggle('in', i < s.rows));
  const e = sstep(0, 1, s.grow), name = view.dataset.view;
  if (name === 'year') {
    $('[data-km]', view).textContent = whole(YEAR.distance / 1000 * e);
    $('[data-pct]', view).textContent = Math.round(YEAR.distance / YEAR.goal * 100 * e);
    $('[data-goal]', view).style.setProperty('--w', Math.min(100, YEAR.distance / YEAR.goal * 100 * e) + '%');
    view.classList.toggle('met', YEAR.distance * e >= YEAR.goal);
  }
  if (name === 'best') $('[data-better]', view).textContent = columns('best', { grow: s.grow, lead: true }).filter(c => !c.hot && c.label >= 1).length;
}

// How far the story is scrolled through: the stage stays put while the scene passes behind it.
function progress() {
  const r = pin.getBoundingClientRect(), s = stage.getBoundingClientRect();
  return clamp((s.top - r.top) / (r.height - s.height || 1));
}

// The line under the picture: where the story is, in the page's language.
function line(s) {
  const de = isDe();
  if (s.step < 0) return de ? `Ein Lauf von ${TOTALS.runs}` : `One run of ${TOTALS.runs}`;
  if (s.view === 'run') return `<b>Evening Run</b> · ${km(RUN.distance, de, 2)} km · ${clock(RUN.movingTime)}`;
  if (s.view === 'week') return `${de ? 'Trainingswoche 9.–15. November' : 'Training Week 9–15 November'} · <b>${km(YEAR.weeks[YEAR.at], de)} km</b>`;
  if (s.view === 'year') return `2026 · <b>${whole(YEAR.distance / 1000 * sstep(0, 1, s.grow))} km</b> ${de ? 'von' : 'of'} ${whole(YEAR.goal / 1000)} km`;
  return `5K · <b>${clock(BEST.steps.at(-1)[1])}</b> · ${de ? '20 Sekunden schneller als im September' : '20 seconds faster than in September'}`;
}

// One frame: reads the scroll and updates the current view's numbers.
export function frame(dt) {
  const p = progress();
  sp = sp === undefined ? p : sp + (p - sp) * (1 - Math.exp(-dt * 10));   // a wheel's steps become a glide
  const s = scenes(sp);
  once('ui', [s.view, s.step, s.rows, Math.round(s.grow * 200)].join(), () => {
    for (const el of views) el.classList.toggle('on', el.dataset.view === s.view);
    $$('li', steps).forEach((li, i) => li.classList.toggle('on', i === s.step));
    show($(`[data-view="${s.view}"]`), s);
  });
  once('file', line(s), () => fileLine.innerHTML = keys.file);
  return s;
}

// The flat pictures: every chart finished. Without the 3D scene they are what the visitor sees.
function paint() {
  for (const c of $$('canvas[data-flat]')) { const k = c.width / 620, v = c.dataset.flat; drawFlat(c.getContext('2d'), k, v === 'end' ? 'best' : v, isDe(), type()); }
  if (!html.classList.contains('gl')) for (const el of views) show(el, STILL);
}
phone.addEventListener('change', paint);

function setLang(l) {
  html.lang = l;
  try { localStorage.lang = l; } catch { /* private mode: the choice lasts for this visit */ }
  for (const b of $$('.lang button')) b.setAttribute('aria-pressed', b.dataset.lang === l);
  document.title = TITLE[l];
  // each view is a picture of the app; with the 3D scene only the current one is there to be read out
  const names = { run: ['der Lauf', 'the Run'], week: ['die Trainingswoche', 'the Training Week'], year: ['das Jahr', 'the year'], best: ['die Bestzeit über 5 km', 'the best time over 5 km'] };
  for (const el of views) { el.setAttribute('role', 'img'); el.setAttribute('aria-label', `Running Dashboard: ${names[el.dataset.view][l === 'de' ? 0 : 1]}`); }
  keys = {};
  if (ready) paint();
}
let ready = false;
addEventListener('click', e => { const b = e.target.closest('[data-lang]'); if (b) setLang(b.dataset.lang); });
setLang(isDe() ? 'de' : 'en');

// Self-check of the story's stations and of the numbers that have to agree, local only.
if (location.hostname === 'localhost') {
  const sum = a => a.reduce((x, y) => x + y, 0), week = anchor('week');
  console.assert(Math.abs(sum(WEEK.days) - YEAR.weeks[YEAR.at]) < 1 && Math.abs(WEEK.days[4] - RUN.distance) < 1, 'the Run is the week\'s Friday, and the week is the year\'s column');
  console.assert(BEST.steps.at(-1)[1] === 1492 && BEST.steps.at(-1)[0] === RUN.start.slice(0, 7), 'the last best time is this Run\'s');
  console.assert(scenes(0).view === 'run' && scenes(0).tilt === 1 && scenes(.2).rows === 3, 'the story starts with the Run and its numbers');
  console.assert(scenes(.3).view === 'week' && scenes(.3).grow === 0 && scenes(.299).fold > .98, 'the Run has gathered when the week starts');
  console.assert(columns('run', { fold: 1, into: week }).every(c => Math.abs(c.x - week.x) + Math.abs(c.w - week.w) + Math.abs(c.h - week.h) < 1e-6), 'the gathered Run is the week\'s Friday column');
  console.assert(scenes(1).view === 'best' && scenes(1).grow === 1 && scenes(1).rows === 4, 'the story ends with the finished best times');
}

const gl = html.classList.contains('gl');
if (gl) frame(0);
// The charts' labels need the page's fonts.
Promise.all(['500 13px "Geist Mono"', '600 13px "Geist Mono"'].map(f => document.fonts.load(f).catch(() => {}))).then(() => {
  ready = true; paint();
  // The 3D scene, where boot.js has chosen it; otherwise each step stands above its picture.
  if (!gl) return;
  import('./scene.js').then(m => { m.start({ canvas: $('#gl'), frame, colsOf, type }); requestAnimationFrame(() => html.classList.add('lit')); })   // "lit": the 3D columns are drawn and take over from the flat ones
    .catch(err => { html.classList.replace('gl', 'still'); paint(); console.warn('3D is off, the still pictures stay:', err); });   // rare: the layout changes once
});
