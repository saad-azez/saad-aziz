/**
 * The process's puzzle (components/process lays it out; PuzzleBoard builds and places it): the coin itself, cut. A
 * board three cells by three, cut along every edge between two cells with a jigsaw's tab, out of one cell and into the
 * next, and the coin's disc laid over it: each piece is its cell's shape as far as the disc goes, so the eight round
 * the middle one have the coin's own rim for their outer edge. Put together, they are the coin.
 *
 * The board is worked out in cells (a cell 1 across, y down the screen); the pieces are handed over in the disc's
 * radii (the coin 1 each way from its middle), y up, as the stage has it.
 */

/** The disc's radius, in cells: the board's own half-width, so the disc just fills it. */
const SPAN = 1.5;
/**
 * The eight round the middle, in the order they are drawn back in (processTransition DOCK): two to a step, each pair a
 * step's parts. The sides first, then the corners, each corner once both sides it fits against are in. [column, row].
 */
export const DOCK = [[1, 0], [2, 1], [1, 2], [0, 1], [2, 0], [2, 2], [0, 2], [0, 0]];

const FLAT = [[0, 0], [1, 0]];
/**
 * How far from a sharp corner (a tab's neck, a seam's end at the rim) an outline has no other point, in cells: more than
 * the pieces' bevel (PuzzleBoard BEVEL). The bevel sets the outline in by its own width, and a point nearer a corner
 * than that would be set in past it: the line would cross itself, and the face be filled in across a socket.
 */
const CLEAR = .063;

/**
 * Where along their edges the coin's tabs stand (`down` and `across`, as cutBoard has them), where not by chance: moved
 * out of the way of what is said across the middle of each piece's back (puzzleLabels), so it has its room there.
 */
const TABS = {
  down: [[, .45, .4], [, .4], [, .55, .6]],
  across: [[], [.45], [.45, , .6]],
};

/** A seeded run of numbers, 0 → 1, the same every time for the same seed. */
function seeded(seed) {
  let s = seed % 2147483647 || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/**
 * An edge's line, from (0, 0) to (1, 0), its tab standing out toward +y: along the edge to the neck, up it and out
 * round the head (wider than the neck, so it holds), and down the neck again.
 */
export function tabLine({ at, neck, rise, head }) {
  const points = [[0, 0], [at - neck, 0]];
  const cubic = (a, b, c, d, n = 10) => {
    for (let i = 1; i <= n; i++) {
      const t = i / n, u = 1 - t;
      points.push([0, 1].map(k => u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * d[k]));
    }
  };
  cubic([at - neck, 0], [at - neck + .012, rise * .45], [at - head, rise - head * .75], [at - head, rise]);
  for (let i = 1; i <= 18; i++) {
    const a = Math.PI - Math.PI * i / 18;
    points.push([at + Math.cos(a) * head, rise + Math.sin(a) * head]);
  }
  cubic([at + head, rise], [at + head, rise - head * .75], [at + neck - .012, rise * .45], [at + neck, 0]);
  points.push([1, 0]);
  // (None too near the neck's two corners: CLEAR. The line is all but straight there.)
  const corners = [[at - neck, 0], [at + neck, 0]];
  return points.filter(([x, y]) => corners.every(([cx, cy]) => {
    const d = Math.hypot(x - cx, y - cy);
    return d < 1e-9 || d > CLEAR;
  }));
}

/**
 * A board `cols` by `rows`, cut. `across[r][c]` is the edge along the top of cell (c, r), `down[r][c]` the one down its
 * left (null on the board's own edges); each `{ sign, at, neck, rise, head }`, its tab standing out down (across) or
 * right (down) for a sign of 1, up or left for -1. Each tab a little different from the next, as a cut puzzle's are.
 */
export function cutBoard(cols, rows, seed = 7) {
  const next = seeded(seed);
  const cut = () => ({
    sign: next() < .5 ? 1 : -1,
    at: .5 + (next() - .5) * .12, neck: .068 + next() * .016, rise: .158 + next() * .026, head: .112 + next() * .016,
  });
  const across = [], down = [];
  for (let r = 0; r <= rows; r++) across.push(Array.from({ length: cols }, () => (r === 0 || r === rows ? null : cut())));
  for (let r = 0; r < rows; r++) down.push(Array.from({ length: cols + 1 }, (_, c) => (c === 0 || c === cols ? null : cut())));
  return { cols, rows, across, down };
}

/** An edge's line from (ax, ay) along (dx, dy), in cells, its tab out its own way; backward if `reverse`. */
function trace(cut, ax, ay, dx, dy, reverse) {
  const line = cut ? tabLine(cut) : FLAT, s = cut ? cut.sign : 0;
  // (An edge across stands out down the screen for a sign of 1, one down it to the right.)
  const nx = dy ? 1 : 0, ny = dx ? 1 : 0;
  const points = line.map(([x, y]) => [ax + dx * x + nx * y * s, ay + dy * x + ny * y * s]);
  return reverse ? points.reverse() : points;
}

/**
 * Cell (c, r)'s outline, round it clockwise on the screen from its top left corner, in cells from that corner: its
 * top left to right, its right down, its bottom right to left, its left up. Each edge is the very line its neighbour
 * has, so they fit.
 */
export function pieceOutline(board, c, r) {
  const { across, down } = board;
  const loop = [
    ...trace(across[r][c], 0, 0, 1, 0, false),
    ...trace(down[r][c + 1], 1, 0, 0, 1, false),
    ...trace(across[r + 1][c], 0, 1, 1, 0, true),
    ...trace(down[r][c], 0, 0, 0, 1, true),
  ];
  return loop.filter(([x, y], i) => {
    const [px, py] = loop[(i + loop.length - 1) % loop.length];
    return Math.abs(x - px) > 1e-6 || Math.abs(y - py) > 1e-6;
  });
}

/** `shape` cut down to the disc of radius `radius` round (cx, cy): what of it is inside (the disc is convex). */
function insideDisc(shape, cx, cy, radius, sides = 192) {
  let out = shape;
  for (let i = 0; i < sides && out.length; i++) {
    const a0 = i / sides * Math.PI * 2, a1 = (i + 1) / sides * Math.PI * 2;
    const ax = cx + Math.cos(a0) * radius, ay = cy + Math.sin(a0) * radius, bx = cx + Math.cos(a1) * radius, by = cy + Math.sin(a1) * radius;
    // (Which side of this stretch of the rim a point is on: the middle's side is in.)
    const side = ([x, y]) => (bx - ax) * (y - ay) - (by - ay) * (x - ax);
    const inward = side([cx, cy]) > 0, input = out;
    out = [];
    input.forEach((p, j) => {
      const q = input[(j + 1) % input.length], sp = side(p), sq = side(q);
      if ((sp > 0) === inward) out.push(p);
      if ((sp > 0) !== (sq > 0)) {
        const k = sp / (sp - sq);
        out.push([p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]);
      }
    });
  }
  return out;
}

/**
 * `loop` with every stretch longer than `step` split evenly, its own points all kept (so the rim's arcs and the tabs
 * are as fine as each other). A stretch splits the same whichever way it is run, so an edge two pieces share is the
 * very same line, point for point, on both: each knob fills its socket exactly.
 */
function densify(loop, step) {
  const out = [];
  loop.forEach((p, i) => {
    const q = loop[(i + 1) % loop.length], n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / step));
    for (let k = 0; k < n; k++) out.push([p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n]);
  });
  return out;
}

