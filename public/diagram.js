// Diagram model, layout, hit testing, and the clean look's drawing on a 2D canvas.
// Positions are stored normalized to the frame (0..1) so a resize keeps the layout;
// sizes are in CSS pixels and recomputed from the font size by measure().

import { linkPhase } from './flow.js';
import { glow } from './sparks.js';
import { drawIconCanvas } from './icons.js';

export const TONE_RGB = {
  blue: [79, 142, 247],
  green: [74, 210, 130],
  amber: [242, 178, 76],
  coral: [240, 108, 108],
  violet: [164, 128, 245],
};

const STROKE_MS = 650;     // one box outline drawing itself
const BOX_STAGGER = 140;   // delay between boxes starting
const LABEL_MS = 380;
export const LINK_MS = 420;
const LINK_STAGGER = 110;
const FADE_OUT_MS = 320;

// Boxes sit in the left and right thirds; the centre column stays free for the presenter.
const DEFAULT_REGION = { leftX: 0.165, rightX: 0.835, top: 0.25, bottom: 0.85 };
// Architecture diagrams use the full stage so multi-layer systems stay uncrowded,
// leaving top clearance for the crumb and bottom clearance for legend/captions.
const ARCH_REGION = { left: 0.04, right: 0.96, top: 0.175, bottom: 0.81 };

// Reused every frame so drawing allocates nothing.
const DASH = [0, 0];
const NO_DASH = [];

const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const clamp01 = (t) => (t < 0 ? 0 : t > 1 ? 1 : t);

/**
 * Slot centres for n boxes as a U: left column top to bottom, right column
 * bottom to top, so a flow crosses the centre once, low, under the face.
 * The region parameter lets a later sub-diagram lay itself out elsewhere.
 */
export function slotPositions(n, region = DEFAULT_REGION) {
  const left = Math.ceil(n / 2);
  const right = n - left;
  const out = [];
  const span = region.bottom - region.top;
  for (let i = 0; i < left; i++) out.push({ x: region.leftX, y: region.top + span * (i + 0.5) / left });
  for (let i = 0; i < right; i++) out.push({ x: region.rightX, y: region.bottom - span * (i + 0.5) / right });
  return out;
}

/**
 * Full-screen left-to-right layered positions for column architecture diagrams.
 * Returns { positions: Map(box -> {x, y}), groups: [...] } in normalized 0..1 coords.
 */
function architectureLayout(data) {
  const layers = data.layers || [];
  const n = Math.max(layers.length, 1);
  const totalW = ARCH_REGION.right - ARCH_REGION.left;
  const gapX = n > 1 ? 0.018 : 0;
  const colW = (totalW - gapX * (n - 1)) / n;
  const colH = ARCH_REGION.bottom - ARCH_REGION.top;
  const headerPad = 0.065;
  const positions = new Map();
  const groups = layers.map((ly, ci) => {
    const gx = ARCH_REGION.left + ci * (colW + gapX);
    const gy = ARCH_REGION.top;
    const members = data.boxes.filter((b) => b.layer === ly.id);
    const bodyTop = gy + headerPad;
    const bodyH = colH - headerPad - 0.015;
    members.forEach((b, bi) => {
      positions.set(b, {
        x: gx + colW / 2,
        y: bodyTop + bodyH * (bi + 0.5) / Math.max(members.length, 1),
      });
    });
    return { id: ly.id, label: ly.label, tone: ly.tone || '', shape: 'rect', x: gx, y: gy, w: colW, h: colH, cx: gx + colW / 2, cy: gy + colH / 2 };
  });
  return { positions, groups };
}

/**
 * Horizontal stacked layers (Image 4: TCP/IP layers + protocol chips).
 */
