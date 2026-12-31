import { smileLines, tracePart } from '../../src/components/loader/smile.js';

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

/**
 * The faces of the lab, all with the loader's own mouth, teeth, scar and all (components/loader/smile.js), drawn on `c` in
 * whatever it is drawing in. `kind`: the grin; 'sad', turned over; 'oh', drawn in as well. What is inside the ring moves as
 * it feels, `f` (as in newyear/time.js, `feelAt`); and the loader's star, on the same tooth, cut out of what is round it in `knock`.
 */
export function face(c, x, y, r, kind, f, { turned = false, knock = '#000' } = {}) {
  const k = r * .0071, { lines, tooth } = smileLines(1, f.pull);
  const [wide, tall, low] = { sad: [.86, -.86, .36], oh: [.46, -1.02, .37] }[kind] ?? [1, 1, .3], sx = k * wide * f.wide, sy = k * tall * f.tall;
  // A place on the mouth, on the page: its right corner goes with the cheek.
  const mouth = (px, py) => { const a = px - 97; return [a * sx, (py - 52) * sy - f.lift * r * .1 * clamp(a / 85) ** 1.5]; };
  const draw = (list, weight, to) => {
    c.beginPath();
    list.forEach(line => { const out = []; for (let i = 0; i < line.length; i += 2) out.push(...to(line[i], line[i + 1])); tracePart(c, out, 1); });
    c.lineWidth = weight; c.stroke();
  };
  const eye = (side, open) => {
    const ex = side * r * .3, ey = -r * .5 + (side > 0 ? -f.lift * r * .02 : 0), shut = 1 - clamp(open / .3);
    c.beginPath();
    if (open < .3) { const half = r * (.08 + .06 * shut); c.lineWidth = r * .075; c.moveTo(ex - half, ey + r * .03 * shut); c.quadraticCurveTo(ex, ey - r * .07 * shut, ex + half, ey + r * .03 * shut); c.stroke(); }
    else { c.ellipse(ex, ey, r * (kind === 'oh' ? .1 + .02 * open : .075), r * (kind === 'oh' ? .16 : .14) * open, 0, 0, 7); c.fill(); }
  };
  c.save(); c.translate(x, y); if (turned) c.rotate(Math.PI);
  c.lineJoin = 'round';
  c.lineWidth = r * .075; c.beginPath(); c.arc(0, 0, r, 0, 7); c.stroke();
  // (What is nearer the front of it goes further as it looks about.)
  c.rotate(f.tilt);
  c.save(); c.translate(f.x * r, f.y * r); eye(-1, f.left); eye(1, f.right); c.restore();
  c.save(); c.translate(f.x * r * .7, f.y * r * .7 + r * low);
  draw(lines.slice(0, 4), r * .052, mouth);
  // (Drawn in, there is only room for the outer creases.)
  draw(kind === 'oh' ? [4, 5, 10, 11].map(i => lines[i]) : lines.slice(4, 12), r * .032, mouth);
  const [gx, gy] = mouth(tooth.x, tooth.y);
  c.restore();
  // The scar is on the cheek: up with it, turned, and gathered as it bunches.
  const mid = [153, -46], turn = -.2 * f.lift, bunch = 1 - .16 * Math.max(0, f.lift), cs = Math.cos(turn), sn = Math.sin(turn);
  c.save(); c.translate(f.x * r * .85 + (mid[0] - 97) * k, f.y * r * .85 + r * .46 + (mid[1] - 52) * k - f.lift * r * .06);
  draw(lines.slice(12), r * .034, (px, py) => { const a = (px - mid[0]) * k * bunch, b = (py - mid[1]) * k * (2 - bunch); return [a * cs - b * sn, a * sn + b * cs]; });
  c.restore();
  if (f.glint > .02) {
    const R = r * .3 * f.glint;
    c.translate(f.x * r * .7 + gx, f.y * r * .7 + r * low + gy); c.beginPath(); c.moveTo(0, -R);
    for (const [a, b] of [[.52, 0], [0, 1], [-.52, 0], [0, -1]]) c.quadraticCurveTo(0, 0, a * R, b * R);
    c.strokeStyle = knock; c.lineWidth = r * .07; c.stroke(); c.fill();
  }
  c.restore();
}