/**
 * `loop` (round the coin's middle, in its radii) ready to be built: each point on the rim's many-sided stand-in set on
 * the circle itself, and every point in a straight line between its neighbours let go. (The bevel's inset is worked
 * out from each corner's two edges, and goes astray where they run straight on: the face then folds over itself.)
 */
function tidy(loop, home) {
  let onRim = loop.map(([x, y]) => {
    const ax = x + home[0], ay = y + home[1], d = Math.hypot(ax, ay);
    return d > .996 ? [ax / d - home[0], ay / d - home[1]] : [x, y];
  }).filter(([x, y], i, all) => {
    const [px, py] = all[(i + all.length - 1) % all.length];
    return Math.hypot(x - px, y - py) > 1e-6;
  });
  // (Nor any too near where a seam meets the rim: CLEAR, and half as far again, a corner piece's ends being sharper.)
  const rim = ([x, y]) => Math.hypot(x + home[0], y + home[1]) > 1 - 1e-6;
  const ends = onRim.filter((p, i) => rim(p) && !(rim(onRim[(i + onRim.length - 1) % onRim.length]) && rim(onRim[(i + 1) % onRim.length])));
  onRim = onRim.filter(p => ends.every(e => e === p || Math.hypot(p[0] - e[0], p[1] - e[1]) > CLEAR * 1.5 / SPAN));
  return onRim.filter((p, i) => {
    const a = onRim[(i + onRim.length - 1) % onRim.length], b = onRim[(i + 1) % onRim.length];
    const ux = p[0] - a[0], uy = p[1] - a[1], vx = b[0] - p[0], vy = b[1] - p[1];
    return Math.abs(ux * vy - uy * vx) > 1e-4 * Math.hypot(ux, uy) * Math.hypot(vx, vy);
  });
}

/**
 * The coin's nine pieces, in its radii, y up: `centre` and the eight round it, `ring`, in DOCK order. Each
 * `{ c, r, home, outline, middle }`: its cell, where its cell's middle is on the coin (the piece is built round it),
 * its outline round that, and the middle of what there is of it (a piece cut by the rim is off its cell's middle).
 */
export function discPieces(seed = 23) {
  const board = cutBoard(3, 3, seed), cell = 1 / SPAN;
  Object.entries(TABS).forEach(([way, rows]) => rows.forEach((row, i) => row.forEach((at, k) => { board[way][i][k].at = at; })));
  // The middle's cut the same either way across (its right edge its left's mirror, its top and bottom tabs centred),
  // so turned over it still fits its own place exactly: it lies there face down while the eight are drawn back in round
  // it, each knob into its own socket.
  board.down[1][2] = { ...board.down[1][1], sign: -board.down[1][1].sign };
  board.across[1][1].at = board.across[2][1].at = .5;
  const piece = (c, r) => {
    const home = [(c - 1) * cell, (1 - r) * cell];
    const cut = insideDisc(pieceOutline(board, c, r).map(([x, y]) => [(x - .5) * cell, (.5 - y) * cell]), -home[0], -home[1], 1);
    const outline = tidy(densify(cut, .012), home);
    const middle = [0, 1].map(k => outline.reduce((sum, p) => sum + p[k], 0) / outline.length);
    return { c, r, home, outline, middle };
  };
  return { centre: piece(1, 1), ring: DOCK.map(([c, r]) => piece(c, r)), cell };
}
