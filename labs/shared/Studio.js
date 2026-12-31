import {
  BackSide, BoxGeometry, Color, CustomBlending, DirectionalLight, FloatType, HalfFloatType, LinearFilter, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, NoBlending, OneFactor,
  OrthographicCamera, PCFShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Raycaster, Scene, ShaderChunk, ShaderMaterial, Vector2, WebGLRenderer, WebGLRenderTarget,
} from 'three';
import { LITE, pixelRatio } from '../../src/lib/device.js';

/**
 * Where every lab piece is shown: its light, its camera, and its picture, drawn once (`draw`) or, for a film, many times
 * over with the lights and the shutter spread, and averaged (`film`). A piece extends this: it puts itself in `root`, sets
 * `pose(t, now)`, and ends its constructor with `finish()` and `resize()`.
 */
export const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

/**
 * The shadow on the wall, as soft live as in the photographs, where the lights are really spread: many more places in the shadow
 * are looked up, over as wide a ring as the lamp would blur it, `far` behind (in widths of the shadow's map). The overhead light is far the larger.
 */
export const soften = (shader, far) => shader
  .replace('#include <shadowmap_pars_fragment>', `#include <shadowmap_pars_fragment>
    #if defined( USE_SHADOWMAP ) && defined( SHADOWMAP_TYPE_PCF )
      float softShadow( sampler2DShadow map, float wide, float bias, vec4 at ) {
        float lit = 0., turn = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;
        for ( int i = 0; i < ${LITE ? 16 : 28}; i ++ ) {
          vec2 p = at.xy + vogelDiskSample( i, ${LITE ? 16 : 28}, turn ) * wide;
          lit += any( lessThan( p, vec2( 0. ) ) ) || any( greaterThan( p, vec2( 1. ) ) ) ? 1. : texture( map, vec3( p, at.z + bias ) );
        }
        return lit / ${LITE ? 16 : 28}.;
      }
    #endif`)
  .replace('#include <lights_fragment_begin>', ShaderChunk.lights_fragment_begin.replace(/getShadow\( directionalShadowMap\[ i \].*?vDirectionalShadowCoord\[ i \] \)/, `softShadow( directionalShadowMap[ i ], UNROLLED_LOOP_INDEX == 0 ? ${(far * .24).toFixed(4)} : ${(far * .6).toFixed(4)}, directionalLightShadow.shadowBias, vDirectionalShadowCoord[ i ] )`));

export class Studio {
  /**
   * `clear`: nothing behind it, for a page that has something of its own there. `fit(aspect)`: how it is framed: [wide, tall, x, y].
   * `wall`: the seamless paper it is shown on: { colour (a token), z (how far behind it) }.
   * `on`: the bench of a piece before it: its canvas and what goes with that, which outlives them all (the lab's page has one canvas).
   */
  constructor(el, { clear = false, fit, on, wall } = {}) {
    Object.assign(this, { el, clear, fit, on, wall });
    this.renderer = on?.renderer ?? new WebGLRenderer({ canvas: el, antialias: false, alpha: clear, powerPreference: 'high-performance', preserveDrawingBuffer: import.meta.env.DEV });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.sheets = on?.sheets ?? {};
    this.el = this.renderer.domElement;
    this.colours = { ground: css('--ground'), stone: css('--ground-edge'), rule: css('--rule'), ink: css('--ink'), paper: css('--book-paper'), plum: css('--book-spine'), board: css('--book-board'), wine: css('--accent'), rose: '#dba8b9', night: css('--figure-shade'), figure: css('--figure'), ribbon: css('--ribbon') };
    this.scene = new Scene();
    this.camera = new PerspectiveCamera(17, 1, 5, 80);
    this.lean = new Vector2();
    this.light();
  }

  get shot() { return this.sheets.shot; }
  get sum() { return this.sheets.sum; }

