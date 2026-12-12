// Glass look, canvas part: the arrows and the quiet pulse along them. Arrows are
// straight, edge to edge, on the geometry the product already computes (linkGeom);
// the pulse position comes from flow.js, so it follows dragged panes and the O key.

import { linkGeom, bezierPoint, drawChevron, drawLinkLabel, P1, P2, CP, LINK_MS } from './diagram.js';
import { linkPhase } from './flow.js';
import { TUNE } from './glass-tune.js';

const LINK_FADE_MS = 300;   // same as the clean look: arrows of a thrown pane fade out
const clamp01 = (t) => (t < 0 ? 0 : t > 1 ? 1 : t);
const easeOut = (t) => 1 - Math.pow(1 - clamp01(t), 4);

// A soft round glow, drawn once and stamped under the pulse: far cheaper than a blur per frame.
const GLOW = document.createElement('canvas');
{
  GLOW.width = GLOW.height = 96;
  const c = GLOW.getContext('2d'), g = c.createRadialGradient(48, 48, 0, 48, 48, 48);
  g.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
  g.addColorStop(0.2, 'rgba(255, 255, 255, 0.42)');
  g.addColorStop(0.55, 'rgba(255, 255, 255, 0.1)');
  g.addColorStop(1, 'rgba(255, 255, 255, 0)');
  c.fillStyle = g;
  c.fillRect(0, 0, 96, 96);
}

/** The pulse at point (x, y) along the arrow: a soft glowing point of light. */
function drawPulse(ctx, x, y, f, alpha, fs) {
  const ends = Math.min(1, f / TUNE.PULSE_FADE, (1 - f) / TUNE.PULSE_FADE);
  const a = alpha * TUNE.PULSE_BRIGHTNESS * ends;
  const r = fs * TUNE.PULSE_GLOW;
  ctx.globalAlpha = a;
  ctx.drawImage(GLOW, x - r, y - r, r * 2, r * 2);
}

function strokeGlassPath(ctx, a, fs) {
  ctx.strokeStyle = '#000';
  ctx.lineWidth = fs * 0.22;
  ctx.globalAlpha = a * 0.22;
  ctx.stroke();
  ctx.strokeStyle = '#fff';
  ctx.globalAlpha = a * 0.08;
  ctx.stroke();
  ctx.lineWidth = Math.max(1.5, fs * 0.065);
  ctx.globalAlpha = a * 0.86;
  ctx.stroke();
}
const END_PT = { x: 0, y: 0 };
const MID_PT = { x: 0, y: 0 };

/** Draws every arrow of d. fs is the Glass label size; alpha the level's opacity. */
export function drawGlassLinks(ctx, d, now, W, H, fs, alpha) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.fillStyle = '#fff';
  for (const l of d.links) {
    const p = easeOut((now - l.born) / LINK_MS);   // born is Infinity while reveal hides the arrow
    if (!(p > 0) || !linkGeom(l, W, H, fs * 0.24)) continue;
    const a = l.fadeAt ? alpha * (1 - clamp01((now - l.fadeAt) / LINK_FADE_MS)) : alpha;
    bezierPoint(p, END_PT);
    ctx.save();
    if (l.dashed) ctx.setLineDash([Math.max(5, fs * 0.26), Math.max(4, fs * 0.22)]);
    ctx.beginPath();
    ctx.moveTo(P1.x, P1.y);
    if (l.curved) {
      const qx = P1.x + (CP.x - P1.x) * p, qy = P1.y + (CP.y - P1.y) * p;
      ctx.quadraticCurveTo(qx, qy, END_PT.x, END_PT.y);
    } else {
      ctx.lineTo(END_PT.x, END_PT.y);
    }
    strokeGlassPath(ctx, a, fs);
    if (p > 0.6) {
      ctx.setLineDash([]);
      ctx.beginPath();
      const tx = END_PT.x - (l.curved ? (P1.x + (CP.x - P1.x) * p) : P1.x);
      const ty = END_PT.y - (l.curved ? (P1.y + (CP.y - P1.y) * p) : P1.y);
      const tlen = Math.hypot(tx, ty) || 1;
      const s = fs * 0.26 * clamp01((p - 0.6) / 0.4);
      drawChevron(ctx, END_PT.x, END_PT.y, tx / tlen, ty / tlen, s);
      if (l.bidirectional) {
        const sx = P1.x - (l.curved ? CP.x : P2.x), sy = P1.y - (l.curved ? CP.y : P2.y);
        const slen = Math.hypot(sx, sy) || 1;
        drawChevron(ctx, P1.x, P1.y, sx / slen, sy / slen, s);
      }
      strokeGlassPath(ctx, a, fs);
    }
    ctx.restore();
    // Small port where the arrow leaves its source (skipped when bidirectional).
    if (!l.bidirectional) {
      ctx.beginPath();
      ctx.arc(P1.x, P1.y, fs * 0.075, 0, Math.PI * 2);
      ctx.globalAlpha = a * 0.9;
      ctx.fill();
    }
    if (l.label && p > 0.7) {
      bezierPoint(0.5, MID_PT);
      drawLinkLabel(ctx, l.label, MID_PT.x, MID_PT.y, fs, a * clamp01((p - 0.7) / 0.3));
    }
    const f = p >= 1 ? linkPhase(l, now) : -1;
    if (f >= 0) {
      bezierPoint(f, MID_PT);
      drawPulse(ctx, MID_PT.x, MID_PT.y, f, a, fs);
    }
  }
}
