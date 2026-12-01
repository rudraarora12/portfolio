const gsap = window.gsap;
const scroll = window.ScrollTrigger;
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const loader = document.querySelector(".loader");
let lenis;
let intro;
let toastTimer;

function animateWireframe(figure) {
  const canvas = figure.querySelector("canvas");
  const context = canvas.getContext("2d");
  if (!context) return;

  const slices = 10;
  const levels = 6;
  const points = [];
  const edges = [];
  for (let level = 0; level <= levels; level++) {
    const latitude = level * Math.PI / levels;
    for (let slice = 0; slice < slices; slice++) {
      const longitude = (slice + (level % 2) / 2) * Math.PI * 2 / slices;
      const index = points.length;
      points.push([Math.sin(latitude) * Math.cos(longitude), Math.cos(latitude),
        Math.sin(latitude) * Math.sin(longitude)]);
      const next = level * slices + (slice + 1) % slices;
      if (level > 0 && level < levels) edges.push([index, next]);
      if (level < levels) edges.push([index, index + slices]);
      if (level > 0 && level < levels - 1) {
        const diagonal = (slice + (level % 2 ? 1 : slices - 1)) % slices;
        edges.push([index, (level + 1) * slices + diagonal]);
      }
    }
  }

  const center = canvas.width / 2;
  const radius = center * 0.86;
  const projected = points.map(() => [0, 0, 0]);
  let time = 0;
  let lastTime;
  let frame;
  let visible = false;

  function paint() {
    const yaw = time * 0.46;
    const pitch = 0.36 + Math.sin(time * 0.55) * 0.09;
    const sinYaw = Math.sin(yaw);
    const cosYaw = Math.cos(yaw);
    const sinPitch = Math.sin(pitch);
    const cosPitch = Math.cos(pitch);
    points.forEach(([x, y, z], index) => {
      const depth = z * cosYaw - x * sinYaw;
      const point = projected[index];
      point[0] = center + (x * cosYaw + z * sinYaw) * radius;
      point[1] = center - (y * cosPitch - depth * sinPitch) * radius;
      point[2] = y * sinPitch + depth * cosPitch;
    });

    context.clearRect(0, 0, canvas.width, canvas.height);
    context.lineWidth = 2;
    for (const front of [false, true]) {
      context.beginPath();
      for (const [start, end] of edges) {
        const [x1, y1, z1] = projected[start];
        const [x2, y2, z2] = projected[end];
        if ((z1 + z2 > 0) !== front) continue;
        context.moveTo(x1, y1);
        context.lineTo(x2, y2);
      }
      context.strokeStyle = front ? "#b7c3bd" : "#505b55";
      context.stroke();
    }
  }

  function tick(now) {
    if (lastTime !== undefined) time += Math.min(now - lastTime, 50) / 1000;
    lastTime = now;
    paint();
    frame = requestAnimationFrame(tick);
  }

  function sync() {
    const shouldAnimate = !motion.matches && visible && !document.hidden;
    if (shouldAnimate && frame === undefined) {
      paint();
      figure.classList.add("is-animated");
      frame = requestAnimationFrame(tick);
    } else if (!shouldAnimate && frame !== undefined) {
      cancelAnimationFrame(frame);
      frame = undefined;
      lastTime = undefined;
    }
    if (motion.matches) figure.classList.remove("is-animated");
  }

  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  }).observe(figure);
  motion.addEventListener("change", sync);
  document.addEventListener("visibilitychange", sync);
}

const wireframe = document.querySelector(".work-wireframe");
if (wireframe && "IntersectionObserver" in window) animateWireframe(wireframe);

function reveal() {
  loader.hidden = true;
  document.documentElement.classList.remove("loading");
}
if (gsap && !motion.matches) {
  const count = { value: 0 };
  const readout = loader.querySelector("strong");
  intro = gsap.timeline();
  intro.to(count, { value: 100, duration: 0.65, ease: "power2.out",
    onUpdate: () => { readout.textContent = String(Math.round(count.value)).padStart(2, "0") + "%"; }
  }).to(".loader-line", { scaleX: 1, duration: 0.65, ease: "power2.out" }, 0)
    .to(loader, { yPercent: -103, duration: 0.35, ease: "power3.inOut", onComplete: reveal })
    .fromTo(".hero-line", { yPercent: 114 }, { yPercent: 0, duration: 0.72, stagger: 0.09,
      ease: "power4.out", clearProps: "transform" }, 0.8);
  document.addEventListener("keydown", e => { if (e.key === "Escape" && !loader.hidden) intro.progress(1); });
  motion.addEventListener("change", e => { if (e.matches) intro.progress(1); });
} else reveal();