  /** A studio: one large soft light over the left shoulder, a strip on the right, a low one, dark between them. */
  light() {
    const room = new Scene(), lamp = (w, h, x, y, z, power, tint = '#fff') => {
      const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(tint).multiplyScalar(power), side: 2 }));
      m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m);
    };
    room.add(new Mesh(new BoxGeometry(40, 40, 40), new MeshBasicMaterial({ color: new Color(this.colours.stone).multiplyScalar(.42), side: BackSide })));
    lamp(13, 9, -7, 11, 9, 5.5);
    lamp(3, 14, 13, 2, 5, 3.6);
    lamp(16, 3, 0, -11, 7, 1.1);
    lamp(4, 10, -14, 0, 0, 2.2);
    // (What the fronts face: brighter above, falling away below, or metal has nothing to show.)
    lamp(13, 7, 5, 6, 16, 2.3); lamp(9, 5, 9, -3, 15, 1.2);
    this.scene.environmentIntensity = .8;
    if (this.on) this.scene.environment = this.on.environment;
    else {
      const pmrem = new PMREMGenerator(this.renderer);
      this.scene.environment = pmrem.fromScene(room, .025, .1, 100).texture;
      pmrem.dispose();
    }
    const lit = (power, size) => {
      const l = new DirectionalLight('#fff', power), c = l.shadow.camera;
      l.castShadow = true; l.shadow.mapSize.setScalar(size); l.shadow.radius = 4; l.shadow.normalBias = .025; l.shadow.bias = -.0004;
      Object.assign(c, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 40 });
      this.scene.add(l);
      return l;
    };
    this.key = lit(1.9, LITE ? 1024 : 2048);
    this.sky = lit(.75, 1024);
    this.aim();
    if (!this.wall) return;
    const paper = new Mesh(new PlaneGeometry(80, 60), new MeshPhysicalMaterial({ color: css(this.wall.colour), roughness: .95, envMapIntensity: .55 }));
    paper.material.onBeforeCompile = shader => { shader.fragmentShader = soften(shader.fragmentShader, -this.wall.z / 18); };
    paper.position.z = this.wall.z; paper.receiveShadow = true;
    this.scene.add(paper);
    this.paper = paper;
    // (Its shadow falls a long way off.)
    for (const l of [this.key, this.sky]) { Object.assign(l.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, far: 60 }); l.shadow.camera.updateProjectionMatrix(); }
  }

  /** The lights where they stand, or each moved a little (0..1, 0..1) within its own softness. */
  aim(a = .5, b = .5, c = .5, d = .5) {
    this.key.position.set(-6 + (a - .5) * 5, 10 + (b - .5) * 4, 11 + (a - b) * 2.5);
    if (c === .5 && d === .5) this.sky.position.set(3, 5, 14);
    else { const r = Math.sqrt(c), q = d * Math.PI * 2; this.sky.position.set(Math.cos(q) * r * 13, Math.sin(q) * r * 13 + 2, 3 + 12 * Math.sqrt(1 - c)); }
  }

  /** The picture is gathered in linear light, then toned and laid on the page's own ground. */
  finish() {
    const quad = m => { const s = new Scene(); s.add(new Mesh(new PlaneGeometry(2, 2), m)); return s; };
    this.flat = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const vertexShader = 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0., 1.); }';
    this.adding = new ShaderMaterial({ uniforms: { map: { value: null }, share: { value: 1 } }, vertexShader, fragmentShader: 'uniform sampler2D map; uniform float share; varying vec2 at; void main() { gl_FragColor = min(texture2D(map, at), vec4(12.)) * share; }', depthTest: false, depthWrite: false, transparent: true, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneFactor });
    this.toning = new ShaderMaterial({
      uniforms: { map: { value: null }, ground: { value: new Color(this.colours.ground) }, low: { value: new Color(this.colours.stone) }, shape: { value: new Vector2(1, 1) } },
      vertexShader, depthTest: false, depthWrite: false, blending: NoBlending,
      fragmentShader: `uniform sampler2D map; uniform vec3 ground, low; uniform vec2 shape; varying vec2 at;
        vec3 tone(vec3 c) { float top = max(c.r, max(c.g, c.b)), start = .72; if (top < start) return c; float d = 1. - start, now = 1. - d * d / (top + d - start); c *= now / top; return mix(c, vec3(now), 1. - 1. / (.15 * (top - now) + 1.)); }
        void main() {
          vec4 c = texture2D(map, at);
          float far = length((at - vec2(.45, .56)) * shape);
          vec3 wall = mix(ground, low, smoothstep(.25, 1.15, far) * .75);
          float solid = clamp(c.a, 0., 1.);
          gl_FragColor = ${this.clear ? 'vec4(tone(c.rgb / max(solid, .001)), 1.)' : 'vec4(tone(c.rgb) + wall * (1. - solid), 1.)'};
          #include <colorspace_fragment>
          gl_FragColor.rgb += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 255.;
          ${this.clear ? 'gl_FragColor *= solid;' : ''}
        }`,
    });
    this.addScene = quad(this.adding);
    this.toneScene = quad(this.toning);
    this.renderer.setClearColor(0, 0);
  }

  /** What the next piece is made on. */
  get bench() { return { renderer: this.renderer, sheets: this.sheets, environment: this.scene.environment }; }

  /** Off the graphics card, all but the bench. */
  dispose() {
    this.scene.traverse(o => {
      o.geometry?.dispose();
      for (const m of [o.material ?? []].flat()) { Object.values(m).forEach(v => { if (v?.isTexture) v.dispose(); }); m.dispose(); }
      o.shadow?.dispose();
      o.skeleton?.dispose();
    });
    this.adding.dispose(); this.toning.dispose();
  }

  resize(w = innerWidth, h = innerHeight, ratio = pixelRatio()) {
    const { renderer, camera } = this;
    this.frame = [w, h];
    // (Not set again to what it is: that would blank it.)
    if (this.sheets.size !== `${w} ${h} ${ratio}`) {
      renderer.setPixelRatio(ratio);
      renderer.setSize(w, h, false);
      this.sheets.size = `${w} ${h} ${ratio}`;
    }
    camera.aspect = w / h;
    // As wide as the screen allows, and never taller than leaves room around it.
    // (Clear of the frame's words: beside it on a wide screen, under it on any other.)
    const { aspect } = camera, square = aspect > .62 && aspect < 1.5, [wide, tall, x, y] = this.fit?.(aspect) ?? [7.75, square ? 12.2 : 9.3, -.38, square ? -.4 : aspect < 1 ? -.55 : .5], half = Math.tan(camera.fov / 2 * Math.PI / 180);
    this.far = Math.max(wide / aspect, tall) / 2 / half;
    camera.position.set(x, y, this.far);
    camera.near = this.far - 12; camera.far = this.far + 40;
    camera.updateProjectionMatrix();
    const W = Math.round(w * ratio), H = Math.round(h * ratio);
    if (this.sheets.of !== `${W} ${H}`) {
      this.shot?.dispose(); this.sum?.dispose();
      Object.assign(this.sheets, {
        of: `${W} ${H}`,
        shot: new WebGLRenderTarget(W, H, { type: HalfFloatType, samples: 4 }),
        // (An iPhone cannot smooth or add up full floats: there it would come out black.)
        sum: new WebGLRenderTarget(W, H, { type: !LITE && ['EXT_color_buffer_float', 'EXT_float_blend', 'OES_texture_float_linear'].every(x => renderer.extensions.has(x)) ? FloatType : HalfFloatType, depthBuffer: false, minFilter: LinearFilter }),
      });
    }
    this.toning.uniforms.shape.value.set(w / Math.max(w, h), h / Math.max(w, h));
  }

  draw(t, now) {
    const { renderer } = this;
    this.pose(t, now);
    renderer.setRenderTarget(this.shot);
    renderer.render(this.scene, this.camera);
    renderer.setRenderTarget(null);
    this.toning.uniforms.map.value = this.shot.texture;
    renderer.render(this.toneScene, this.flat);
  }

  film(t, shutter = 1 / 60, times = 32) {
    const { renderer, camera } = this, size = renderer.getDrawingBufferSize(new Vector2());
    const spread = (i, base) => { let f = 1, r = 0; for (i += 1; i > 0; i = Math.floor(i / base)) { f /= base; r += f * (i % base); } return r; };
    renderer.setRenderTarget(this.sum);
    renderer.clear();
    renderer.autoClear = false;
    this.adding.uniforms.share.value = 1 / times;
    for (let i = 0; i < times; i++) {
      this.pose(t + (i / times - .5) * shutter, 0, t);
      this.aim(spread(i, 2), spread(i, 3), spread(i, 5), spread(i, 7));
      camera.setViewOffset(size.x, size.y, spread(i, 3) - .5, spread(i, 2) - .5, size.x, size.y);
      renderer.setRenderTarget(this.shot);
      renderer.clear();
      renderer.render(this.scene, camera);
      this.adding.uniforms.map.value = this.shot.texture;
      renderer.setRenderTarget(this.sum);
      renderer.render(this.addScene, this.flat);
    }
    camera.clearViewOffset();
    renderer.autoClear = true;
    renderer.setRenderTarget(null);
    this.toning.uniforms.map.value = this.sum.texture;
    renderer.render(this.toneScene, this.flat);
  }

  /** From the eye through a place on the screen. */
  ray(x, y) {
    const ray = new Raycaster(), r = this.el.getBoundingClientRect();
    ray.setFromCamera(new Vector2((x - r.left) / r.width * 2 - 1, 1 - (y - r.top) / r.height * 2), this.camera);
    return ray;
  }
}
