/* blissolic.xyz: his Minecraft character in real 3D, no library.

   Built from the actual skin and cape textures (assets/skin.png, cape.png; IGN
   Blisssolic, slim arms). Every texel becomes a flat-coloured quad, and the
   skin's outer layer is extruded into small blocks, which is what gives the hair
   its depth. One shadow-casting key light, one rim light so the black hair
   separates from the black page.

   Skin changed? Replace the two PNGs, nothing else.

   const f = new Figure(canvas, { centerY, span, pitch })
   f.yaw = radians    eased towards; 0 faces the viewer
   f.look(x, y)       head follows, -1..1 */

(() => {
  "use strict";

  const TAU = Math.PI * 2;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");

  /* ---------- matrices (column-major) ---------- */
  const mul = (a, b) => {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
    return o;
  };
  const move = (x, y, z) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
  const rotX = (a) => { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]); };
  const rotY = (a) => { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]); };
  const rotZ = (a) => { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); };
  const chain = (...m) => m.reduce(mul);
  const about = (x, y, z, ...m) => chain(move(x, y, z), ...m, move(-x, -y, -z));
  const persp = (fov, asp, n, f) => { const t = 1 / Math.tan(fov / 2); return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]); };
  const ortho = (s, n, f) => new Float32Array([1 / s, 0, 0, 0, 0, 1 / s, 0, 0, 0, 0, 2 / (n - f), 0, 0, 0, (f + n) / (n - f), 1]);
  const lookAt = (e, t) => {
    let z = [e[0] - t[0], e[1] - t[1], e[2] - t[2]]; let l = Math.hypot(...z); z = z.map((v) => v / l);
    let x = [z[2], 0, -z[0]]; l = Math.hypot(...x); x = x.map((v) => v / l);
    const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
    const d = (a) => -(a[0] * e[0] + a[1] * e[1] + a[2] * e[2]);
    return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, d(x), d(y), d(z), 1]);
  };

  /* ---------- geometry ---------- */
  const BODY = 0, HEAD = 1, ARM_R = 2, ARM_L = 3, LEG_R = 4, LEG_L = 5, CAPE = 6;

  // part, centre, size, base uv, outer-layer uv, outer-layer thickness
  const BOXES = [
    [HEAD, [0, 28, 0], [8, 8, 8], [0, 0], [32, 0], 0.55],
    [BODY, [0, 18, 0], [8, 12, 4], [16, 16], [16, 32], 0.3],
    [ARM_R, [-5.5, 18, 0], [3, 12, 4], [40, 16], [40, 32], 0.3],
    [ARM_L, [5.5, 18, 0], [3, 12, 4], [32, 48], [48, 48], 0.3],
    [LEG_R, [-2, 6, 0], [4, 12, 4], [0, 16], [0, 32], 0.25],
    [LEG_L, [2, 6, 0], [4, 12, 4], [16, 48], [0, 48], 0.25],
  ];

  // each face: texture origin, columns, rows, and where texel (i, j) sits.
  // o = corner, a = direction of i, b = direction of j, n = outward
  function faces(u, v, w, h, d) {
    const x = w / 2, y = h / 2, z = d / 2;
    return [
      { t: [u + d, v + d], c: w, r: h, o: [-x, y, z], a: [1, 0, 0], b: [0, -1, 0], n: [0, 0, 1] },
      { t: [u + 2 * d + w, v + d], c: w, r: h, o: [x, y, -z], a: [-1, 0, 0], b: [0, -1, 0], n: [0, 0, -1] },
      { t: [u, v + d], c: d, r: h, o: [-x, y, -z], a: [0, 0, 1], b: [0, -1, 0], n: [-1, 0, 0] },
      { t: [u + d + w, v + d], c: d, r: h, o: [x, y, z], a: [0, 0, -1], b: [0, -1, 0], n: [1, 0, 0] },
      { t: [u + d, v], c: w, r: d, o: [-x, y, -z], a: [1, 0, 0], b: [0, 0, 1], n: [0, 1, 0] },
      { t: [u + d + w, v], c: w, r: d, o: [-x, -y, -z], a: [1, 0, 0], b: [0, 0, 1], n: [0, -1, 0] },
    ];
  }

  const add = (p, q, k) => [p[0] + q[0] * k, p[1] + q[1] * k, p[2] + q[2] * k];
  const neg = (p) => [-p[0], -p[1], -p[2]];

  function build(skin, cape) {
    const out = [];
    const quad = (p0, p1, p2, p3, n, rgb, part) => {
      for (const p of [p0, p1, p2, p0, p2, p3]) out.push(p[0], p[1], p[2], n[0], n[1], n[2], rgb[0], rgb[1], rgb[2], part);
    };
    const texel = (img, x, y) => {
      const i = (y * img.width + x) * 4, d = img.data;
      return d[i + 3] < 128 ? null : [d[i] / 255, d[i + 1] / 255, d[i + 2] / 255];
    };
    const flat = (img, f, c, part) => {
      for (let j = 0; j < f.r; j++) for (let i = 0; i < f.c; i++) {
        const rgb = texel(img, f.t[0] + i, f.t[1] + j);
        if (!rgb) continue;
        const p = add(add(add(f.o, f.a, i), f.b, j), c, 1);
        quad(p, add(p, f.a, 1), add(add(p, f.a, 1), f.b, 1), add(p, f.b, 1), f.n, rgb, part);
      }
    };
    const raised = (img, f, c, part, e) => {
      // the cells stretch slightly so the raised layer still meets at the corners
      const sa = (f.c + 2 * e) / f.c, sb = (f.r + 2 * e) / f.r;
      const o = add(add(add(f.o, f.a, -e), f.b, -e), c, 1);
      const on = (i, j) => i >= 0 && j >= 0 && i < f.c && j < f.r && texel(img, f.t[0] + i, f.t[1] + j);
      for (let j = 0; j < f.r; j++) for (let i = 0; i < f.c; i++) {
        const rgb = on(i, j);
        if (!rgb) continue;
        const p = add(add(o, f.a, i * sa), f.b, j * sb);
        const q = add(p, f.a, sa), r = add(q, f.b, sb), s = add(p, f.b, sb);
        const up = (v) => add(v, f.n, e);
        quad(up(p), up(q), up(r), up(s), f.n, rgb, part);
        if (!on(i, j - 1)) quad(p, q, up(q), up(p), neg(f.b), rgb, part);
        if (!on(i, j + 1)) quad(s, r, up(r), up(s), f.b, rgb, part);
        if (!on(i - 1, j)) quad(p, s, up(s), up(p), neg(f.a), rgb, part);
        if (!on(i + 1, j)) quad(q, r, up(r), up(q), f.a, rgb, part);
      }
    };
    for (const [part, c, [w, h, d], uv, over, e] of BOXES) {
      faces(uv[0], uv[1], w, h, d).forEach((f) => flat(skin, f, c, part));
      faces(over[0], over[1], w, h, d).forEach((f) => raised(skin, f, c, part, e));
    }
    // hangs from its own origin, design side towards +z; the pose turns it round
    faces(0, 0, 10, 16, 1).forEach((f) => flat(cape, f, [0, -8, 0.5], CAPE));
    return new Float32Array(out);
  }

  /* ---------- shaders ---------- */
  const VS = `#version 300 es
  layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec3 c; layout(location=3) in float k;
  uniform mat4 parts[7]; uniform mat4 world, vp, lvp;
  out vec3 vn, vc, vw; out vec4 vl;
  void main(){
    mat4 m = world * parts[int(k)];
    vec4 w = m * vec4(p, 1.); vw = w.xyz; vn = mat3(m) * n; vc = c;
    vl = lvp * vec4(w.xyz + normalize(vn) * .12, 1.);
    gl_Position = vp * w;
  }`;
  const FS = `#version 300 es
  precision highp float; precision highp sampler2DShadow;
  in vec3 vn, vc, vw; in vec4 vl; out vec4 o;
  uniform sampler2DShadow sh; uniform vec3 key, rim, eye;
  void main(){
    vec3 n = normalize(vn), v = normalize(eye - vw);
    vec3 s = vl.xyz / vl.w * .5 + .5; float lit = 0.;
    for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++) lit += texture(sh, vec3(s.xy + vec2(x,y)*1.6/1024., s.z - .0012));
    lit /= 9.;
    vec3 a = pow(vc, vec3(2.2));
    float d = max(dot(n, key), 0.) * lit;
    float sky = .5 + .5 * n.y;
    float r = max(dot(n, rim), 0.);
    vec3 col = a * (.42 + .30 * sky + 1.05 * d + .8 * r);
    col += vec3(.011,.0115,.013) * r + vec3(.0025) * d;          // dark hair still catches light
    col += vec3(.006) * pow(max(dot(n, normalize(key + v)), 0.), 24.) * lit;
    o = vec4(pow(min(col, 1.), vec3(1./2.2)), 1.);
  }`;
  const DVS = `#version 300 es
  layout(location=0) in vec3 p; layout(location=3) in float k; uniform mat4 parts[7]; uniform mat4 world, lvp;
  void main(){ gl_Position = lvp * world * parts[int(k)] * vec4(p, 1.); }`;
  const DFS = `#version 300 es
  precision mediump float; void main(){}`;

  const unit = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
  const KEY = unit([-0.55, 0.75, 0.85]);
  const RIM = unit([0.8, 0.35, -0.5]);
  const SHADOW = 1024;

  let texels = null; // both textures, read once and shared by every Figure
  function load() {
    const read = (src) => new Promise((ok, no) => {
      const im = new Image();
      im.onload = () => {
        const c = document.createElement("canvas");
        c.width = im.width; c.height = im.height;
        const x = c.getContext("2d", { willReadFrequently: true });
        x.drawImage(im, 0, 0);
        ok(x.getImageData(0, 0, im.width, im.height));
      };
      im.onerror = no;
      im.src = src;
    });
    return (texels ||= Promise.all([read("assets/skin.png"), read("assets/cape.png")]));
  }

  class Figure {
    constructor(canvas, opt = {}) {
      this.canvas = canvas;
      this.opt = { centerY: 20, span: 28, pitch: 0.04, ...opt };
      this.yaw = this.shown = opt.yaw || 0;
      this.speed = 0;
      this.head = { x: 0, y: 0, tx: 0, ty: 0 };
      this.visible = false;
      this.ready = this.start();
    }

    async start() {
      const gl = this.canvas.getContext("webgl2", { alpha: true, antialias: true, premultipliedAlpha: true });
      if (!gl) throw new Error("no webgl2");
      this.gl = gl;
      const [skin, cape] = await load();
      const mesh = build(skin, cape);
      this.count = mesh.length / 10;

      const program = (vs, fs) => {
        const p = gl.createProgram();
        [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(([t, src]) => {
          const s = gl.createShader(t);
          gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s);
        });
        gl.linkProgram(p);
        if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || "shader");
        const at = {};
        return { p, u: (n) => (at[n] ??= gl.getUniformLocation(p, n)) };
      };
      this.main = program(VS, FS);
      this.depth = program(DVS, DFS);

      gl.bindVertexArray(gl.createVertexArray());
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.STATIC_DRAW);
      [[0, 3, 0], [1, 3, 12], [2, 3, 24], [3, 1, 36]].forEach(([i, n, off]) => {
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i, n, gl.FLOAT, false, 40, off);
      });

      this.map = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, this.map);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SHADOW, SHADOW);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
      this.fbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.map, 0);
      gl.enable(gl.DEPTH_TEST);

      this.canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); this.dead = true; this.canvas.dispatchEvent(new Event("figure:lost")); });

      new ResizeObserver(() => { this.size(); this.draw(performance.now()); }).observe(this.canvas);
      new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; this.wake(); }).observe(this.canvas);
      document.addEventListener("visibilitychange", () => this.wake());
      this.size();
      this.draw(performance.now());
    }

    size() {
      const k = Math.min(devicePixelRatio || 1, this.cap || 2);
      this.canvas.width = Math.max(1, Math.round(this.canvas.clientWidth * k));
      this.canvas.height = Math.max(1, Math.round(this.canvas.clientHeight * k));
    }

    look(x, y) { this.head.tx = x; this.head.ty = y; if (reduce.matches) this.wake(); }

    set(yaw) { this.yaw = yaw; if (reduce.matches) this.wake(); }

    // draws only while on screen; with reduced motion, only when something changed
    wake() {
      if (this.raf || !this.visible || document.hidden || this.dead || !this.gl) return;
      this.last = 0;
      const step = (now) => {
        this.raf = 0;
        if (!this.visible || document.hidden || this.dead) return;
        this.pace(now);
        this.draw(now);
        if (!reduce.matches) this.raf = requestAnimationFrame(step);
      };
      this.raf = requestAnimationFrame(step);
    }

    // a machine that cannot hold about 40fps gets a lower resolution, once
    pace(now) {
      if (this.cap || !this.last) return;
      this.slow = (this.slow ?? 16) * 0.95 + Math.min(now - this.last, 100) * 0.05;
      this.frames = (this.frames || 0) + 1;
      if (this.frames > 90 && this.slow > 25) { this.cap = 1; this.size(); }
    }

    draw(now) {
      const { gl, opt, head } = this;
      if (this.dead || !this.main) return;
      const still = reduce.matches;
      const dt = Math.min((now - (this.last || now)) / 1000, 0.05);
      this.last = now;
      const t = still ? 0 : now / 1000;

      if (still) { this.shown = this.yaw; head.x = head.y = 0; this.speed = 0; }
      else {
        const before = this.shown;
        this.shown += (this.yaw - this.shown) * (1 - Math.exp(-dt * (this.ease || 5)));
        const v = dt ? (this.shown - before) / dt : 0;
        this.speed += (v - this.speed) * (1 - Math.exp(-dt * 5));
        const k = 1 - Math.exp(-dt * 6);
        head.x += (head.tx - head.x) * k;
        head.y += (head.ty - head.y) * k;
      }

      // the head tracks the visitor only while he is facing them
      const facing = Math.max(0, Math.cos(this.shown));
      const breathe = Math.sin(t * 1.5);
      const sway = Math.min(Math.abs(this.speed) * 0.16, 0.5); // the cape lifts as he turns
      const arm = 0.045 + breathe * 0.012;
      const turn = Math.atan2(Math.sin(this.shown), Math.cos(this.shown)); // -PI..PI however often he has spun
      const neck = (-turn * 0.45 * facing) + head.x * 0.42 * facing;

      const parts = new Float32Array(16 * 7);
      [
        move(0, breathe * 0.05, 0),
        about(0, 24, 0, move(0, breathe * 0.08, 0), rotY(neck), rotX(head.y * 0.22 * facing)),
        about(-5, 22, 0, rotZ(-arm), rotX(0.05 + breathe * 0.015)),
        about(5, 22, 0, rotZ(arm), rotX(-0.05 - breathe * 0.015)),
        about(-2, 12, 0, rotX(-0.03)),
        about(2, 12, 0, rotX(0.03)),
        chain(move(0, 24 + breathe * 0.05, -2.35), rotX(0.13 + Math.sin(t * 1.1) * 0.022 + sway), rotY(Math.PI)),
      ].forEach((m, i) => parts.set(m, i * 16));

      const world = rotY(this.shown);
      const fov = 0.36, dist = opt.span / 2 / Math.tan(fov / 2);
      const eye = [0, opt.centerY + Math.sin(opt.pitch) * dist, Math.cos(opt.pitch) * dist];
      const vp = mul(persp(fov, this.canvas.width / this.canvas.height, 10, 400), lookAt(eye, [0, opt.centerY, 0]));
      const lvp = mul(ortho(21, 1, 120), lookAt([KEY[0] * 60, 17 + KEY[1] * 60, KEY[2] * 60], [0, 17, 0]));

      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
      gl.viewport(0, 0, SHADOW, SHADOW);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(this.depth.p);
      gl.uniformMatrix4fv(this.depth.u("parts"), false, parts);
      gl.uniformMatrix4fv(this.depth.u("world"), false, world);
      gl.uniformMatrix4fv(this.depth.u("lvp"), false, lvp);
      gl.drawArrays(gl.TRIANGLES, 0, this.count);

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(this.main.p);
      const u = this.main.u;
      gl.uniformMatrix4fv(u("parts"), false, parts);
      gl.uniformMatrix4fv(u("world"), false, world);
      gl.uniformMatrix4fv(u("vp"), false, vp);
      gl.uniformMatrix4fv(u("lvp"), false, lvp);
      gl.uniform3fv(u("key"), KEY);
      gl.uniform3fv(u("rim"), RIM);
      gl.uniform3fv(u("eye"), eye);
      gl.drawArrays(gl.TRIANGLES, 0, this.count);
    }
  }

  window.Figure = Figure;
  window.Figure.TAU = TAU;
})();
