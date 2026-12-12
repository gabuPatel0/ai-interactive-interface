// Glass look, DOM part: panes, waiting ghosts, the opening frame, the title, the
// screen-share frame and the pinch cursors. They are elements because the frosted
// blur of the camera picture (backdrop-filter) only exists for elements.
// The render loop still drives everything: beginGlass, then the look.js calls made
// by levels.js, then endGlass, which hides whatever was not asked for this frame.
// JS writes positions and a few numbers as CSS variables; glass.css owns the look.

import { TUNE } from './glass-tune.js';
import { slotPositions, FONT } from './diagram.js';
import { drawGlassLinks } from './glasslinks.js';
import { makeIconSvg } from './icons.js';

const FS_RATIO = 0.04 / 0.026;   // Glass labels are 4 percent of frame height, the product's base size 2.6
const MAX_W = 0.27;              // widest pane, in frame widths, so a column never reaches the presenter
const APPEAR_MS = 560, LABEL_MS = 260, FADE_OUT_MS = 320;
const LAYERS = '<div class="shadow"></div><div class="mat"><div class="sheen"></div></div><div class="rim"></div>'
  + '<div class="inside"><i></i><i></i><i></i><i></i></div><div class="label"><span class="pane-icon"></span><span class="label-main"></span><span class="label-role"></span></div>';

const clamp01 = (t) => (t < 0 ? 0 : t > 1 ? 1 : t);
const easeOut = (t) => 1 - Math.pow(1 - clamp01(t), 4);
// Writes are skipped when the value has not changed, so a resting diagram costs no style work.
const css = (el, prop, v) => { if (el._c[prop] !== v) { el._c[prop] = v; el.style[prop] = v; } };
const put = (el, name, v) => { if (el._c[name] !== v) { el._c[name] = v; el.style.setProperty(name, v); } };

const root = document.getElementById('glass');
const under = document.getElementById('glassUnder');
function make(cls, parent, html = LAYERS) {
  const el = document.createElement('div');
  el.className = cls;
  el.innerHTML = html;
  el._c = {};
  parent.append(el);
  return el;
}
make('dim', under, '');
const frameEl = make('pane frame', under);
const portalEl = make('pane portal', root);
const crumbEl = make('crumb', root, '');
const ghosts = Array.from({ length: 6 }, () => { const g = make('pane ghost', root); g.sheen = g.querySelector('.sheen'); g.sheen._c = {}; return g; });
// The cursors live in their own layer above the music canvas, so music mode keeps them.
const cursors = Array.from({ length: 3 }, () => make('cursor', document.getElementById('glassCursors'), ''));
const panes = new Map();   // box -> element
const archGroups = new Map();   // group -> element
// The tunable light levels, handed to the stylesheet once.
for (const [name, v] of [['--arrive-lift', TUNE.ARRIVE_LIFT], ['--hover-light', TUNE.HOVER_LIGHT], ['--wait-light', TUNE.WAIT_LIGHT]]) document.documentElement.style.setProperty(name, v);

let W = 1, H = 1, fs = 0, stamp = 0, pointers = [], mouse = null;
let crumbPick = null, crumbKey = '', used = { ghosts: false, portal: false, frame: false, any: false, arch: false, solid: false } ;

export const glassFs = (baseFs) => Math.round(baseFs * FS_RATIO);
/** Side columns turn a few degrees toward the middle, each pane about its own centre. */
const lean = (xFrac) => `perspective(${fs * 30}px) rotateY(${((0.5 - xFrac) / 0.335 * TUNE.LEAN_DEG).toFixed(2)}deg)`;

