/**
 * 3D edge-tilt helpers for cards.
 * The card tilts toward the cursor; the tilt grows toward the edges
 * (quadratic ease) so the centre stays calm and the edges feel "pressable".
 * Sets CSS vars on the element:
 *   --rx / --ry  rotation in deg   (use in transform)
 *   --gx / --gy  glare position in %  (use in a radial-gradient)
 */
export function applyTilt(el: HTMLElement, clientX: number, clientY: number, maxDeg = 9) {
  const r = el.getBoundingClientRect();
  const nx = (clientX - r.left) / r.width - 0.5; // -0.5 … 0.5
  const ny = (clientY - r.top) / r.height - 0.5;
  const ease = (v: number) => Math.sign(v) * Math.pow(Math.abs(v) * 2, 1.6) * 0.5;
  el.style.setProperty('--rx', `${(-ease(ny) * 2 * maxDeg).toFixed(2)}deg`);
  el.style.setProperty('--ry', `${(ease(nx) * 2 * maxDeg).toFixed(2)}deg`);
  el.style.setProperty('--gx', `${((nx + 0.5) * 100).toFixed(1)}%`);
  el.style.setProperty('--gy', `${((ny + 0.5) * 100).toFixed(1)}%`);
}

export function resetTilt(el: HTMLElement) {
  el.style.setProperty('--rx', '0deg');
  el.style.setProperty('--ry', '0deg');
}
