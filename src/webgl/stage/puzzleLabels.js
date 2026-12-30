/**
 * Where what a puzzle piece is (PuzzleBoard drawLabels) goes on its back: in the middle of the clear room it has, its
 * sockets and edges left out, and as big as that lets it be. Worked out in the coin's radii, round the piece's cell's
 * middle, y up; so once for a piece and its words, whatever size the coin is.
 */

/**
 * Up to `size` (of the coin's radius) and no smaller than `least`; `clear` of the piece's outline (its bevel, and a
 * margin); lines `line` of the size apart, capitals `cap` of it high. Off the middle by `drift`, it is worth 1/e of its
 * size: so it stays in the middle, and gives up a little size to. Leant (`lean`, rad) only on a corner piece, which the rim
 * cuts away, and only where level it would be under `small`.
 */
export const LABEL = { size: .135, least: .05, clear: .046, line: 1, cap: .74, drift: .13, small: .095, lean: [-.7, -.5, -.3, .3, .5, .7] };
const GRID = .02;

const rooms = new Map(), fits = new Map();

/** The clear room on a piece: which points of a grid over it words can lie on, and those points, nearest its middle first. */
function roomOf({ outline }) {
  const xs = outline.map(p => p[0]), ys = outline.map(p => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys);
  const nx = Math.ceil((Math.max(...xs) - x0) / GRID) + 1, ny = Math.ceil((Math.max(...ys) - y0) / GRID) + 1;
  const free = new Uint8Array(nx * ny), at = [];
  // (The outline's stretches, laid out flat: each end, the way to the next and one over its length squared.)
  const count = outline.length, line = new Float64Array(count * 5), clear = LABEL.clear ** 2;
  outline.forEach(([bx, by], k) => {
    const [ax, ay] = outline[(k + count - 1) % count], dx = bx - ax, dy = by - ay;
    line.set([ax, ay, dx, dy, dx * dx + dy * dy || 1], k * 5);
  });
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = x0 + i * GRID, y = y0 + j * GRID;
    let on = false, near = Infinity;
    // (Too near any stretch of it is enough to know.)
    for (let o = 0; o < line.length && near > clear; o += 5) {
      const px = x - line[o], py = y - line[o + 1], dx = line[o + 2], dy = line[o + 3];
      if ((py < 0) !== (py < dy) && px < dx * py / dy) on = !on;
      let t = (px * dx + py * dy) / line[o + 4];
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const ex = px - dx * t, ey = py - dy * t, d = ex * ex + ey * ey;
      if (d < near) near = d;
    }
    if (!on || near <= clear) continue;
    free[j * nx + i] = 1;
    // (Not its knobs, which are no part of its middle.)
    if (Math.abs(x) < 1 / 3 && Math.abs(y) < 1 / 3) at.push([x, y]);
  }
  const mx = at.reduce((sum, p) => sum + p[0], 0) / at.length, my = at.reduce((sum, p) => sum + p[1], 0) / at.length;
  const places = at.map(([x, y]) => [x, y, Math.hypot(x - mx, y - my)]).sort((a, b) => a[2] - b[2]);
  return { free, x0, y0, nx, ny, places };
}

/** The best place and size for `rows` (each line's width, of its size) leant `lean`: `{ size, x, y, off, lean, worth }`, or null. */
function place(room, rows, lean) {
  const { free, x0, y0, nx, ny, places } = room, cos = Math.cos(lean), sin = Math.sin(lean);
  let best = null;
  for (let size = LABEL.size; size >= LABEL.least; size -= .005) {
    if (best && size * (1 - Math.abs(lean) * .3) <= best.worth) break;
    // (The lines' boxes, as points about as close as the grid.)
    const points = [];
    rows.forEach((w, k) => {
      const n = Math.max(2, Math.ceil(w * size / GRID)), mid = ((rows.length - 1) / 2 - k) * size * LABEL.line;
      for (let i = 0; i <= n; i++) for (const e of [-.5, 0, .5]) {
        const u = (i / n - .5) * w * size, v = mid + e * LABEL.cap * size;
        points.push([u * cos - v * sin, u * sin + v * cos]);
      }
    });
    const found = places.find(([x, y]) => points.every(([px, py]) => {
      const a = Math.round((x + px - x0) / GRID), b = Math.round((y + py - y0) / GRID);
      return a >= 0 && b >= 0 && a < nx && b < ny && free[b * nx + a];
    }));
    if (!found) continue;
    const [x, y, off] = found, worth = size * Math.exp(-((off / LABEL.drift) ** 2)) * (1 - Math.abs(lean) * .3);
    if (!best || worth > best.worth) best = { size, x, y, off, lean, worth };
  }
  return best;
}

/**
 * How `label` goes on `piece` (puzzle discPieces), on one line or a word to a line: `{ rows, size, x, y, lean }`, or null
 * if there is no room. `width`: a line's width, of its size.
 */
export function fitLabel(piece, label, width) {
  const words = label.split(' '), ways = words.length > 1 ? [words, [label]] : [[label]];
  const widths = ways.map(rows => rows.map(width)), cell = `${piece.c},${piece.r}`;
  const key = `${cell}|${label}|${widths.flat().map(w => w.toFixed(2)).join()}`;
  if (fits.has(key)) return fits.get(key);
  if (!rooms.has(cell)) rooms.set(cell, roomOf(piece));
  const room = rooms.get(cell);
  const best = leans => leans.flatMap(lean => ways.map((rows, i) => ({ rows, ...place(room, widths[i], lean) })))
    .filter(at => at.size).sort((a, b) => b.worth - a.worth)[0] ?? null;
  let fit = best([0]);
  if (piece.c !== 1 && piece.r !== 1 && !(fit?.size >= LABEL.small)) fit = best([0, ...LABEL.lean]);
  fits.set(key, fit);
  return fit;
}
