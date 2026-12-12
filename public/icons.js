// Crisp uniform-stroke (24x24 viewBox) system and concept icons, zero external dependencies.

const SVGNS = 'http://www.w3.org/2000/svg';

export const ICON_PATHS = {
  browser: ['M3 5h18v14H3z', 'M3 9h18', 'M7 7h.01', 'M10 7h.01'],
  mobile: ['M7 2h10v20H7z', 'M12 18h.01'],
  desktop: ['M3 4h18v12H3z', 'M8 20h8', 'M12 16v4'],
  cloud: ['M7 18h10a4 4 0 0 0 .8-7.9A5.5 5.5 0 0 0 7.2 8.7 4 4 0 0 0 7 18z'],
  server: ['M3 4h18v6H3z', 'M3 14h18v6H3z', 'M7 7h.01', 'M7 17h.01'],
  database: ['M5 6c0 1.7 3.1 3 7 3s7-1.3 7-3-3.1-3-7-3-7 1.3-7 3z', 'M5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6', 'M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3'],
  cpu: ['M7 7h10v10H7z', 'M10 10h4v4h-4z', 'M9 3v4', 'M15 3v4', 'M9 17v4', 'M15 17v4', 'M3 9h4', 'M3 15h4', 'M17 9h4', 'M17 15h4'],
  shield: ['M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6z'],
  queue: ['M4 7h16', 'M4 12h16', 'M4 17h10', 'M17 15l3 2-3 2'],
  cache: ['M13 2L4 14h7l-1 8 9-12h-7z'],
  globe: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', 'M3 12h18', 'M12 3c2.5 2.7 2.5 15.3 0 18', 'M12 3c-2.5 2.7-2.5 15.3 0 18'],
  layers: ['M12 3l9 4.5-9 4.5-9-4.5z', 'M3 12l9 4.5 9-4.5', 'M3 16.5l9 4.5 9-4.5'],
  lock: ['M5 11h14v10H5z', 'M8 11V7a4 4 0 0 1 8 0v4'],
  bolt: ['M13 2L4 14h7l-1 8 9-12h-7z'],
  box: ['M12 3l8 4.5v9L12 21l-8-4.5v-9z', 'M12 12l8-4.5', 'M12 12v9', 'M12 12L4 7.5'],
};

export const ICON_NAMES = new Set(Object.keys(ICON_PATHS));

/** Builds an inline SVG DOM element for a named icon. */
export function makeIconSvg(name) {
  const paths = ICON_PATHS[name];
  if (!paths) return null;
  const svg = document.createElementNS(SVGNS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.8');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  for (const d of paths) {
    const p = document.createElementNS(SVGNS, 'path');
    p.setAttribute('d', d);
    svg.append(p);
  }
  return svg;
}

/** Draws a named icon centred at (cx, cy) with size s onto a 2D canvas. */
export function drawIconCanvas(ctx, name, cx, cy, s) {
  const paths = ICON_PATHS[name];
  if (!paths || typeof Path2D === 'undefined') return;
  ctx.save();
  ctx.translate(cx - s / 2, cy - s / 2);
  ctx.scale(s / 24, s / 24);
  ctx.lineWidth = 1.9;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const d of paths) ctx.stroke(new Path2D(d));
  ctx.restore();
}