/** Pane sizes from the labels. A label too wide for its column breaks into two balanced lines. */
export function measureGlass(d, ctx, baseFs) {
  const g = glassFs(baseFs);
  const Wpx = ctx.canvas.clientWidth || 1280;
  const Hpx = ctx.canvas.clientHeight || 720;
  const colPx = d.pattern === 'architecture' && d.groups && d.groups.length
    ? d.groups[0].w * Wpx
    : Wpx * MAX_W;
  const defaultMaxPaneW = d.pattern === 'architecture' ? colPx - g * 0.9 : Wpx * MAX_W;
  for (const b of d.boxes) {
    if (b.shape === 'circle') {
      const cap = b.maxR ? b.maxR * Hpx * (b.size ? Math.max(0.55, b.size * 0.9) : 0.84) : g * 5.2;
      ctx.font = `590 ${g}px ${FONT}`;
      const need = ctx.measureText(b.label).width + g * 1.8;
      const dia = Math.max(g * 3.4, Math.min(cap, Math.max(need, b.size ? cap : g * 4.0)));
      b.lines = b.label;
      b.w = dia;
      b.h = dia;
      continue;
    }
    const slotPaneW = b.slotW ? b.slotW * Wpx - g * 0.7 : defaultMaxPaneW;
    const maxText = Math.max(g * 3, slotPaneW - g * 2.1);
    ctx.font = `590 ${g}px ${FONT}`;
    let textW = ctx.measureText(b.label).width;
    b.lines = b.label;
    const words = b.label.split(' ');
    if (textW > maxText && words.length > 1) {
      for (let i = 1; i < words.length; i++) {
        const top = words.slice(0, i).join(' '), bottom = words.slice(i).join(' ');
        const wide = Math.max(ctx.measureText(top).width, ctx.measureText(bottom).width);
        if (wide < textW) { textW = wide; b.lines = `${top}\n${bottom}`; }
      }
    }
    if (b.role) {
      ctx.font = `400 ${Math.round(g * 0.62)}px ${FONT}`;
      textW = Math.max(textW, Math.min(maxText, ctx.measureText(b.role).width));
      ctx.font = `590 ${g}px ${FONT}`;
    }
    b.w = Math.min(slotPaneW, Math.max(textW + g * 2.1, g * (d.pattern === 'stack' ? 3.8 : 5)));
    const hasTwo = b.lines.includes('\n');
    b.h = g * (hasTwo && b.role ? 3.55 : (hasTwo || b.role ? 3.05 : 2.35)) + (b.icon ? g * 1.35 : 0);
  }
}

/** Start of a drawn frame. baseFs is the product's font size; pointers are the hands and the mouse. */
export function beginGlass(w, h, baseFs, ptrs, mouseRef) {
  W = w; H = h; pointers = ptrs; mouse = mouseRef;
  const g = glassFs(baseFs);
  if (g !== fs) { fs = g; document.documentElement.style.setProperty('--fs', `${g}px`); }
  stamp++;
  crumbPick = null;
  used = { ghosts: false, portal: false, frame: false, any: false, arch: false, solid: false };
}