function stackLayout(data) {
  const layers = data.layers || [];
  const n = Math.max(layers.length, 1);
  const totalH = ARCH_REGION.bottom - ARCH_REGION.top;
  const gapY = n > 1 ? 0.018 : 0;
  const rowH = (totalH - gapY * (n - 1)) / n;
  const fullW = ARCH_REGION.right - ARCH_REGION.left;
  const positions = new Map();
  const groups = layers.map((ly, ri) => {
    const gx = ARCH_REGION.left;
    const gy = ARCH_REGION.top + ri * (rowH + gapY);
    const members = data.boxes.filter((b) => b.layer === ly.id);
    const headerW = fullW * 0.24;
    const chipStart = gx + headerW + fullW * 0.02;
    const chipSpan = fullW - headerW - fullW * 0.035;
    const cols = members.length > 4 ? Math.ceil(members.length / 2) : Math.max(members.length, 1);
    const rows = members.length > 4 ? 2 : 1;
    members.forEach((b, bi) => {
      const col = bi % cols;
      const row = Math.floor(bi / cols);
      positions.set(b, {
        x: chipStart + chipSpan * (col + 0.5) / cols,
        y: gy + rowH * (row + 0.5) / rows,
        slotW: chipSpan / cols,
      });
    });
    return { id: ly.id, label: ly.label, tone: ly.tone || '', kind: 'stack-row', shape: 'rect', headerW, x: gx, y: gy, w: fullW, h: rowH, cx: gx + fullW / 2, cy: gy + rowH / 2 };
  });
  return { positions, groups };
}

/**
 * Iconic topology layout (Image 3: Client -> Cloud -> Server -> DB).
 * Uses explicit layers if present, else box.tier or topological depth from sources.
 */
function topologyLayout(data) {
  if (Array.isArray(data.layers) && data.layers.length) return architectureLayout(data);
  const boxes = data.boxes;
  const byId = new Map(boxes.map((b) => [b.id, b]));
  const depth = new Map();
  const hasExplicitTiers = boxes.some((b) => Number.isFinite(b.tier));
  if (hasExplicitTiers) {
    for (const b of boxes) depth.set(b, Math.max(0, Math.round(b.tier || 0)));
  } else {
    for (const b of boxes) depth.set(b, 0);
    for (let pass = 0; pass < boxes.length; pass++) {
      for (const l of data.links || []) {
        const a = byId.get(l.from), b = byId.get(l.to);
        if (a && b && depth.get(a) + 1 > depth.get(b) && depth.get(a) < 4) {
          depth.set(b, depth.get(a) + 1);
        }
      }
    }
  }
  const cols = [...new Set(boxes.map((b) => depth.get(b)))].sort((a, b) => a - b);
  const nCols = Math.max(cols.length, 1);
  const totalW = ARCH_REGION.right - ARCH_REGION.left;
  const totalH = ARCH_REGION.bottom - ARCH_REGION.top;
  const positions = new Map();
  cols.forEach((tier, ci) => {
    const members = boxes.filter((b) => depth.get(b) === tier);
    const x = ARCH_REGION.left + totalW * (ci + 0.5) / nCols;
    members.forEach((b, bi) => {
      positions.set(b, { x, y: ARCH_REGION.top + totalH * (bi + 0.5) / members.length });
    });
  });
  return { positions, groups: [] };
}

/**
 * Circular containment layouts (Image 2 Anatomy & Image 1 Ratio).
 * Uses 16:9 stage aspect ratio so circular coordinates stay balanced horizontally and vertically.
 */
