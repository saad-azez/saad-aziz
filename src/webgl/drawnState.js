/**
 * Whether anything that would be drawn has changed since the last frame.
 *
 * The stage's steps say "draw" whenever their section is on the screen, whether or not anything in it moved: sixty
 * whole draws a second of a still picture, which on a phone is heat, and then a slower phone. So before each draw
 * everything it is made from (where each visible object stands, its material's values, its geometry's and pictures'
 * versions) is read into one list of numbers and compared with the last: the same, and the canvas already shows it.
 *
 * Reading it costs a fraction of what one draw does. What it cannot see (a render target drawn again) the caller
 * says itself, by drawing without asking.
 */
export default class DrawnState {
  constructor() {
    this.values = new Float32Array(4096);
    this.length = 0;
  }

  /** Read `scenes` (each an Object3D, or nothing) and `extras` (numbers) in; true if any of it differs from the last time. */
  changed(scenes, extras) {
    this.at = 0;
    this.differs = false;
    for (const value of extras) this.put(value);
    for (const scene of scenes) if (scene) this.object(scene);
    if (this.at !== this.length) { this.length = this.at; this.differs = true; }
    return this.differs;
  }

  put(value) {
    if (this.at === this.values.length) {
      const more = new Float32Array(this.values.length * 2);
      more.set(this.values);
      this.values = more;
    }
    const was = this.values[this.at];
    this.values[this.at] = value;
    // (Compared as stored, so a value still creeping by less than a float can hold has stopped.)
    if (this.values[this.at] !== was) this.differs = true;
    this.at++;
  }

  list(values) { for (let i = 0; i < values.length; i++) this.put(values[i]); }

  object(object) {
    if (!object.visible) return;
    const { position: p, quaternion: q, scale: s } = object;
    this.put(object.id);
    if (object.matrixAutoUpdate) {
      this.put(p.x); this.put(p.y); this.put(p.z);
      this.put(q.x); this.put(q.y); this.put(q.z); this.put(q.w);
      this.put(s.x); this.put(s.y); this.put(s.z);
    } else this.list(object.matrix.elements);
    if (object.renderOrder) this.put(object.renderOrder);
    if (object.geometry) this.geometry(object.geometry);
    if (Array.isArray(object.material)) for (const material of object.material) this.material(material);
    else if (object.material) this.material(object.material);
    for (const child of object.children) this.object(child);
  }

  geometry(geometry) {
    this.put(geometry.id);
    this.put(geometry.drawRange.start); this.put(geometry.drawRange.count);
    if (geometry.index) this.put(geometry.index.version);
    for (const name in geometry.attributes) this.put(geometry.attributes[name].version ?? geometry.attributes[name].data?.version ?? 0);
  }

  material(material) {
    if (!material.visible) return;
    this.put(material.id); this.put(material.version); this.put(material.opacity);
    this.put(material.polygonOffsetFactor); this.put(material.polygonOffsetUnits);
    if (material.color) this.value(material.color);
    if (material.map) this.value(material.map);
    for (const name in material.uniforms) this.value(material.uniforms[name].value);
  }

  /** One uniform's value: a number, a picture, a colour, vector or matrix, or an array of any of them. */
  value(value) {
    if (typeof value === 'number') this.put(value);
    else if (typeof value === 'boolean') this.put(value ? 1 : 0);
    else if (value == null) this.put(-1);
    else if (value.isTexture) { this.put(value.id); this.put(value.version); }
    else if (value.isColor) { this.put(value.r); this.put(value.g); this.put(value.b); }
    else if (value.elements) this.list(value.elements);
    else if (ArrayBuffer.isView(value)) this.list(value);
    else if (Array.isArray(value)) for (const item of value) this.value(item);
    else if ('x' in value) { this.put(value.x); this.put(value.y); if ('z' in value) this.put(value.z); if ('w' in value) this.put(value.w); }
    // (Something else, a structure of values: never taken as the same.)
    else { this.put(0); this.differs = true; }
  }
}