function syncPane(b, now, s, tx, ty, alpha) {
  let el = panes.get(b);
  if (!el) {
    el = make('pane', root);
    el.label = el.lastChild;
    el.labelIcon = el.label.children[0];
    el.labelMain = el.label.children[1];
    el.labelRole = el.label.children[2];
    el.label._c = {};
    panes.set(b, el);
  }
  el._stamp = stamp;
  const tone = b.tone || '';
  if (el._c.tone !== tone) {
    el._c.tone = tone;
    if (tone) el.setAttribute('data-tone', tone); else el.removeAttribute('data-tone');
  }
  const isCircle = b.shape === 'circle';
  if (el._c.circle !== isCircle) { el._c.circle = isCircle; el.classList.toggle('shape-circle', isCircle); }
  const icon = b.icon || '';
  if (el._c.icon !== icon) {
    el._c.icon = icon;
    el.labelIcon.textContent = '';
    if (icon) {
      const svg = makeIconSvg(icon);
      if (svg) el.labelIcon.append(svg);
    }
  }
  const text = b.lines || b.label;   // lines is unset on a diagram measured by the other look
  if (el._c.text !== text) { el._c.text = text; el.labelMain.textContent = text; }   // text, never HTML
  const role = b.role || '';
  if (el._c.role !== role) { el._c.role = role; el.labelRole.textContent = role; }
  const t = (now - b.born) / APPEAR_MS;
  if (t <= 0) return css(el, 'opacity', '0');
  const e = easeOut(t), w = b.w + b.sw, h = b.h + b.sh;
  css(el, 'width', `${w.toFixed(1)}px`);
  css(el, 'height', `${h.toFixed(1)}px`);
  // s, tx, ty: the level's zoom during open, back and forward, read from the canvas transform.
  const cx = tx + s * b.x * W, cy = ty + s * b.y * H + (1 - e) * fs * 0.4;
  const scale = s * (0.93 + 0.07 * e) * (1 + 0.04 * b.lift + 0.012 * b.hover);
  css(el, 'transform', `translate3d(${(cx - w / 2).toFixed(1)}px,${(cy - h / 2).toFixed(1)}px,0) ${lean(cx / W)} scale(${scale.toFixed(4)})`);
  // A thrown pane dissolves over the last stretch before the frame edge instead of being cut by it.
  const edge = clamp01((Math.min(b.x, 1 - b.x, b.y, 1 - b.y) + 0.05) / 0.09);
  css(el, 'opacity', (clamp01(t * 2.4) * edge * alpha).toFixed(3));
  put(el, '--lab', easeOut((now - b.born - APPEAR_MS * 0.35) / LABEL_MS).toFixed(3));
  put(el, '--lift', b.lift.toFixed(3));
  put(el, '--hover', b.hover.toFixed(3));
  put(el, '--open', b.openP.toFixed(3));
  put(el, '--arrive', b.flash.toFixed(3));
  if (b.hover > 0.01) {
    // The highlight sits under the nearest hand.
    let best = null, bestD = Infinity;
    for (const p of pointers) {
      if (!p.visible) continue;
      const dist = Math.hypot(p.x - cx, p.y - cy);
      if (dist < bestD) { bestD = dist; best = p; }
    }
    if (best) {
      put(el, '--hx', `${(50 + clamp01(0.5 + (best.x - cx) / w) * 100 * TUNE.HOVER_FOLLOW - 50 * TUNE.HOVER_FOLLOW).toFixed(1)}%`);
      put(el, '--hy', `${(50 + clamp01(0.5 + (best.y - cy) / h) * 100 * TUNE.HOVER_FOLLOW - 50 * TUNE.HOVER_FOLLOW).toFixed(1)}%`);
    }
  }
  // While pulled open, the label slides up to become the title of the frame.
  if (b.openP > 0.004) {
    const k = b.openP, dx = -(w / 2 - fs * 0.85 - (b.w - fs * 2.1) * 0.36) * k, dy = -(h / 2 - fs * 0.95) * k;
    css(el.label, 'transform', `translate(${dx.toFixed(1)}px,${dy.toFixed(1)}px) scale(${(1 - 0.28 * k).toFixed(3)})`);
  } else css(el.label, 'transform', 'none');
}

function syncGroup(g, born, now, s, tx, ty, alpha) {
  let el = archGroups.get(g);
  if (!el) {
    el = make('arch-group', under, '<div class="arch-group-title"></div>');
    el.titleEl = el.firstChild;
    archGroups.set(g, el);
  }
  el._stamp = stamp;
  if (el._c.label !== g.label) { el._c.label = g.label; el.titleEl.textContent = g.label; }
  const tone = g.tone || '';
  if (el._c.tone !== tone) {
    el._c.tone = tone;
    if (tone) el.setAttribute('data-tone', tone); else el.removeAttribute('data-tone');
  }
  const isCircle = g.shape === 'circle';
  if (el._c.circle !== isCircle) { el._c.circle = isCircle; el.classList.toggle('group-circle', isCircle); }
  const isStack = g.kind === 'stack-row';
  if (el._c.stack !== isStack) { el._c.stack = isStack; el.classList.toggle('stack-row', isStack); }
  const a = easeOut((now - born) / 420) * alpha;
  const gw = isCircle && g.rFrac ? g.rFrac * H * 2 : g.w * W;
  const gh = isCircle && g.rFrac ? g.rFrac * H * 2 : g.h * H;
  css(el, 'width', `${gw.toFixed(1)}px`);
  css(el, 'height', `${gh.toFixed(1)}px`);
  const cx = tx + s * g.cx * W, cy = ty + s * g.cy * H;
  css(el, 'transform', `translate3d(${(cx - gw / 2).toFixed(1)}px,${(cy - gh / 2).toFixed(1)}px,0) scale(${s.toFixed(4)})`);
  css(el, 'opacity', a.toFixed(3));
}