function circleContainerLayout(data, isRatio) {
  const ASPECT = 16 / 9;
  const layers = data.layers || [];
  const n = Math.max(layers.length, 1);
  const totalW = ARCH_REGION.right - ARCH_REGION.left;
  const spanH = ARCH_REGION.bottom - ARCH_REGION.top;
  const gapX = n > 1 ? 0.035 : 0;
  const cellW = (totalW - gapX * (n - 1)) / n;
  // Radius as fraction of H so container fits cleanly inside its column and vertical band.
  const maxR = Math.min((cellW * ASPECT) / 2, spanH * 0.44);
  const positions = new Map();
  const groups = layers.map((ly, ci) => {
    const cx = ARCH_REGION.left + ci * (cellW + gapX) + cellW / 2;
    const cy = (ARCH_REGION.top + ARCH_REGION.bottom) / 2 + 0.025;
    const r = maxR * (isRatio && ly.size ? Math.max(0.6, Math.min(1, ly.size)) : 1);
    const members = data.boxes.filter((b) => b.layer === ly.id);
    if (isRatio && members.length === 2) {
      // Proportional contrast (Image 1): big circle upper-left/right, smaller circle opposite corner inside.
      const sorted = [...members].sort((a, b) => (b.size || 0.7) - (a.size || 0.7));
      const side = ci % 2 === 0 ? -1 : 1;
      positions.set(sorted[0], { x: cx + side * (r * 0.14) / ASPECT, y: cy + (ci % 2 === 0 ? 0.02 : -0.02), maxR: r });
      positions.set(sorted[1], { x: cx - side * (r * 0.42) / ASPECT, y: cy + (ci % 2 === 0 ? -r * 0.36 : r * 0.36), maxR: r });
    } else if (members.length === 1) {
      positions.set(members[0], { x: cx, y: cy, maxR: r });
    } else if (members.length === 2) {
      members.forEach((b, bi) => {
        positions.set(b, { x: cx, y: cy + (bi === 0 ? -r * 0.38 : r * 0.38), maxR: r });
      });
    } else {
      const ringR = r * (members.length === 3 ? 0.46 : 0.52);
      const startAngle = -Math.PI / 2;
      members.forEach((b, bi) => {
        const a = startAngle + (bi * Math.PI * 2) / members.length;
        positions.set(b, { x: cx + Math.cos(a) * ringR / ASPECT, y: cy + Math.sin(a) * ringR, maxR: r });
      });
    }
    return {
      id: ly.id, label: ly.label, tone: ly.tone || '', shape: 'circle', rFrac: r,
      x: cx - r / ASPECT, y: cy - r, w: (r * 2) / ASPECT, h: r * 2, cx, cy,
    };
  });
  return { positions, groups };
}

/** Builds a live diagram from validated server data across all 5 visual patterns. */
export function createDiagram(data, now) {
  const hasLayers = Array.isArray(data.layers) && data.layers.length > 0;
  const pattern = data.pattern || (hasLayers || data.kind === 'architecture' ? 'architecture' : 'flow');
  let layout = null;
  if (pattern === 'stack') layout = stackLayout(data);
  else if (pattern === 'topology') layout = topologyLayout(data);
  else if (pattern === 'anatomy') layout = circleContainerLayout(data, false);
  else if (pattern === 'ratio') layout = circleContainerLayout(data, true);
  else if (pattern === 'architecture') layout = architectureLayout(data);

  const pos = layout ? null : slotPositions(data.boxes.length);
  const byId = new Map();
  const boxes = data.boxes.map((b, i) => {
    const pt = layout ? (layout.positions.get(b) || { x: 0.5, y: 0.5 }) : pos[i];
    // children stays null until a later "open this box" step fills it with a sub-diagram.
    const box = { id: b.id, label: b.label, layer: b.layer || '', role: b.role || '',
      tone: b.tone || '', icon: b.icon || '', shape: b.shape || (pattern === 'anatomy' || pattern === 'ratio' ? 'circle' : 'rect'),
      size: b.size || 0, slotW: pt.slotW || 0, maxR: pt.maxR || 0,
      x: pt.x, y: pt.y, w: 0, h: 0,
      born: now + i * BOX_STAGGER, lift: 0, hover: 0, held: false, children: null,
      vx: 0, vy: 0,          // momentum, frame fractions per second
      sw: 0, sh: 0,          // extra width and height in px while pulled open with two hands
      openP: 0,              // 0..1, how close the pull is to opening
      gone: false,           // flung out of the frame
      shown: true,           // false while hidden by step-by-step reveal
      flash: 0,              // 0..1, edge brightening when a flow pulse arrives
      exitAt: 0,             // futuristic look: when its collapse-and-blink exit started
      idx: '' };             // flow order number shown on futuristic panels
    byId.set(b.id, box);
    return box;
  });

  // Detect opposite pairs (A->B and B->A) so parallel arrows automatically arc apart.
  const pairSet = new Set((data.links || []).map((l) => `${l.from}->${l.to}`));
  const boxesDone = now + (boxes.length - 1) * BOX_STAGGER + STROKE_MS * 0.7;
  const links = (data.links || []).map((l, i) => {
    const hasReverse = pairSet.has(`${l.to}->${l.from}`);
    const curved = l.curved === true || hasReverse;
    return {
      a: byId.get(l.from), b: byId.get(l.to), label: l.label || '',
      curved, dashed: l.dashed === true, bidirectional: l.bidirectional === true,
      curveDir: hasReverse ? (l.from < l.to ? -1 : 1) : -1,
      born: boxesDone + i * LINK_STAGGER, fadeAt: 0,
    };
  });
  const settled = boxesDone + links.length * LINK_STAGGER + LINK_MS;
  const kind = pattern === 'flow' ? 'flowchart' : 'architecture';
  return { kind, pattern, title: data.title, groups: layout ? layout.groups : [], boxes, links, born: now, settled, fadeOutAt: 0 };
}