if (gsap && scroll) {
  gsap.registerPlugin(scroll);
  const media = gsap.matchMedia();
  media.add("(prefers-reduced-motion: no-preference)", () => {
    let lenisFrame;
    if (window.Lenis) {
      lenis = new window.Lenis({ autoRaf: false, lerp: 0.09 });
      lenis.on("scroll", scroll.update);
      lenisFrame = time => lenis.raf(time * 1000);
      gsap.ticker.add(lenisFrame);
      gsap.ticker.lagSmoothing(0);
    }
    gsap.to(".mask", { xPercent: index => index % 2 === 0 ? -4 : 4, opacity: 0.45, ease: "none",
      scrollTrigger: { trigger: ".hero", start: "top top", end: "bottom top", scrub: true } });
    gsap.from(".bio > *", { y: 22, opacity: 0, stagger: 0.07, duration: 0.55, clearProps: "transform,opacity",
      scrollTrigger: { trigger: ".bio", start: "top 85%", once: true } });

    return () => {
      if (lenisFrame) {
        gsap.ticker.remove(lenisFrame);
        lenis.destroy();
        lenis = undefined;
      }
    };
  });

  media.add("(pointer: fine) and (prefers-reduced-motion: no-preference)", () => {
    const cursor = document.querySelector(".cursor");
    const moveX = gsap.quickTo(cursor, "x", { duration: 0.17 });
    const moveY = gsap.quickTo(cursor, "y", { duration: 0.17 });
    const touched = new Set();
    const events = new AbortController();
    const options = { signal: events.signal };
    let active;
    function reset() {
      if (!active) return;
      if (active.classList.contains("magnetic")) gsap.to(active, { x: 0, y: 0, duration: 0.25, overwrite: true });
      active = undefined;
    }
    function hide() {
      reset();
      cursor.style.opacity = 0;
    }
    document.addEventListener("pointermove", event => {
      if (event.pointerType !== "mouse" || !loader.hidden) return;
      moveX(event.clientX);
      moveY(event.clientY);
      cursor.style.opacity = 1;
      const target = event.target.closest("[data-cursor]");
      if (target !== active) {
        reset();
        active = target;
        cursor.firstElementChild.textContent = target?.dataset.cursor || "";
        if (target) cursor.dataset.label = target.dataset.cursor;
        else delete cursor.dataset.label;
      }
      if (!active) return;
      const bounds = active.getBoundingClientRect();
      const x = (event.clientX - bounds.left) / bounds.width - 0.5;
      const y = (event.clientY - bounds.top) / bounds.height - 0.5;
      if (active.classList.contains("magnetic")) {
        touched.add(active);
        gsap.to(active, { x: x * 10, y: y * 8, duration: 0.25, overwrite: true });
      }
    }, options);
    document.documentElement.addEventListener("pointerleave", hide, options);
    return () => {
      events.abort();
      hide();
      gsap.killTweensOf([cursor, ...touched]);
      if (touched.size) gsap.set([...touched], { clearProps: "transform" });
    };
  });
}

document.addEventListener("click", event => {
  const anchor = event.target.closest('a[href^="#"]');
  if (!anchor || !lenis || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
  const hash = anchor.getAttribute("href");
  const destination = document.getElementById(hash.slice(1));
  if (!destination) return;
  event.preventDefault();
  if (location.hash !== hash) history.pushState(null, "", hash);
  lenis.scrollTo(destination, { onComplete: () => {
    if (!destination.hasAttribute("tabindex")) destination.tabIndex = -1;
    destination.focus({ preventScroll: true });
  } });
});
for (const details of document.querySelectorAll(".accordions details")) {
  details.addEventListener("toggle", () => {
    if (details.open && gsap && !motion.matches) {
      gsap.fromTo(details.querySelector("p"), { opacity: 0, y: -5 },
        { opacity: 1, y: 0, duration: 0.25, clearProps: "transform,opacity" });
    }
    scroll?.refresh();
  });
}
const copy = document.querySelector(".copy");
copy.addEventListener("click", async () => {
  const toast = document.querySelector(".toast");
  try {
    await navigator.clipboard.writeText(copy.dataset.email);
    toast.textContent = "Copied to clipboard!";
  } catch {
    toast.textContent = copy.dataset.email;
  }
  toast.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("visible"), 2600);
});
