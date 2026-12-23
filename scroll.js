/* blissolic.xyz — smooth scrolling, the same engine as Velocity and Talon Creative.

   A wheel event moves a target and a rAF loop eases the page toward it, by
   elapsed time, so the glide lasts as long at 60Hz as at 144Hz. Touch is left
   native: phones already have momentum, and replacing it is what makes a page
   feel laggy there. Nothing runs for people who ask for reduced motion.

   style.css must keep scroll-behavior at auto, or the browser would ease every
   step of this loop a second time. */

(() => {
  "use strict";

  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const root = document.documentElement;
  const LERP = 0.1; // per 60Hz frame
  const FRAME = 1000 / 60;
  let target = window.scrollY;
  let current = target;
  let last = 0;
  let raf = 0;

  const maxY = () => Math.max(0, root.scrollHeight - window.innerHeight);

  function stop() {
    cancelAnimationFrame(raf);
    raf = 0;
    last = 0;
  }

  function tick(ts) {
    const dt = last ? Math.min(ts - last, 64) : FRAME; // a background tab must not jump
    last = ts;
    const diff = target - current;
    if (Math.abs(diff) < 0.35) {
      window.scrollTo(0, Math.round(target));
      stop();
      return;
    }
    current += diff * (1 - Math.pow(1 - LERP, dt / FRAME));
    window.scrollTo(0, current);
    raf = requestAnimationFrame(tick);
  }

  function glideTo(y) {
    if (!raf) current = window.scrollY;
    target = Math.max(0, Math.min(maxY(), y));
    if (!raf) raf = requestAnimationFrame(tick);
  }

  window.addEventListener("wheel", (e) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.defaultPrevented) return; // zoom, sideways
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return; // trackpad back/forward swipe
    if (maxY() <= 0) return;
    e.preventDefault();
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? window.innerHeight : 1;
    glideTo((raf ? target : window.scrollY) + e.deltaY * unit);
  }, { passive: false });

  // the keyboard, the scrollbar or a finger takes over at once
  ["keydown", "pointerdown", "touchstart"].forEach((t) => {
    window.addEventListener(t, stop, { passive: true });
  });

  document.querySelectorAll('a[href^="#"]').forEach((a) => {
    a.addEventListener("click", (e) => {
      const to = document.querySelector(a.getAttribute("href"));
      if (!to) return;
      e.preventDefault();
      const pad = parseFloat(getComputedStyle(to).paddingTop) || 0;
      glideTo(to.id === "top" ? 0 : to.getBoundingClientRect().top + window.scrollY + pad - 112);
    });
  });
})();