/** Sets box sizes from their labels, icons, shapes, and optional role subtitles. */
export function measure(d, ctx, fs) {
  const W = ctx.canvas.clientWidth || 1280;
  const H = ctx.canvas.clientHeight || 720;
  const maxColW = d.pattern === 'architecture' && d.groups && d.groups.length
    ? d.groups[0].w * W - fs * 1.2
    : Infinity;
  for (const b of d.boxes) {
    if (b.shape === 'circle') {
      const cap = b.maxR ? b.maxR * H * (b.size ? Math.max(0.55, b.size * 0.9) : 0.84) : g * 5.2;
      ctx.font = `500 ${fs}px ${FONT}`;
      const need = ctx.measureText(b.label).width + fs * 1.8;
      const dia = Math.max(fs * 3.4, Math.min(cap, Math.max(need, b.size ? cap : fs * 4.0)));
      b.w = dia; b.h = dia;
      continue;
    }
    ctx.font = `500 ${fs}px ${FONT}`;
    let w = ctx.measureText(b.label).width;
    if (b.role) {
      ctx.font = `400 ${Math.round(fs * 0.64)}px ${FONT}`;
      w = Math.max(w, ctx.measureText(b.role).width);
    }
    const slotCap = b.slotW ? b.slotW * W - fs * 0.7 : maxColW;
    b.w = Math.min(slotCap, Math.max(w + fs * 2.0, fs * (d.pattern === 'stack' ? 4.2 : 5.6)));
    b.h = (b.role ? fs * 3.1 : fs * 2.5) + (b.icon ? fs * 1.2 : 0);
  }
}

export const FONT = '-apple-system, "SF Pro Text", "Helvetica Neue", Helvetica, Arial, sans-serif';

/** Box under the point (px), with a forgiving margin; the closest centre wins. */
export function hitTest(d, px, py, W, H, margin) {
  let best = null;
  let bestDist = Infinity;
  for (const b of d.boxes) {
    if (b.gone || !b.shown || b.exitAt) continue;
    const dx = Math.abs(px - b.x * W);
    const dy = Math.abs(py - b.y * H);
    if (dx > b.w / 2 + margin || dy > b.h / 2 + margin) continue;
    const dist = dx * dx + dy * dy;
    if (dist < bestDist) { bestDist = dist; best = b; }
  }
  return best;
}

export function isAnimating(d, now) {
  return now < d.settled || d.fadeOutAt > 0 || d.links.some((l) => l.fadeAt);
}

/** Marks a box as gone (it left the frame); its arrows fade out, then both are dropped. */
export function removeBox(d, b, now) {
  b.gone = true;
  for (const l of d.links) if ((l.a === b || l.b === b) && !l.fadeAt) l.fadeAt = now;
}

