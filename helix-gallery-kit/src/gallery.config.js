/**
 * Replace these sample paths with your own images.
 * Keep 16–20 items for the dense, two-turn helix shown in the demo.
 * Supported item shape:
 *   { type: 'image', src: '/assets/images/photo-01.webp', alt: 'Short description' }
 *   { type: 'video', src: '/assets/video/clip-01.mp4', poster: '/assets/images/poster-01.webp', alt: 'Short description' }
 */
export const galleryItems = Array.from({ length: 18 }, (_, index) => {
  const number = String(index + 1).padStart(2, '0');
  return {
    type: 'image',
    src: `/assets/images/shot-${number}.svg`,
    alt: `Abstract gallery artwork ${number}`,
    objectPosition: 'center'
  };
});

export const galleryOptions = {
  maxItems: 20,
  rotationSpeed: 7.5,       // degrees per second; set 0 to stop auto-rotation
  radius: 'auto',           // 'auto' or a pixel number, e.g. 520
  cardWidth: 'auto',        // 'auto' or a pixel number
  cardHeight: 'auto',       // 'auto' or a pixel number
  verticalPitch: 0.11,      // distance between cards as a fraction of card height
  turns: 2,                 // 18 cards = 9 cards per complete turn
  perspective: 1300,
  dragSensitivity: 0.34,
  inertia: 0.92,             // closer to 1 = longer glide
  pointerTilt: 5,
  grayscaleAtEdge: 78,
  playVideosOnHover: true,
  pauseOnHover: false
};
