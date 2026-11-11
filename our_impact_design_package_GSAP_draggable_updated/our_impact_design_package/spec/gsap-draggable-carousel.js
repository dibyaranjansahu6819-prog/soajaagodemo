/**
 * GSAP draggable carousel helper for the Our Impact card row.
 * Import GSAP 3.13+ and register both plugins before calling this function.
 *
 * Example:
 *   import { gsap } from "gsap";
 *   import { Draggable } from "gsap/Draggable";
 *   import { InertiaPlugin } from "gsap/InertiaPlugin";
 *   gsap.registerPlugin(Draggable, InertiaPlugin);
 *   const cleanup = initImpactDraggableCarousel(sectionElement, { gsap, Draggable });
 */
export function initImpactDraggableCarousel(root, { gsap, Draggable }) {
  const viewport = root?.querySelector(".our-impact__viewport");
  const track = root?.querySelector(".our-impact__grid.carousel");
  const cards = track ? Array.from(track.querySelectorAll(".our-impact__card")) : [];
  const shell = root?.querySelector(".our-impact__carousel-shell");
  const prevButton = root?.querySelector("[data-impact-prev]");
  const nextButton = root?.querySelector("[data-impact-next]");

  if (!viewport || !track || cards.length < 2) return () => {};

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let draggable = null;
  let maxScroll = 0;
  let slideWidth = 1;
  let resizeObserver = null;
  let refreshFrame = 0;

  const getX = () => Number(gsap.getProperty(track, "x")) || 0;
  const clampX = (value) => gsap.utils.clamp(-maxScroll, 0, value);

  function updateControls() {
    const x = getX();
    if (prevButton) prevButton.disabled = x >= -1;
    if (nextButton) nextButton.disabled = x <= -maxScroll + 1;
    if (shell) shell.classList.toggle("is-overflowing", maxScroll > 1);
  }

  function measure() {
    const style = getComputedStyle(track);
    const gap = parseFloat(style.columnGap || style.gap) || 0;
    slideWidth = Math.max(1, cards[0].getBoundingClientRect().width + gap);
    maxScroll = Math.max(0, track.scrollWidth - viewport.clientWidth);
  }

  function goToIndex(index) {
    if (maxScroll <= 1) return;
    const maxIndex = Math.ceil(maxScroll / slideWidth);
    const safeIndex = gsap.utils.clamp(0, maxIndex, index);
    const targetX = clampX(-safeIndex * slideWidth);
    gsap.to(track, {
      x: targetX,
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
      goToIndex(Math.round(Math.abs(getX()) / slideWidth) + 1);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      goToIndex(Math.round(Math.abs(getX()) / slideWidth) - 1);
    }
  }

  function refresh() {
    const previousX = getX();
    if (draggable) {
      draggable.kill();
      draggable = null;
    }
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

  function scheduleRefresh() {
    cancelAnimationFrame(refreshFrame);
    refreshFrame = requestAnimationFrame(refresh);
  }

  const onPrev = () => goToIndex(Math.round(Math.abs(getX()) / slideWidth) - 1);
  const onNext = () => goToIndex(Math.round(Math.abs(getX()) / slideWidth) + 1);

  viewport.addEventListener("keydown", onKeyDown);
  prevButton?.addEventListener("click", onPrev);
  nextButton?.addEventListener("click", onNext);
  reduceMotion.addEventListener?.("change", scheduleRefresh);

  if ("ResizeObserver" in window) {
    resizeObserver = new ResizeObserver(scheduleRefresh);
    resizeObserver.observe(viewport);
    cards.forEach((card) => resizeObserver.observe(card));
  } else {
    window.addEventListener("resize", scheduleRefresh, { passive: true });
  }

  refresh();

  return function cleanupImpactCarousel() {
    cancelAnimationFrame(refreshFrame);
    resizeObserver?.disconnect();
    window.removeEventListener("resize", scheduleRefresh);
    viewport.removeEventListener("keydown", onKeyDown);
    prevButton?.removeEventListener("click", onPrev);
    nextButton?.removeEventListener("click", onNext);
    reduceMotion.removeEventListener?.("change", scheduleRefresh);
    viewport.classList.remove("is-dragging");
    draggable?.kill();
    gsap.killTweensOf(track);
  };
}