/** Drops gone boxes and fully faded arrows. */
export function prune(d, now) {
  if (d.boxes.some((b) => b.gone)) d.boxes = d.boxes.filter((b) => !b.gone);
  if (d.links.some((l) => l.fadeAt && now - l.fadeAt > LINK_FADE_MS)) d.links = d.links.filter((l) => !l.fadeAt || now - l.fadeAt <= LINK_FADE_MS);
}

const LINK_FADE_MS = 300;

export function isGone(d, now) {
  return d.fadeOutAt > 0 && now - d.fadeOutAt > FADE_OUT_MS;
}

/**
 * Cheap glow: the current path stroked three times, wide and faint to thin and
 * bright. Far cheaper than shadowBlur on lines, and it looks the same at this size.
 */
export function glowStroke(ctx, alpha, boost) {
  ctx.lineWidth = 7;
  ctx.globalAlpha = alpha * 0.045 * boost;
  ctx.stroke();
  ctx.lineWidth = 3.2;
  ctx.globalAlpha = alpha * 0.11 * boost;
  ctx.stroke();
  ctx.lineWidth = 1.25;
  ctx.globalAlpha = alpha * 0.92;
  ctx.stroke();
}

/** Point where the ray from a box centre toward (dx, dy) leaves the box (rect or circle), pushed out by gap. */
function edgePoint(box, cx, cy, hw, hh, dx, dy, gap, out) {
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const t = box.shape === 'circle'
    ? Math.min(hw, hh) + gap
    : Math.min(ux ? hw / Math.abs(ux) : Infinity, uy ? hh / Math.abs(uy) : Infinity) + gap;
  out.x = cx + ux * t;
  out.y = cy + uy * t;
}

export const P1 = { x: 0, y: 0 };
export const P2 = { x: 0, y: 0 };
export const CP = { x: 0, y: 0 };

/**
 * Arrow end points into P1 and P2, plus quadratic control point CP for curved links.
 * Returns false when hidden or boxes overlap.
 */
export function linkGeom(l, W, H, gap) {
  if (!l.a.shown || !l.b.shown) return false;
  const ax = l.a.x * W, ay = l.a.y * H, bx = l.b.x * W, by = l.b.y * H;
  const dx = bx - ax, dy = by - ay, dist = Math.hypot(dx, dy) || 1;
  if (l.curved) {
    const nx = -dy / dist, ny = dx / dist;
    const offset = Math.min(84, Math.max(28, dist * 0.22)) * (l.curveDir || -1);
    CP.x = (ax + bx) / 2 + nx * offset;
    CP.y = (ay + by) / 2 + ny * offset;
  } else {
    CP.x = (ax + bx) / 2;
    CP.y = (ay + by) / 2;
  }
  const sa = 1 + 0.04 * l.a.lift, sb = 1 + 0.04 * l.b.lift;
  edgePoint(l.a, ax, ay, (l.a.w * sa + l.a.sw) / 2, (l.a.h * sa + l.a.sh) / 2, CP.x - ax, CP.y - ay, gap, P1);
  edgePoint(l.b, bx, by, (l.b.w * sb + l.b.sw) / 2, (l.b.h * sb + l.b.sh) / 2, CP.x - bx, CP.y - by, gap, P2);
  return (P2.x - P1.x) * dx + (P2.y - P1.y) * dy > 0;
}

/** Point on quadratic Bezier P1 -> CP -> P2 at fraction t (0..1). */
export function bezierPoint(t, out) {
  const u = 1 - t;
  out.x = u * u * P1.x + 2 * u * t * CP.x + t * t * P2.x;
  out.y = u * u * P1.y + 2 * u * t * CP.y + t * t * P2.y;
}

