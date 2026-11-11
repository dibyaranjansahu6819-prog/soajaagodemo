const DEFAULTS = {
  items: [],
  maxItems: 20,
  rotationSpeed: 7.5,
  radius: 'auto',
  cardWidth: 'auto',
  cardHeight: 'auto',
  verticalPitch: 0.11,
  turns: 2,
  perspective: 1300,
  dragSensitivity: 0.34,
  inertia: 0.92,
  pointerTilt: 5,
  grayscaleAtEdge: 78,
  playVideosOnHover: true,
  pauseOnHover: false
};

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const toDegrees = (value) => (value * 180) / Math.PI;

/**
 * Lightweight CSS-3D helix gallery.
 * No Three.js, WebGL, animation library, or runtime dependency required.
 */
export default class HelixGallery {
  constructor(root, options = {}) {
    if (!(root instanceof HTMLElement)) {
      throw new TypeError('HelixGallery expects a valid root HTMLElement.');
    }

    this.root = root;
    this.options = { ...DEFAULTS, ...options };
    const hardLimit = clamp(Number(this.options.maxItems) || 20, 1, 20);
    this.items = Array.isArray(this.options.items)
      ? this.options.items.slice(0, hardLimit)
      : [];

    if (!this.items.length) {
      throw new Error('HelixGallery needs at least one item in options.items.');
    }

    this.rotation = 0;
    this.velocity = 0;
    this.targetTiltX = 0;
    this.targetTiltZ = 0;
    this.tiltX = 0;
    this.tiltZ = 0;
    this.pointer = null;
    this.lastFrame = 0;
    this.frameId = 0;
    this.cardMetrics = { width: 190, height: 270, radius: 430 };
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.destroyed = false;

    this.build();
    this.bindEvents();
    this.resize();
    this.resizeObserver = typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(() => this.resize())
      : null;
    this.resizeObserver?.observe(this.root);
    if (!this.resizeObserver) window.addEventListener('resize', this.onResize);

    this.frameId = requestAnimationFrame((time) => this.animate(time));
  }

  build() {
    this.root.classList.add('helix-gallery');
    this.viewport = document.createElement('div');
    this.viewport.className = 'helix-viewport';
    this.viewport.setAttribute('role', 'img');
    this.viewport.setAttribute('aria-label', 'Interactive 3D spiral image gallery. Drag horizontally to rotate.');

    this.stage = document.createElement('div');
    this.stage.className = 'helix-stage';
    this.viewport.append(this.stage);
    this.root.replaceChildren(this.viewport);

    this.cards = this.items.map((item, index) => this.createCard(item, index));
    this.stage.append(...this.cards.map((entry) => entry.element));
  }

  createCard(item, index) {
    const safeItem = typeof item === 'string' ? { src: item, type: 'image' } : item;
    if (!safeItem || !safeItem.src) {
      throw new Error(`Gallery item ${index + 1} is missing a src.`);
    }

    const card = document.createElement('article');
    card.className = 'helix-card';
    card.setAttribute('aria-label', safeItem.alt || `Gallery item ${index + 1}`);
    card.dataset.index = String(index);
    card.style.setProperty('--card-index', index);

    let media;
    if (safeItem.type === 'video') {
      media = document.createElement('video');
      media.muted = true;
      media.loop = true;
      media.playsInline = true;
      media.preload = 'none';
      if (safeItem.poster) media.poster = safeItem.poster;
      media.src = safeItem.src;
      if (this.options.playVideosOnHover) {
        card.addEventListener('pointerenter', () => this.playVideo(media));
        card.addEventListener('pointerleave', () => media.pause());
      }
    } else {
      media = document.createElement('img');
      media.src = safeItem.src;
      media.alt = safeItem.alt || '';
      media.loading = 'lazy';
      media.decoding = 'async';
      media.draggable = false;
      if (safeItem.srcset) media.srcset = safeItem.srcset;
      if (safeItem.sizes) media.sizes = safeItem.sizes;
      if (safeItem.objectPosition) media.style.objectPosition = safeItem.objectPosition;
    }

    media.className = 'helix-card__media';
    card.append(media);

    const shade = document.createElement('span');
    shade.className = 'helix-card__shade';
    shade.setAttribute('aria-hidden', 'true');
    card.append(shade);

    card.addEventListener('pointerenter', () => card.classList.add('is-active'));
    card.addEventListener('pointerleave', () => card.classList.remove('is-active'));

    return {
      element: card,
      angle: 0,
      y: 0,
      media,
      type: safeItem.type || 'image'
    };
  }

