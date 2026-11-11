(() => {
  const { gsap, Draggable, InertiaPlugin } = window;
  if (!gsap || !Draggable || !InertiaPlugin) {
    console.error("GSAP, Draggable, and InertiaPlugin must all load before carousel.js.");
    return;
  }

  gsap.registerPlugin(Draggable, InertiaPlugin);

  const shell = document.querySelector(".our-impact__carousel-shell");
  const viewport = document.querySelector(".our-impact__viewport");
  const track = document.querySelector(".our-impact__grid.carousel");
  const cards = Array.from(track?.querySelectorAll(".our-impact__card") ?? []);
  const prev = document.querySelector("[data-impact-prev]");
  const next = document.querySelector("[data-impact-next]");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  if (!shell || !viewport || !track || cards.length < 2) return;

  let draggable = null;
  let maxScroll = 0;
  let slideWidth = 1;
  let resizeObserver = null;
  let refreshFrame = 0;

  const xNow = () => Number(gsap.getProperty(track, "x")) || 0;
  const clampX = (value) => gsap.utils.clamp(-maxScroll, 0, value);

  function measure() {
    const trackStyle = getComputedStyle(track);
    const gap = parseFloat(trackStyle.columnGap || trackStyle.gap) || 0;
    slideWidth = Math.max(1, cards[0].getBoundingClientRect().width + gap);
    maxScroll = Math.max(0, track.scrollWidth - viewport.clientWidth);
  }

  function updateControls() {
    const x = xNow();
    shell.classList.toggle("is-overflowing", maxScroll > 1);
    if (prev) prev.disabled = x >= -1;
    if (next) next.disabled = x <= -maxScroll + 1;
  }

  function moveTo(index) {
    if (maxScroll <= 1) return;
    const lastIndex = Math.ceil(maxScroll / slideWidth);
    const safeIndex = gsap.utils.clamp(0, lastIndex, index);
    gsap.to(track, {
      x: clampX(-safeIndex * slideWidth),
      duration: reduceMotion.matches ? 0 : 0.45,
      ease: "power3.out",
      overwrite: true,
      onUpdate: updateControls,
      onComplete: updateControls
    });
  }

  function onKeyDown(event) {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      moveTo(Math.round(Math.abs(xNow()) / slideWidth) + 1);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      moveTo(Math.round(Math.abs(xNow()) / slideWidth) - 1);
    }
  }

  function setup() {
    const previousX = xNow();
    draggable?.kill();
    draggable = null;
    gsap.killTweensOf(track);
    measure();
    gsap.set(track, { x: clampX(previousX) });

    if (maxScroll > 1) {
      draggable = Draggable.create(track, {
        type: "x",
        inertia: !reduceMotion.matches,
        bounds: { minX: -maxScroll, maxX: 0 },
        edgeResistance: 0.85,
        allowNativeTouchScrolling: true,
        snap: {
          x: (value) => clampX(Math.round(value / slideWidth) * slideWidth)
        },
        onPress: () => viewport.classList.add("is-dragging"),
        onRelease: () => viewport.classList.remove("is-dragging"),
        onDrag: updateControls,
        onThrowUpdate: updateControls,
        onThrowComplete: updateControls
      })[0];
    } else {
      gsap.set(track, { x: 0 });
    }
    updateControls();
  }

  function scheduleSetup() {
    cancelAnimationFrame(refreshFrame);
    refreshFrame = requestAnimationFrame(setup);
  }

  prev?.addEventListener("click", () => moveTo(Math.round(Math.abs(xNow()) / slideWidth) - 1));
  next?.addEventListener("click", () => moveTo(Math.round(Math.abs(xNow()) / slideWidth) + 1));
  viewport.addEventListener("keydown", onKeyDown);
  reduceMotion.addEventListener?.("change", scheduleSetup);

  if ("ResizeObserver" in window) {
    resizeObserver = new ResizeObserver(scheduleSetup);
    resizeObserver.observe(viewport);
    cards.forEach((card) => resizeObserver.observe(card));
  } else {
    window.addEventListener("resize", scheduleSetup, { passive: true });
  }

  setup();
  window.addEventListener("pagehide", () => {
    cancelAnimationFrame(refreshFrame);
    resizeObserver?.disconnect();
    draggable?.kill();
    viewport.classList.remove("is-dragging");
  }, { once: true });
})();