/** Draws an open chevron arrowhead at (tipX, tipY) pointing along unit (ux, uy). */
export function drawChevron(ctx, tipX, tipY, ux, uy, s) {
  ctx.moveTo(tipX - ux * s - uy * s * 0.62, tipY - uy * s + ux * s * 0.62);
  ctx.lineTo(tipX, tipY);
  ctx.lineTo(tipX - ux * s + uy * s * 0.62, tipY - uy * s - ux * s * 0.62);
}

/** Draws a compact pill label at the midpoint of an arrow (shared by Clean and Glass looks). */
export function drawLinkLabel(ctx, label, x, y, fs, alpha) {
  if (!label || alpha <= 0.01) return;
  const lfs = Math.max(10, Math.round(fs * 0.42));
  ctx.save();
  ctx.font = `500 ${lfs}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowBlur = 0;
  const w = ctx.measureText(label).width + lfs * 1.15;
  const h = lfs * 1.55;
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - h / 2, w, h, h / 2);
  ctx.fillStyle = 'rgba(10, 12, 16, 0.82)';
  ctx.globalAlpha = alpha;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
  ctx.fillText(label, x, y + 0.5);
  ctx.restore();
}

const MID = { x: 0, y: 0 };

function drawLink(ctx, l, now, W, H, fs, alpha) {
  const p = easeOut(clamp01((now - l.born) / LINK_MS));
  if (p <= 0) return;
  if (l.fadeAt) alpha *= 1 - clamp01((now - l.fadeAt) / LINK_FADE_MS);
  if (!linkGeom(l, W, H, 7)) return;
  const endPt = { x: 0, y: 0 };
  bezierPoint(p, endPt);
  ctx.save();
  if (l.dashed) ctx.setLineDash([6, 5]);
  ctx.beginPath();
  ctx.moveTo(P1.x, P1.y);
  if (l.curved) {
    const qx = P1.x + (CP.x - P1.x) * p, qy = P1.y + (CP.y - P1.y) * p;
    ctx.quadraticCurveTo(qx, qy, endPt.x, endPt.y);
  } else {
    ctx.lineTo(endPt.x, endPt.y);
  }
  glowStroke(ctx, alpha * 0.85, 1);
  ctx.setLineDash(NO_DASH);
  if (p > 0.6) {
    ctx.beginPath();
    const tx = endPt.x - (l.curved ? (P1.x + (CP.x - P1.x) * p) : P1.x);
    const ty = endPt.y - (l.curved ? (P1.y + (CP.y - P1.y) * p) : P1.y);
    const tlen = Math.hypot(tx, ty) || 1;
    const s = 9 * clamp01((p - 0.6) / 0.4);
    drawChevron(ctx, endPt.x, endPt.y, tx / tlen, ty / tlen, s);
    if (l.bidirectional) {
      const sx = P1.x - (l.curved ? CP.x : P2.x), sy = P1.y - (l.curved ? CP.y : P2.y);
      const slen = Math.hypot(sx, sy) || 1;
      drawChevron(ctx, P1.x, P1.y, sx / slen, sy / slen, s);
    }
    glowStroke(ctx, alpha * 0.85, 1);
  }
  ctx.restore();
  if (l.label && p > 0.7) {
    bezierPoint(0.5, MID);
    drawLinkLabel(ctx, l.label, MID.x, MID.y, fs, alpha * clamp01((p - 0.7) / 0.3));
  }
  // Flow: a soft white pulse travelling from source to target.
  const f = p >= 1 ? linkPhase(l, now) : -1;
  if (f >= 0) {
    bezierPoint(f, MID);
    const a0 = ctx.globalCompositeOperation;
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, MID.x, MID.y, 22, alpha * 0.9, 0);
    ctx.globalCompositeOperation = a0;
  }
}

function toneColor(tone, a, boost = 1) {
  const [r, g, b] = TONE_RGB[tone] || [255, 255, 255];
  return `rgba(${Math.min(255, Math.round(r * boost))}, ${Math.min(255, Math.round(g * boost))}, ${Math.min(255, Math.round(b * boost))}, ${a})`;
}

function drawGroup(ctx, g, now, born, W, H, fs, alpha) {
  const a = easeOut(clamp01((now - born) / 420)) * alpha;
  if (a <= 0.01) return;
  const cx = g.cx * W, cy = g.cy * H;
  const x = g.x * W, y = g.y * H, w = g.w * W, h = g.h * H;
  ctx.save();
  ctx.beginPath();
  if (g.shape === 'circle') {
    const r = (g.rFrac ? g.rFrac * H : Math.min(w, h) / 2);
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
  } else {
    ctx.roundRect(x, y, w, h, 16);
  }
  ctx.fillStyle = g.tone ? toneColor(g.tone, 0.16) : 'rgba(10, 12, 16, 0.28)';
  ctx.globalAlpha = a;
  ctx.fill();
  ctx.strokeStyle = g.tone ? toneColor(g.tone, 0.55) : 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = g.tone ? 1.5 : 1;
  if (!g.tone) ctx.setLineDash([4, 4]);
  ctx.stroke();
  ctx.setLineDash(NO_DASH);
  ctx.font = `600 ${Math.round(fs * 0.54)}px ${FONT}`;
  ctx.letterSpacing = `${(fs * 0.1).toFixed(1)}px`;
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.84)';
  if (g.shape === 'circle') {
    const r = (g.rFrac ? g.rFrac * H : Math.min(w, h) / 2);
    ctx.textBaseline = 'bottom';
    ctx.fillText(g.label.toUpperCase(), cx, cy - r - fs * 0.35);
  } else if (g.kind === 'stack-row') {
    ctx.textBaseline = 'middle';
    ctx.fillText(g.label.toUpperCase(), x + g.headerW * W * 0.5, cy);
  } else {
    ctx.textBaseline = 'top';
    ctx.fillText(g.label.toUpperCase(), x + w / 2, y + fs * 0.45);
  }
  ctx.letterSpacing = '0px';
  ctx.restore();
}

function drawBox(ctx, b, now, W, H, fs, alpha) {
  const t = (now - b.born) / STROKE_MS;
  if (t <= 0 || !b.shown) return;
  const s = 1 + 0.04 * b.lift;
  const w = b.w * s + b.sw, h = b.h * s + b.sh;
  const cx = b.x * W, cy = b.y * H;
  const x = cx - w / 2, y = cy - h / 2;
  const isCircle = b.shape === 'circle';
  const r = isCircle ? Math.min(w, h) / 2 : Math.min(h * 0.32, 14);
  const p = easeOut(clamp01(t));
  const fillA = easeOut(clamp01(t - 0.55));

  ctx.save();
  ctx.beginPath();
  if (isCircle) ctx.arc(cx, cy, r, 0, Math.PI * 2);
  else ctx.roundRect(x, y, w, h, r);
  if (fillA > 0) {
    ctx.fillStyle = b.tone ? toneColor(b.tone, 0.34) : 'rgb(8, 10, 14)';
    ctx.globalAlpha = alpha * fillA * (b.tone ? 0.9 : 0.42 + 0.12 * b.lift);
    ctx.fill();
  }
  if (p < 1) {
    const perim = isCircle ? 2 * Math.PI * r : 2 * (w + h) - (8 - 2 * Math.PI) * r;
    DASH[0] = perim * p;
    DASH[1] = perim;
    ctx.setLineDash(DASH);
  }
  ctx.strokeStyle = b.tone ? toneColor(b.tone, 0.9, 1.15) : '#fff';
  glowStroke(ctx, alpha * (0.85 + 0.15 * Math.max(b.lift, b.hover)), 1 + 1.4 * Math.max(b.lift, b.hover * 0.6) + 2.5 * b.openP + 2 * b.flash);
  if (p < 1) ctx.setLineDash(NO_DASH);

  const la = easeOut(clamp01((now - b.born - STROKE_MS * 0.45) / LABEL_MS));
  if (la > 0) {
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#fff';
    ctx.globalAlpha = alpha * la;
    ctx.shadowBlur = 10;
    const iconOff = b.icon ? fs * 0.45 : 0;
    if (b.icon) drawIconCanvas(ctx, b.icon, cx, cy - h * 0.24, fs * 0.95);
    if (b.role) {
      ctx.font = `500 ${fs}px ${FONT}`;
      ctx.fillText(b.label, cx, cy + iconOff * 0.5 - fs * 0.26);
      ctx.font = `400 ${Math.round(fs * 0.62)}px ${FONT}`;
      ctx.globalAlpha = alpha * la * 0.76;
      ctx.shadowBlur = 0;
      ctx.fillText(b.role, cx, cy + iconOff * 0.5 + fs * 0.54);
    } else {
      ctx.fillText(b.label, cx, cy + iconOff * 0.55 + fs * 0.04);
    }
    ctx.shadowBlur = 0;
  }
  ctx.restore();
}

/** Draws the whole diagram; the context's styles are set here once per frame. */
export function drawDiagram(ctx, d, now, W, H, fs, opacity = 1) {
  const alpha = opacity * (d.fadeOutAt ? 1 - clamp01((now - d.fadeOutAt) / FADE_OUT_MS) : 1);
  if (d.groups && d.groups.length) for (const g of d.groups) drawGroup(ctx, g, now, d.born, W, H, fs, alpha);
  ctx.strokeStyle = '#fff';
  ctx.fillStyle = '#fff';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const l of d.links) drawLink(ctx, l, now, W, H, fs, alpha);

  ctx.font = `500 ${fs}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(255, 255, 255, 0.45)';
  for (const b of d.boxes) drawBox(ctx, b, now, W, H, fs, alpha);
  drawTitle(ctx, d.title, (now - d.born) / 500, W, H, fs, alpha);
}

