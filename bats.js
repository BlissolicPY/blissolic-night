/* The bats: a flock crosses the moon as the page opens, a few drift down behind
   the page afterwards, and a small group crosses the moon again now and then.

   Same silhouette as the old site, drawn as vector shapes on one canvas so they
   are sharp at any size. Solid shapes: a quiet dark grey against the night, black
   exactly where they pass the moon. Only the boxes around the bats are cleared each frame. The canvas sits
   behind his character and behind all text. */
(() => {
  "use strict";
  const canvas = document.getElementById("bats");
  if (!canvas || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const ctx = canvas.getContext("2d");

  // drawn on a 64 x 32 grid with the body at 32,16
  const LEFT = new Path2D("M32 16c-4-7-9-11-15-12-3 0-5 2-8 1 2 3 1 6-2 8 4 0 6 2 7 5 3-3 7-3 11-1 3 1 5 1 7-1z");
  const RIGHT = new Path2D("M32 16c4-7 9-11 15-12 3 0 5 2 8 1-2 3-1 6 2 8-4 0-6 2-7 5-3-3-7-3-11-1-3 1-5 1-7-1z");
  const BODY = new Path2D("M32 9c1.6 0 2.8 1.2 3.2 2.8l1.4-1.6.2 2.4 1.8-.8-1 2.4c.8 2.6-.2 5.4-2.4 7.2L32 24l-3.2-2.6c-2.2-1.8-3.2-4.6-2.4-7.2l-1-2.4 1.8.8.2-2.4 1.4 1.6C29.2 10.2 30.4 9 32 9z");
  const moon = document.querySelector(".hero__moon");

  const rand = (a, b) => a + Math.random() * (b - a);
  let W = 0, H = 0, dpr = 1, bats = [], last = 0, frame = 0, slow = 0, light = false;
  const inHero = () => scrollY < H * 0.45;
  const small = () => W < 700;

  // nearer bats catch a little more light
  const tone = (s) => { const v = Math.round(29 + Math.min(s, 90) * 0.2); return `rgb(${v}, ${v}, ${v + 3})`; };

  // repaint whatever lies over the moon in black
  function shade() {
    const m = moon.getBoundingClientRect();
    if (m.bottom <= 0) return;
    ctx.save();
    ctx.globalCompositeOperation = "source-atop";
    ctx.globalAlpha = +getComputedStyle(moon).opacity;
    ctx.fillStyle = "#0A0A0B";
    ctx.beginPath(); ctx.arc(m.left + m.width / 2, m.top + m.height / 2, m.width / 2, 0, 7); ctx.fill();
    ctx.restore();
  }

  function size() {
    W = innerWidth; H = canvas.clientHeight || innerHeight;
    dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  }

  function add(b) {
    bats.push(Object.assign({
      age: 0, wait: 0, tone: tone(b.size), phase: rand(0, 6.28), sway: rand(0, 6.28),
      swayBy: b.size * rand(0.15, 0.4), swayRate: rand(0.7, 1.3), flap: 15 - Math.min(b.size, 100) * 0.07,
    }, b));
  }

  // left to right, rising across the moon; the bigger ones are nearer and faster
  function flock(n, wait) {
    const k = small() ? 0.62 : 1;
    for (let i = 0; i < n; i++) {
      const near = Math.random() ** 1.8, s = (24 + near * 66) * k;
      add({ kind: "flock", size: s, x: -s, y: H * (0.18 + 0.5 * (i + rand(0.2, 0.8)) / n), vx: (W + 2 * s) / (4.6 - near * 1.5), vy: -H * rand(0.015, 0.07), wait: wait + ((i * 0.618) % 1) * 1.7 + rand(0, 0.1) });   // evenly spread, so they never clump
    }
  }

  function drifter(wait) {
    const s = rand(24, 54) * (small() ? 0.7 : 1), dir = Math.random() < 0.5 ? -1 : 1;
    add({ kind: "drift", size: s, x: rand(0.03, 0.97) * W, y: -s, vx: dir * rand(8, 34), vy: rand(38, 68), wait });
  }

  function wing(path, side, up) {
    ctx.save();
    ctx.translate(32, 16);
    ctx.rotate(side * up * 0.42);
    ctx.scale(1 - 0.2 * Math.abs(up), 1 - 0.12 * up);
    ctx.translate(-32, -16);
    ctx.fill(path);
    ctx.restore();
  }

  function draw(b) {
    const s = b.size / 50, y = b.y + Math.sin(b.sway + b.age * b.swayRate) * b.swayBy;
    ctx.save();
    ctx.translate(b.x, y);
    ctx.rotate(Math.max(-0.22, Math.min(0.22, b.vx / 1600)) + Math.sin(b.sway + b.age * b.swayRate) * 0.06);
    ctx.scale(s, s);
    ctx.translate(-32, -16);
    ctx.fillStyle = b.tone;
    // beat, then glide: the flap eases off for part of every few seconds
    const effort = b.kind === "flock" ? 1 : 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(b.sway + b.age * 1.1));
    const up = Math.sin(b.phase) * effort;
    wing(LEFT, 1, up); wing(RIGHT, -1, up);
    ctx.fill(BODY);
    ctx.restore();
    const r = b.size * 0.85 + 4;
    b.box = [b.x - r, y - r, r * 2, r * 2];
  }

  function tick(now) {
    frame = requestAnimationFrame(tick);
    const raw = (now - last) / 1000, dt = Math.min(raw, 0.05);
    last = now;
    // a machine that cannot keep up gets half the bats, once
    if (!light) { slow = raw > 0.03 && raw < 0.5 ? slow + 1 : Math.max(0, slow - 0.5); if (slow > 45) light = true; }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (const b of bats) if (b.box) ctx.clearRect(...b.box);
    bats = bats.filter((b) => b.y < H + b.size * 1.5 && b.x < W + b.size * 1.5 && b.x > -b.size * 1.5);
    for (const b of bats) {
      if (b.wait > 0) { b.wait -= dt; continue; }
      b.age += dt; b.phase += b.flap * dt; b.x += b.vx * dt; b.y += b.vy * dt;
      draw(b);
    }
    shade();

    const want = (small() ? 5 : 9) >> (light ? 1 : 0);
    if (bats.filter((b) => b.kind === "drift").length < want) drifter(rand(0.3, 2.5));
    again -= dt;
    if (again <= 0) { again = rand(13, 19); if (inHero()) flock(light ? 3 : small() ? 4 : 6, 0); }
  }

  let again = 15;
  const run = () => { cancelAnimationFrame(frame); last = performance.now(); frame = requestAnimationFrame(tick); };
  document.addEventListener("visibilitychange", () => (document.hidden ? cancelAnimationFrame(frame) : run()));
  addEventListener("resize", () => { if (innerWidth !== W || canvas.clientHeight !== H) size(); });

  size();
  window.nightReady.then(() => { if (inHero()) flock(small() ? 13 : 24, 0.8); });
  for (let i = 0; i < (small() ? 4 : 8); i++) drifter(rand(3, 13));
  run();
})();