  bindEvents() {
    this.onPointerDown = this.handlePointerDown.bind(this);
    this.onPointerMove = this.handlePointerMove.bind(this);
    this.onPointerUp = this.handlePointerUp.bind(this);
    this.onPointerLeave = this.handlePointerLeave.bind(this);
    this.onResize = this.resize.bind(this);
    this.onVisibilityChange = () => {
      if (document.hidden) this.lastFrame = 0;
    };

    this.viewport.addEventListener('pointerdown', this.onPointerDown);
    this.viewport.addEventListener('pointermove', this.onPointerMove);
    this.viewport.addEventListener('pointerup', this.onPointerUp);
    this.viewport.addEventListener('pointercancel', this.onPointerUp);
    this.viewport.addEventListener('pointerleave', this.onPointerLeave);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  resize() {
    if (this.destroyed || !this.viewport) return;

    const bounds = this.root.getBoundingClientRect();
    const width = Math.max(320, bounds.width || window.innerWidth);
    const height = Math.max(300, bounds.height || window.innerHeight);
    const mobile = width < 640;
    const cardWidth = this.options.cardWidth === 'auto'
      ? clamp(width * (mobile ? 0.30 : 0.205), mobile ? 104 : 150, mobile ? 142 : 236)
      : Number(this.options.cardWidth);
    const cardHeight = this.options.cardHeight === 'auto'
      ? clamp(height * (mobile ? 0.31 : 0.36), mobile ? 160 : 220, mobile ? 218 : 320)
      : Number(this.options.cardHeight);
    const radius = this.options.radius === 'auto'
      ? clamp(width * (mobile ? 0.45 : 0.43), mobile ? 215 : 360, mobile ? 330 : 610)
      : Number(this.options.radius);

    this.cardMetrics = { width: cardWidth, height: cardHeight, radius };
    this.viewport.style.perspective = `${this.options.perspective}px`;

    const perTurn = Math.max(2, this.items.length / Math.max(1, Number(this.options.turns) || 2));
    const pitch = cardHeight * Number(this.options.verticalPitch || 0.11);
    const mid = (this.cards.length - 1) / 2;

    this.cards.forEach((entry, index) => {
      const angle = (index * 360) / perTurn;
      const y = (index - mid) * pitch;
      entry.angle = angle;
      entry.y = y;
      entry.element.style.width = `${cardWidth}px`;
      entry.element.style.height = `${cardHeight}px`;
      entry.element.style.marginLeft = `${-cardWidth / 2}px`;
      entry.element.style.marginTop = `${-cardHeight / 2}px`;
      entry.element.style.transform = `rotateY(${angle}deg) translateZ(${radius}px) translateY(${y}px)`;
    });
  }

  handlePointerDown(event) {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    this.pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
    this.velocity = 0;
    this.viewport.classList.add('is-dragging');
    try { this.viewport.setPointerCapture(event.pointerId); } catch (_) { /* capture may be unavailable */ }
  }

  handlePointerMove(event) {
    const rect = this.viewport.getBoundingClientRect();
    const px = (event.clientX - rect.left) / Math.max(1, rect.width) - 0.5;
    const py = (event.clientY - rect.top) / Math.max(1, rect.height) - 0.5;

    if (this.pointer && this.pointer.id === event.pointerId) {
      const deltaX = event.clientX - this.pointer.x;
      const deltaY = event.clientY - this.pointer.y;
      const dragDelta = deltaX * Number(this.options.dragSensitivity);
      this.rotation += dragDelta;
      this.velocity = dragDelta;
      this.pointer.x = event.clientX;
      this.pointer.y = event.clientY;
      return;
    }

    const tilt = Number(this.options.pointerTilt);
    this.targetTiltX = -py * tilt;
    this.targetTiltZ = px * tilt * 0.65;
  }

  handlePointerUp(event) {
    if (!this.pointer || this.pointer.id !== event.pointerId) return;
    this.pointer = null;
    this.viewport.classList.remove('is-dragging');
  }

  handlePointerLeave() {
    if (!this.pointer) {
      this.targetTiltX = 0;
      this.targetTiltZ = 0;
    }
  }

  playVideo(video) {
    const promise = video.play();
    if (promise && typeof promise.catch === 'function') promise.catch(() => {});
  }

  updateCardFocus() {
    const edgeGray = Number(this.options.grayscaleAtEdge);
    this.cards.forEach((entry) => {
      const radians = ((entry.angle + this.rotation) * Math.PI) / 180;
      const frontness = clamp((Math.cos(radians) + 1) / 2, 0, 1);
      const grayscale = (1 - frontness) * edgeGray;
      const brightness = 0.62 + frontness * 0.43;
      entry.element.style.opacity = String(0.28 + frontness * 0.72);
      entry.element.style.filter = `grayscale(${grayscale.toFixed(1)}%) brightness(${brightness.toFixed(2)})`;
      entry.element.style.zIndex = String(Math.round(frontness * 100));
    });
  }

  animate(time) {
    if (this.destroyed) return;
    if (!this.lastFrame) this.lastFrame = time;
    const deltaMs = Math.min(48, time - this.lastFrame);
    this.lastFrame = time;
    const frameScale = deltaMs / 16.667;

    if (!document.hidden) {
      if (!this.pointer) {
        if (this.options.pauseOnHover && this.viewport.matches(':hover')) {
          // Keep the scene still while the pointer is over the gallery.
        } else {
          if (!this.reducedMotion) {
            this.rotation += (Number(this.options.rotationSpeed) * deltaMs) / 1000;
          }
          if (Math.abs(this.velocity) > 0.015) {
            this.rotation += this.velocity * frameScale;
            this.velocity *= Math.pow(Number(this.options.inertia), frameScale);
          } else {
            this.velocity = 0;
          }
        }
      }

      const easing = 1 - Math.pow(0.82, frameScale);
      this.tiltX += (this.targetTiltX - this.tiltX) * easing;
      this.tiltZ += (this.targetTiltZ - this.tiltZ) * easing;
      this.stage.style.transform = `rotateX(${this.tiltX.toFixed(2)}deg) rotateZ(${this.tiltZ.toFixed(2)}deg) rotateY(${this.rotation.toFixed(2)}deg)`;
      this.updateCardFocus();
    }

    this.frameId = requestAnimationFrame((nextTime) => this.animate(nextTime));
  }

  destroy() {
    this.destroyed = true;
    cancelAnimationFrame(this.frameId);
    this.resizeObserver?.disconnect();
    if (!this.resizeObserver) window.removeEventListener('resize', this.onResize);
    this.viewport?.removeEventListener('pointerdown', this.onPointerDown);
    this.viewport?.removeEventListener('pointermove', this.onPointerMove);
    this.viewport?.removeEventListener('pointerup', this.onPointerUp);
    this.viewport?.removeEventListener('pointercancel', this.onPointerUp);
    this.viewport?.removeEventListener('pointerleave', this.onPointerLeave);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.cards?.forEach((entry) => {
      if (entry.type === 'video') entry.media.pause();
    });
  }
}