/** Small letter-spaced title above the left column. */
export function drawTitle(ctx, text, t, W, H, fs, alpha) {
  const a = easeOut(clamp01(t));
  if (a <= 0 || !text) return;
  ctx.font = `500 ${Math.round(fs * 0.62)}px ${FONT}`;
  ctx.letterSpacing = `${(fs * 0.14).toFixed(1)}px`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#fff';
  ctx.globalAlpha = alpha * a * 0.62;
  ctx.shadowBlur = 8;
  ctx.fillText(text.toUpperCase(), W * 0.065, H * 0.115);
  ctx.shadowBlur = 0;
  ctx.letterSpacing = '0px';
}

/**
 * The wait state: faint outlines where boxes will land, each with a short bright
 * segment running around it, so the frame is alive for however long the model takes.
 */
export function drawThinking(ctx, startedAt, endedAt, now, W, H, fs) {
  const out = endedAt ? 1 - clamp01((now - endedAt) / 350) : 1;
  if (out <= 0) return;
  const pos = slotPositions(6);
  const w = fs * 7, h = fs * 2.5, r = Math.min(h * 0.32, 14);
  const perim = 2 * (w + h) - (8 - 2 * Math.PI) * r;
  ctx.strokeStyle = '#fff';
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    const appear = easeOut(clamp01((now - startedAt - i * 90) / 400));
    if (appear <= 0) continue;
    const x = pos[i].x * W - w / 2, y = pos[i].y * H - h / 2;
    const pulse = 0.5 + 0.5 * Math.sin((now - startedAt) / 1000 * Math.PI * 1.4 - i * 0.6);
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.lineWidth = 1;
    ctx.globalAlpha = out * appear * (0.08 + 0.1 * pulse);
    ctx.stroke();
    DASH[0] = perim * 0.16;
    DASH[1] = perim * 0.84;
    ctx.setLineDash(DASH);
    ctx.lineDashOffset = -((now - startedAt) * 0.09 + i * perim * 0.17);
    glowStroke(ctx, out * appear * 0.7, 1);
    ctx.setLineDash(NO_DASH);
    ctx.lineDashOffset = 0;
  }
}
