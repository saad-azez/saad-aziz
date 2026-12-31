/**
 * The 3D models made lighter to send: `npm run models`.
 *
 * The vertices' numbers are stored to more digits than can ever be seen, and those last digits are noise, which no
 * compression can pack. Here they are rounded to a fine grid (a position to 1/65536 of the model, a normal to 1/2048, a
 * place on the picture to 1/16384). The file is the same size and the same format, but sent compressed it is a fifth
 * smaller. Run again after exporting a model; running it twice changes nothing.
 */
import fs from 'node:fs';

const FROM = 'src/assets/3D';
const BITS = { POSITION: 16, NORMAL: 11, TEXCOORD_0: 14 };
const WIDTH = { VEC2: 2, VEC3: 3 };
const FLOAT = 5126;

for (const name of fs.readdirSync(FROM).filter(file => file.endsWith('.glb'))) {
  const file = fs.readFileSync(`${FROM}/${name}`);
  const length = file.readUInt32LE(12), json = JSON.parse(file.toString('utf8', 20, 20 + length)), binary = 20 + length + 8;
  for (const { attributes } of json.meshes.flatMap(mesh => mesh.primitives)) {
    for (const [attribute, bits] of Object.entries(BITS)) {
      const accessor = json.accessors[attributes[attribute]];
      if (!accessor) continue;
      const view = json.bufferViews[accessor.bufferView], width = WIDTH[accessor.type];
      if (accessor.componentType !== FLOAT || (view.byteStride ?? width * 4) !== width * 4) throw new Error(`${name}: ${attribute} is not plain floats`);
      const start = binary + (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0), count = accessor.count * width;
      const at = i => start + i * 4;
      let most = 1;
      if (attribute === 'POSITION') { most = 0; for (let i = 0; i < count; i++) most = Math.max(most, Math.abs(file.readFloatLE(at(i)))); }
      const grid = 2 ** (bits - Math.ceil(Math.log2(most)));
      for (let i = 0; i < count; i++) file.writeFloatLE(Math.round(file.readFloatLE(at(i)) * grid) / grid + 0, at(i));
    }
  }
  fs.writeFileSync(`${FROM}/${name}`, file);
  console.log(name, 'rounded');
}