/** One diagram: arrows on the canvas, panes as elements, both under the canvas's current zoom. */
export function glassDiagram(ctx, d, now, w, h, opacity) {
  const alpha = opacity * (d.fadeOutAt ? 1 - clamp01((now - d.fadeOutAt) / FADE_OUT_MS) : 1);
  const m = ctx.getTransform(), dpr = window.devicePixelRatio || 1;
  const s = m.a / dpr, tx = m.e / dpr, ty = m.f / dpr;
  if (d.kind === 'architecture') used.arch = true;
  if (d.pattern === 'stack' || d.pattern === 'anatomy' || d.pattern === 'ratio') used.solid = true;
  if (d.groups && d.groups.length) {
    for (const g of d.groups) syncGroup(g, d.born, now, s, tx, ty, alpha);
  }
  drawGlassLinks(ctx, d, now, w, h, fs, alpha);
  for (const b of d.boxes) if (b.shown && !b.gone) syncPane(b, now, s, tx, ty, alpha);
  offerTitle(d.title, alpha * easeOut((now - d.born) / 500), false, now);
  used.any = true;
}

/** Several levels can be on screen during a transition; the most visible one names the title. */
function offerTitle(text, alpha, waiting, now) {
  if (text && (!crumbPick || alpha > crumbPick.alpha)) crumbPick = { text, alpha, waiting, now };
}
export function glassTitle(text, t, alpha) { offerTitle(text, easeOut(t) * alpha, true, performance.now()); }
export function glassCrumb(text) { used.any = true; offerTitle(text, 1, false, performance.now()); }

/** The wait: ghost panes where the diagram will land, a wave of light crossing them in order. */
export function glassThinking(startedAt, endedAt, now) {
  const out = endedAt ? 1 - clamp01((now - endedAt) / 400) : 1;
  if (out <= 0) return;
  used.ghosts = used.any = true;
  const pos = slotPositions(6), w = fs * 6.2, h = fs * 2.35, age = now - startedAt;
  ghosts.forEach((g, i) => {
    const a = easeOut((age - i * 90) / 500);
    css(g, 'width', `${w.toFixed(1)}px`);
    css(g, 'height', `${h.toFixed(1)}px`);
    css(g, 'transform', `translate3d(${(pos[i].x * W - w / 2).toFixed(1)}px,${(pos[i].y * H - h / 2).toFixed(1)}px,0) ${lean(pos[i].x)} scale(${(0.94 + 0.06 * a - 0.03 * (1 - out)).toFixed(4)})`);
    css(g, 'opacity', (a * out).toFixed(3));
    const ph = ((age / TUNE.WAIT_SWEEP_MS - i * 0.11) % 1 + 1) % 1;
    css(g.sheen, 'transform', `translateX(${(-130 + 520 * ph).toFixed(1)}%) skewX(-20deg)`);
    put(g, '--arrive', (0.35 + 0.65 * Math.pow(Math.sin(Math.PI * ph), 2)).toFixed(3));
  });
}

/** The opened pane's frame growing out to the picture's edges (t 0..1) and fading. */
export function glassPortal(p, t) {
  used.portal = true;
  const m = 0.03;
  css(portalEl, 'width', `${(p.w + ((1 - 2 * m) * W - p.w) * t).toFixed(1)}px`);
  css(portalEl, 'height', `${(p.h + ((1 - 2 * m) * H - p.h) * t).toFixed(1)}px`);
  css(portalEl, 'transform', `translate3d(${(p.x + (m * W - p.x) * t).toFixed(1)}px,${(p.y + (m * H - p.y) * t).toFixed(1)}px,0)`);
  css(portalEl, 'opacity', (1 - t).toFixed(3));
}

