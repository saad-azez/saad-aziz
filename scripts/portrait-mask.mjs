/**
 * Where he is in his photograph, and where the wall behind him is: made once here and kept as
 * src/assets/portrait-mask.png, so the coin can set the wall in the site's own colours, whichever scheme is on,
 * with him as he is (DotStage FACE_FRAGMENT portrait). White is him, black the wall.
 *
 * A depth-estimating model (Depth Anything V2) says how near each point is; he stands well in front of the wall, so
 * what is nearer than THRESHOLD is him, the edge between softened over its width so it is never cut hard.
 *
 * Its framing is the coin's exactly (webgl/coinMarks.js CROP, drawWhole), so it lies over the photograph pixel for
 * pixel. Run again after changing portrait.jpeg or CROP:
 *
 *   npm i --no-save @huggingface/transformers && node scripts/portrait-mask.mjs
 *
 * (The first run downloads the model, a few hundred MB, into the Transformers.js cache.)
 */
import { AutoModel, AutoProcessor, RawImage } from '@huggingface/transformers';
import sharp from 'sharp';

const SOURCE = process.env.SOURCE ?? 'src/assets/portrait.jpeg', OUT = process.env.OUT ?? 'src/assets/portrait-mask.png';
const MODEL = process.env.MODEL ?? 'onnx-community/depth-anything-v2-base';
/** coinMarks CROP: the face's square, of the photograph's width (and its left), its top of the height. */
const CROP = { side: .525, x: .215, y: .216 };
/** The model's input (a multiple of its 14 px patches), the mask's size, and where him becomes the wall (of the depth, 0 → 1). */
const INPUT = 770, S = 512, THRESHOLD = [.24, .34];

const photo = await RawImage.read(SOURCE);
const side = photo.width * CROP.side, wide = side * .5 / .44, cx = photo.width * (CROP.x + CROP.side / 2), cy = photo.height * CROP.y + side / 2;
const framed = await photo.crop([Math.round(cx - wide / 2), Math.round(cy - wide / 2), Math.round(cx + wide / 2) - 1, Math.round(cy + wide / 2) - 1]);

const processor = await AutoProcessor.from_pretrained(MODEL);
Object.assign(processor.image_processor, { size: { height: INPUT, width: INPUT }, do_resize: true, keep_aspect_ratio: false });
const model = await AutoModel.from_pretrained(MODEL, { dtype: 'fp32' });
const { predicted_depth: predicted } = await model(await processor(framed));

const [h, w] = predicted.dims.slice(-2), raw = predicted.data;
let lo = Infinity, hi = -Infinity;
for (const v of raw) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
const mask = new Uint8ClampedArray(S * S);
for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
  // (Its depth here, by area, 0 → 1; then him or the wall, softly between.)
  const x0 = Math.floor(x * w / S), x1 = Math.ceil((x + 1) * w / S), y0 = Math.floor(y * h / S), y1 = Math.ceil((y + 1) * h / S);
  let sum = 0, count = 0;
  for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) { sum += raw[yy * w + xx]; count++; }
  const t = Math.min(1, Math.max(0, ((sum / count - lo) / (hi - lo) - THRESHOLD[0]) / (THRESHOLD[1] - THRESHOLD[0])));
  mask[y * S + x] = Math.round(t * t * (3 - 2 * t) * 255);
}
await sharp(Buffer.from(mask), { raw: { width: S, height: S, channels: 1 } }).png({ compressionLevel: 9 }).toFile(OUT);
console.log(`${OUT}: ${S}² from ${MODEL}`);
