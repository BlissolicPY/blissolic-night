/* blissolic.xyz: the character, live numbers, his card, video list, contact form. */

(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

  /* ---------- the character ----------
     Arrives cape first, then turns to face you. After that the scroll position
     turns him, forwards going down and back going up: the cape faces you about
     a third of a screen down.
     Dragging spins him by hand; let go and he settles back. */
  const TAU = Math.PI * 2;
  const FRONT = -0.42;
  const CAPE = Math.PI - 0.5;

  function stage(canvasId, options) {
    const canvas = $(canvasId);
    const fig = new window.Figure(canvas, options);
    const failed = () => { canvas.hidden = true; canvas.nextElementSibling.hidden = false; };
    canvas.addEventListener("figure:lost", failed);
    fig.ready.catch(failed);
    return fig;
  }

  function draggable(el, fig) {
    let x = 0, id = null;
    fig.drag = 0;
    el.addEventListener("pointerdown", (e) => { if (e.button) return; id = e.pointerId; x = e.clientX; el.setPointerCapture(id); });
    el.addEventListener("pointermove", (e) => {
      if (e.pointerId !== id) return;
      fig.drag += (e.clientX - x) * 0.011;
      x = e.clientX;
      pose();
    });
    ["pointerup", "pointercancel"].forEach((t) => el.addEventListener(t, (e) => {
      if (e.pointerId !== id) return;
      id = null;
      // forget whole turns, so he settles the short way round instead of unwinding
      fig.shown -= Math.round(fig.drag / TAU) * TAU;
      fig.drag = 0;
      pose();
    }));
  }

  const hero = $("hero");
  const phone = matchMedia("(max-width: 44rem)");
  const heroView = () => (phone.matches ? { centerY: 17.4, span: 41 } : { centerY: 19.2, span: 37 });
  const a = stage("heroFigure", { ...heroView(), pitch: 0.02, yaw: still ? FRONT : CAPE });
  phone.addEventListener("change", () => Object.assign(a.opt, heroView()));

  let arrived = still;
  draggable($("heroStage"), a);
  a.ease = 2.6; // the arrival is slower than later turns
  a.ready.then(() => setTimeout(() => { arrived = true; pose(); setTimeout(() => { a.ease = 5; }, 1800); }, 350)).catch(() => {});

  function pose() {
    if (arrived) a.set(FRONT + (scrollY / (hero.offsetHeight * 0.62)) * TAU + a.drag);
    // he and the moon scroll slower than the page, so the turn stays in view
    hero.style.setProperty("--lag", still ? "0px" : `${Math.min(scrollY, hero.offsetHeight) * 0.5}px`);
    // the moon dims before it can sit behind the white name, then he follows
    const gone = scrollY / hero.offsetHeight;
    hero.style.setProperty("--moonlight", clamp(1 - gone / 0.36, 0, 1));
    hero.style.setProperty("--figure", clamp((0.62 - gone) / 0.2, 0, 1));
  }

  // nothing shows until every piece is here, then the whole night fades in at once
  const ready = (src) => { const im = new Image(); im.src = src; return im.decode(); };
  window.nightReady = Promise.race([
    Promise.allSettled(["sky.webp?v=1", "moon.webp?v=2", "city.webp?v=1", "fog.webp?v=1", "skin.png"].map((f) => ready(`assets/${f}`))),
    new Promise((go) => setTimeout(go, 6000)),
  ]).then(() => new Promise((go) => requestAnimationFrame(() => requestAnimationFrame(() => { hero.classList.add("is-in"); go(); }))));

  // the night has depth: far things follow the mouse less than near ones
  if (!still && matchMedia("(pointer: fine)").matches) {
    let want = 0, at = 0, run = 0;
    const glide = () => {
      at += (want - at) * 0.06;
      hero.style.setProperty("--mx", at.toFixed(4));
      run = Math.abs(want - at) > 0.002 ? requestAnimationFrame(glide) : 0;
    };
    hero.addEventListener("pointermove", (e) => { want = (e.clientX / innerWidth) * 2 - 1; if (!run) run = requestAnimationFrame(glide); });
  }

  const bar = $("bar");
  function onScroll() {
    bar.classList.toggle("is-solid", scrollY > 2);
    pose();
  }
  addEventListener("scroll", onScroll, { passive: true });
  addEventListener("resize", onScroll);
  addEventListener("pointermove", (e) => {
    if (e.pointerType === "mouse") a.look(clamp((e.clientX / innerWidth) * 2 - 1, -1, 1), clamp((e.clientY / innerHeight) * 2 - 0.8, -1, 1));
  }, { passive: true });
  onScroll();

  /* ---------- his card: press it to turn it over ----------
     The first time it scrolls into view it turns to the stats and back by itself,
     so people know it can. Pressing it stops that. */
  const me = $("me");
  let show = 0;
  function turn(back) {
    me.setAttribute("aria-pressed", String(back));
    $("meFront").setAttribute("aria-hidden", String(back));
    $("meBack").setAttribute("aria-hidden", String(!back));
  }
  me.addEventListener("click", () => {
    clearTimeout(show);
    demo?.disconnect();
    turn(me.getAttribute("aria-pressed") !== "true");
  });
  const demo = still ? null : new IntersectionObserver(([e], io) => {
    clearTimeout(show);
    if (!e.isIntersecting) return;
    show = setTimeout(() => { // still in view after a beat, so not just scrolled past
      io.disconnect();
      turn(true);
      show = setTimeout(() => turn(false), 3400);
    }, 700);
  }, { threshold: 0.6 });
  demo?.observe(me);

  /* ---------- most watched: a deck that deals itself ----------
     Every few seconds the front card is thrown off and goes to the back. It waits
     while the mouse or keyboard is on it, and while it is off screen. Clicking or
     swiping the cards only flips through them; the button is what opens YouTube. */
  const box = $("deckBox"), deck = $("deck"), cap = $("deckCap"), watch = $("deckWatch");
  const cards = [...document.querySelectorAll(".card")];
  const COUNT = cards.length, WAIT = 4500, LIGHT = [1, 0.7, 0.5, 0.35, 0.3, 0.3];
  const hold = { mouse: false, focus: false, away: true };
  const flying = new Set(); // cards mid-throw
  let front = 0, waited = 0, words = 0;

  const depthOf = (i) => (i - front + COUNT) % COUNT;
  function rest(card, depth) {
    card.style.zIndex = COUNT - depth;
    card.style.transform = `translateY(${depth * -6.2}%) scale(${1 - depth * 0.055})`;
    card.style.opacity = depth > 3 ? 0 : 1;
    card.style.filter = depth ? `brightness(${LIGHT[depth]})` : "none";
  }
  function throwOff(card, way) {
    card.style.zIndex = COUNT + 1;
    card.style.transform = `translate(${62 * way}%, 6%) rotate(${7 * way}deg)`;
    card.style.opacity = 0;
    card.style.filter = "none";
  }
  function unseen(card, move) { // change a card without animating it
    card.style.transition = "none";
    move();
    void card.offsetWidth;
    card.style.transition = "";
  }
  const settle = () => cards.forEach((c, i) => { if (!flying.has(c)) rest(c, depthOf(i)); });
  function caption() {
    const { id, title, views } = cards[front].dataset;
    watch.href = `https://www.youtube.com/watch?v=${id}`; // at once, so the button always matches the front card
    const write = () => { cap.children[0].textContent = title; cap.children[1].firstElementChild.textContent = views; cap.classList.remove("is-out"); };
    if (still) return write();
    cap.classList.add("is-out");
    clearTimeout(words);
    words = setTimeout(write, 300);
  }
  function next() {
    const gone = cards[front], to = (front + 1) % COUNT;
    if (flying.has(cards[to])) return;
    waited = 0;
    front = to;
    if (!still) {
      flying.add(gone);
      throwOff(gone, -1);
      setTimeout(() => { flying.delete(gone); unseen(gone, () => rest(gone, depthOf(cards.indexOf(gone)))); }, 880);
    }
    settle();
    caption();
  }
  function prev() { // the last card thrown comes back on top
    const to = (front - 1 + COUNT) % COUNT;
    if (flying.has(cards[to])) return;
    waited = 0;
    front = to;
    if (!still) unseen(cards[to], () => throwOff(cards[to], -1));
    settle();
    caption();
  }
  settle();
  if (!still) setInterval(() => {
    if (document.hidden || Object.values(hold).some(Boolean)) return;
    waited += 100;
    if (waited >= WAIT) next();
  }, 100);
  $("deckPrev").addEventListener("click", prev);
  $("deckNext").addEventListener("click", next);
  box.addEventListener("pointerenter", (e) => { hold.mouse = e.pointerType === "mouse"; });
  box.addEventListener("pointerleave", () => { hold.mouse = false; waited = 0; });
  box.addEventListener("focusin", (e) => { hold.focus = e.target.matches(":focus-visible"); });
  box.addEventListener("focusout", () => { hold.focus = false; });
  let from = null, swiped = false;
  deck.addEventListener("dragstart", (e) => e.preventDefault());
  deck.addEventListener("pointerdown", (e) => { from = e.clientX; swiped = false; });
  addEventListener("pointermove", (e) => {
    if (from === null || Math.abs(e.clientX - from) < 45) return;
    swiped = true;
    e.clientX > from ? prev() : next();
    from = null;
  });
  ["pointerup", "pointercancel"].forEach((t) => addEventListener(t, () => { from = null; }));
  deck.addEventListener("click", () => { if (!swiped) next(); swiped = false; });
  new IntersectionObserver(([e]) => { hold.away = !e.isIntersecting; }, { threshold: 0.4 }).observe(deck);

  // full-size artwork replaces the small local copy once it is ready to paint
  new IntersectionObserver(([e], io) => {
    if (!e.isIntersecting) return;
    io.disconnect();
    deck.querySelectorAll("img").forEach((s) => {
      const big = new Image();
      big.src = s.dataset.full;
      big.decode().then(() => { if (big.naturalWidth > 640) s.src = big.src; }).catch(() => {});
    });
  }, { rootMargin: "400px" }).observe(deck);

  /* ---------- live numbers ----------
     The markup already carries real figures, so a dead source just leaves the
     last known number in place. TikTok has no keyless source: edit it by hand. */
  const CHANNEL = "UC2KjRb9JQ9yAEIw8HMFUENg";

  // YouTube's own style: three significant figures, cut rather than rounded
  function short(n) {
    if (n < 10_000) return n.toLocaleString("en-GB");
    const [v, s] = n >= 1e6 ? [1e6, "M"] : [1e3, "K"];
    const f = n / v >= 100 ? 1 : n / v >= 10 ? 10 : 100;
    return Math.floor((n * f) / v) / f + s;
  }
  async function first(urls, read) {
    for (const url of urls) {
      try {
        const r = await fetch(url, { cache: "no-store" });
        if (!r.ok) continue;
        const n = Number(read(await r.json()));
        if (Number.isFinite(n) && n > 0) return n;
      } catch { /* next */ }
    }
    return null;
  }
  const put = (el, n) => { if (el && n) el.textContent = short(n); };

  async function numbers() {
    first([`https://api.socialcounts.org/youtube-live-subscriber-count/${CHANNEL}`, `https://mixerno.space/api/youtube-channel-counter/user/${CHANNEL}`],
      (d) => d?.counters?.api?.subscriberCount ?? d?.counters?.estimation?.subscriberCount ?? d?.counts?.find((c) => c.value === "subscribers")?.count)
      .then((n) => ["cYouTube", "mYouTube", "mYouTube2"].forEach((id) => put($(id), n)));
    first([`https://api.socialcounts.org/youtube-live-subscriber-count/${CHANNEL}`], (d) => {
      put($("mVideos"), Number(d?.counters?.api?.videoCount));
      return d?.counters?.api?.viewCount;
    }).then((n) => put($("mViews"), n));
    // average of his last five uploads, worked out by the blisshouse.gg server
    first(["/api/stats"], (d) => d?.channels?.[CHANNEL]?.avg).then((n) => put($("mAvg"), n));
    first(["https://api.fxtwitter.com/2/profile/blissolic", "https://api.fxtwitter.com/blissolic"], (d) => d?.user?.followers)
      .then((n) => { put($("cX"), n); put($("mX"), n); });
    for (const [code, rail] of [["bliss", "cDiscord"], ["rankedbw", "cRBW"]]) {
      fetch(`https://discord.com/api/v10/invites/${code}?with_counts=true`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (!d) return;
          const room = document.querySelector(`[data-invite="${code}"]`);
          const online = Number(d.approximate_presence_count);
          put($(rail), Number(d.approximate_member_count));
          if (code === "bliss") put($("mDiscord"), Number(d.approximate_member_count));
          put(room.querySelector("[data-members]"), Number(d.approximate_member_count));
          put(room.querySelector("[data-online]"), online);
          if (online > 0) room.querySelector("[data-online-wrap]")?.removeAttribute("hidden");
        }).catch(() => {});
    }
  }
  numbers();
  setInterval(() => { if (!document.hidden) numbers(); }, 300_000);

  // page views: one hit per visit, and never from a local preview
  (async () => {
    const live = location.hostname === "blissolic.xyz";
    let seen = !live;
    try { seen ||= sessionStorage.getItem("bl:counted") === "1"; } catch { /* counts again */ }
    const n = await first([`https://abacus.jasoncameron.dev/${seen ? "get" : "hit"}/blissolic-links/views`], (d) => d?.value);
    if (!n) return;
    $("views").textContent = `${n.toLocaleString("en-GB")} page views`;
    $("views").hidden = false;
    try { if (live) sessionStorage.setItem("bl:counted", "1"); } catch { /* fine */ }
  })();

  /* ---------- email ---------- */
  const mail = $("mail"), mailState = $("mailState");
  mail.addEventListener("click", async (e) => {
    e.preventDefault();
    const address = mail.firstElementChild.textContent.trim(); // read when pressed: Cloudflare hides it from bots until then
    try { await navigator.clipboard.writeText(address); mailState.textContent = "Copied"; }
    catch { location.href = `mailto:${address}`; return; }
    setTimeout(() => { mailState.textContent = "Copy"; }, 2000);
  });

  /* ---------- contact form: /api/contact, relayed to his Discord ---------- */
  const form = $("form"), note = $("note"), send = $("send"), handle = $("handle");
  const f = form.elements;
  const HINT = { discord: "your username", email: "your email", x: "your handle" };
  const ERR = {
    fields: "Fill in every gap first.",
    email: "That email address doesn't look right.",
    "slow down": "Too many messages. Try again in a few minutes.",
    "too long": "That message is too long.",
  };
  const KEY = "bliss:contact-draft", FIELDS = ["name", "about", "handle"];
  const say = (text, bad) => { note.textContent = text; note.classList.toggle("is-bad", !!bad); };

  // the gaps grow with what is typed; browsers without field-sizing get it by hand
  const grows = CSS.supports("field-sizing", "content");
  const pen = document.createElement("canvas").getContext("2d");
  function fit() {
    if (!grows) size();
    // a message long enough to wrap ends its own line, so its full stop goes
    $("stop").hidden = f.about.offsetHeight > parseFloat(getComputedStyle(f.about).fontSize) * 2;
  }
  function size() {
    [f.name, f.about, f.handle, f.method].forEach((el) => {
      const css = getComputedStyle(el), text = el === f.method ? el.selectedOptions[0].text : el.value || el.placeholder;
      pen.font = `${css.fontWeight} ${css.fontSize} ${css.fontFamily}`;
      const wide = Math.max(...text.split("\n").map((l) => pen.measureText(l).width)) + 6;
      el.style.width = `${Math.ceil(wide)}px`;
      if (el === f.about) { el.style.height = "auto"; el.style.height = `${el.scrollHeight + 2}px`; }
    });
  }
  function hint() {
    const m = f.method.value;
    handle.placeholder = HINT[m];
    handle.setAttribute("aria-label", HINT[m]);
    handle.type = m === "email" ? "email" : "text";
    handle.autocomplete = m === "email" ? "email" : "off";
    fit();
  }
  try { // a draft survives a reload until it is sent
    const d = JSON.parse(localStorage.getItem(KEY) || "null");
    if (d) {
      FIELDS.forEach((k) => { if (typeof d[k] === "string") f[k].value = d[k]; });
      if (HINT[d.method]) f.method.value = d.method;
    }
  } catch { /* no draft */ }
  hint();
  document.fonts?.ready.then(fit);
  addEventListener("resize", fit);
  form.addEventListener("input", (e) => {
    e.target.classList.remove("is-missing");
    hint();
    say("");
    try { localStorage.setItem(KEY, JSON.stringify({ method: f.method.value, ...Object.fromEntries(FIELDS.map((k) => [k, f[k].value])) })); } catch { /* fine */ }
  });
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const data = { name: f.name.value.trim(), about: f.about.value.trim(), method: f.method.value, handle: handle.value.trim(), website: f.website.value };
    const empty = FIELDS.filter((k) => !data[k]);
    FIELDS.forEach((k) => f[k].classList.toggle("is-missing", empty.includes(k)));
    if (empty.length) { f[empty[0]].focus(); return say(ERR.fields, true); }
    if (data.method === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.handle)) { handle.focus(); return say(ERR.email, true); }
    if (data.method === "x") { data.method = "other"; data.handle = `X: ${data.handle}`; } // the relay knows discord, email, other
    send.disabled = true;
    say("Sending...");
    try {
      const r = await fetch("/api/contact", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) throw new Error(j.error);
      form.reset();
      hint();
      try { localStorage.removeItem(KEY); } catch { /* fine */ }
      say("Sent. Blissolic will get back to you.");
    } catch (err) {
      say(ERR[err.message] || "Couldn't send. Try again, or use the business email.", true);
    } finally { send.disabled = false; }
  });
})();