/** A glass frame behind the screen-share video, a little larger than it on every side. */
export function glassFrame(panel, grow = 1) {
  if (!panel.active) return;
  used.frame = true;
  // grow: the panel's frame gesture grow in (0 to 1), the frame scales and fades with the video.
  const g = 0.8 + 0.2 * grow;
  const pad = fs * 0.3 * g, pw = panel.w * W * g, ph = pw / panel.aspect;
  css(frameEl, 'width', `${(pw + pad * 2).toFixed(1)}px`);
  css(frameEl, 'height', `${(ph + pad * 2).toFixed(1)}px`);
  css(frameEl, 'transform', `translate3d(${(panel.x * W - pw / 2 - pad).toFixed(1)}px,${(panel.y * H - ph / 2 - pad).toFixed(1)}px,0)`);
  css(frameEl, 'opacity', grow < 1 ? grow.toFixed(3) : '1');
  put(frameEl, '--lift', panel.held ? '1' : '0');
}

function syncCrumb() {
  const c = crumbPick;
  if (!c) return css(crumbEl, 'opacity', '0');
  const key = `${c.text}\n${c.waiting}`;
  if (key !== crumbKey) {
    crumbKey = key;
    crumbEl.textContent = '';
    // levels.js joins the path with " / "; parents are dimmed, the current level is white.
    const parts = c.text.split(' / ');
    parts.forEach((part, i) => {
      if (i) crumbEl.append(Object.assign(document.createElement('i'), { textContent: '/' }));
      crumbEl.append(Object.assign(document.createElement('span'), { textContent: part, className: i === parts.length - 1 ? 'here' : '' }));
    });
    if (c.waiting) crumbEl.append(Object.assign(document.createElement('b'), { className: 'spin' }));
  }
  css(crumbEl, 'opacity', c.alpha.toFixed(3));
  if (c.waiting) put(crumbEl, '--spin', `${((c.now / TUNE.SPINNER_TURN_MS * 360) % 360).toFixed(0)}deg`);
}

/** End of a drawn frame: anything not asked for since beginGlass leaves the screen. */
export function endGlass() {
  for (const [b, el] of panes) if (el._stamp !== stamp) { el.remove(); panes.delete(b); }
  for (const [g, el] of archGroups) if (el._stamp !== stamp) { el.remove(); archGroups.delete(g); }
  if (!used.ghosts) for (const g of ghosts) css(g, 'opacity', '0');
  if (!used.portal) css(portalEl, 'opacity', '0');
  if (!used.frame) css(frameEl, 'opacity', '0');
  syncCrumb();
  // The room dims a little under the side columns (or full stage in architecture mode) while anything is up.
  under.classList.toggle('on', used.any);
  under.classList.toggle('arch', used.arch);
  under.classList.toggle('solid', used.solid);
  root.classList.toggle('solid', used.solid);
  syncCursors(pointers, mouse);
}

/** Places the pinch cursors; diagram mode calls it through endGlass, music mode directly. */
export function syncCursors(ptrs, mouseRef) {
  cursors.forEach((c, i) => {
    const p = ptrs[i], show = !!p && p.visible && !(p === mouseRef && !p.pinching);
    css(c, 'opacity', show ? '1' : '0');
    if (!show) return;
    css(c, 'transform', `translate3d(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px,0)`);
    put(c, '--pinch', p.pinching ? '1' : '0');
  });
}

/** Takes every Glass element off the screen, for the switch to the clean look. */
export function clearGlass() {
  stamp++;
  crumbPick = null;
  used = { ghosts: false, portal: false, frame: false, any: false, arch: false, solid: false };
  pointers = pointers.map(() => ({ visible: false }));   // the next beginGlass brings the real ones back
  endGlass();
}

let fadeTimer = 0;
/** Music mode: the panes fade out with the diagram canvas and come back with it. */
export function setGlassHidden(hidden) {
  clearTimeout(fadeTimer);
  for (const layer of [root, under]) { layer.classList.add('xfade'); layer.classList.toggle('faded', hidden); }
  if (!hidden) fadeTimer = setTimeout(() => { root.classList.remove('xfade'); under.classList.remove('xfade'); }, 450);
}
