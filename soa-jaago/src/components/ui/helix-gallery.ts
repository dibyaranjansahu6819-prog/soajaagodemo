export interface HelixGalleryItem {
  type?: 'image' | 'video';
  src: string;
  alt?: string;
  poster?: string;
  objectPosition?: string;
}

export interface HelixGalleryOptions {
  items?: HelixGalleryItem[];
  maxItems?: number;
  rotationSpeed?: number;
  radius?: number | 'auto';
  cardWidth?: number | 'auto';
  cardHeight?: number | 'auto';
  verticalPitch?: number;
  turns?: number;
  perspective?: number;
  dragSensitivity?: number;
  inertia?: number;
  pointerTilt?: number;
  grayscaleAtEdge?: number;
  playVideosOnHover?: boolean;
  pauseOnHover?: boolean;
  forceAnimate?: boolean;
}

const DEFAULTS: Required<HelixGalleryOptions> = {
  items: [],
  maxItems: 36,
  rotationSpeed: 9.5,
  radius: 'auto',
  cardWidth: 145,
  cardHeight: 185,
  verticalPitch: 0.28,
  turns: 3,
  perspective: 1200,
  dragSensitivity: 0.34,
  inertia: 0.92,
  pointerTilt: 4,
  grayscaleAtEdge: 25,
  playVideosOnHover: true,
  pauseOnHover: false,
  forceAnimate: true
};

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

interface CardEntry {
  element: HTMLElement;
  angle: number;
  y: number;
  media: HTMLImageElement | HTMLVideoElement;
  type: string;
}

export default class HelixGallery {
  private root: HTMLElement;
  private options: Required<HelixGalleryOptions>;
  private items: HelixGalleryItem[];
  private rotation = 0;
  private velocity = 0;
  private targetTiltX = 0;
  private targetTiltZ = 0;
  private tiltX = 0;
  private tiltZ = 0;
  private pointer: { id: number; x: number; y: number } | null = null;
  private lastFrame = 0;
  private frameId = 0;
  private cards: CardEntry[] = [];
  private viewport!: HTMLDivElement;
  private stage!: HTMLDivElement;
  private resizeObserver: ResizeObserver | null = null;
  private destroyed = false;

  private onPointerDown!: (e: PointerEvent) => void;
  private onPointerMove!: (e: PointerEvent) => void;
  private onPointerUp!: (e: PointerEvent) => void;
  private onPointerLeave!: () => void;
  private onResize!: () => void;
  private onVisibilityChange!: () => void;

  constructor(root: HTMLElement, options: HelixGalleryOptions = {}) {
    if (!(root instanceof HTMLElement)) {
      throw new TypeError('HelixGallery expects a valid root HTMLElement.');
    }

    this.root = root;
    this.options = { ...DEFAULTS, ...options };
    const hardLimit = clamp(Number(this.options.maxItems) || 36, 1, 64);
    this.items = Array.isArray(this.options.items)
      ? this.options.items.slice(0, hardLimit)
      : [];

    if (!this.items.length) {
      throw new Error('HelixGallery needs at least one item in options.items.');
    }

    this.build();
    this.bindEvents();
    this.resize();

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(this.root);
    } else {
      window.addEventListener('resize', this.onResize);
    }

    this.frameId = requestAnimationFrame((time) => this.animate(time));
  }

  private build() {
    this.root.classList.add('helix-gallery');
    this.viewport = document.createElement('div');
    this.viewport.className = 'helix-viewport';
    this.viewport.setAttribute('role', 'region');
    this.viewport.setAttribute('aria-label', '3D perspective rotating image gallery');

    this.stage = document.createElement('div');
    this.stage.className = 'helix-stage';
    this.viewport.append(this.stage);
    this.root.replaceChildren(this.viewport);

    this.cards = this.items.map((item, index) => this.createCard(item, index));
    this.stage.append(...this.cards.map((entry) => entry.element));
  }

  private createCard(item: HelixGalleryItem, index: number): CardEntry {
    const card = document.createElement('article');
    card.className = 'helix-card';
    card.setAttribute('aria-label', item.alt || `Helix item ${index + 1}`);
    card.dataset.index = String(index);
    card.style.setProperty('--card-index', String(index));

    let media: HTMLImageElement | HTMLVideoElement;
    if (item.type === 'video') {
      media = document.createElement('video');
      media.muted = true;
      media.loop = true;
      media.playsInline = true;
      media.preload = 'none';
      if (item.poster) media.poster = item.poster;
      media.src = item.src;
      if (this.options.playVideosOnHover) {
        card.addEventListener('pointerenter', () => {
          (media as HTMLVideoElement).play().catch(() => {});
        });
        card.addEventListener('pointerleave', () => {
          (media as HTMLVideoElement).pause();
        });
      }
    } else {
      media = document.createElement('img');
      media.src = item.src;
      media.alt = item.alt || '';
      media.loading = 'lazy';
      media.decoding = 'async';
      media.draggable = false;
      if (item.objectPosition) media.style.objectPosition = item.objectPosition;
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
      type: item.type || 'image'
    };
  }

  private bindEvents() {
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

  private resize() {
    if (this.destroyed || !this.viewport) return;

    const bounds = this.root.getBoundingClientRect();
    const width = Math.max(320, bounds.width || window.innerWidth);
    const height = Math.max(300, bounds.height || window.innerHeight);
    const mobile = width < 640;

    const cardWidth = this.options.cardWidth === 'auto'
      ? clamp(width * (mobile ? 0.28 : 0.12), mobile ? 95 : 135, mobile ? 120 : 160)
      : Number(this.options.cardWidth);

    const cardHeight = this.options.cardHeight === 'auto'
      ? clamp(height * (mobile ? 0.28 : 0.26), mobile ? 125 : 175, mobile ? 155 : 210)
      : Number(this.options.cardHeight);

    const radius = this.options.radius === 'auto'
      ? clamp(width * (mobile ? 0.44 : 0.46), mobile ? 220 : 480, mobile ? 340 : 680)
      : Number(this.options.radius);

    this.viewport.style.perspective = `${this.options.perspective}px`;

    const turnsCount = Math.max(1, Number(this.options.turns) || 3);
    const perTurn = Math.max(2, this.items.length / turnsCount);
    const pitch = cardHeight * Number(this.options.verticalPitch || 0.28);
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

  private handlePointerDown(event: PointerEvent) {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    this.pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
    this.velocity = 0;
    this.viewport.classList.add('is-dragging');
    try {
      this.viewport.setPointerCapture(event.pointerId);
    } catch (_) {}
  }

  private handlePointerMove(event: PointerEvent) {
    const rect = this.viewport.getBoundingClientRect();
    const px = (event.clientX - rect.left) / Math.max(1, rect.width) - 0.5;
    const py = (event.clientY - rect.top) / Math.max(1, rect.height) - 0.5;

    if (this.pointer && this.pointer.id === event.pointerId) {
      const deltaX = event.clientX - this.pointer.x;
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

  private handlePointerUp(event: PointerEvent) {
    if (!this.pointer || this.pointer.id !== event.pointerId) return;
    this.pointer = null;
    this.viewport.classList.remove('is-dragging');
  }

  private handlePointerLeave() {
    if (!this.pointer) {
      this.targetTiltX = 0;
      this.targetTiltZ = 0;
    }
  }

  private updateCardFocus() {
    const edgeGray = Number(this.options.grayscaleAtEdge);
    this.cards.forEach((entry) => {
      const radians = ((entry.angle + this.rotation) * Math.PI) / 180;
      const frontness = clamp((Math.cos(radians) + 1) / 2, 0, 1);
      const grayscale = (1 - frontness) * edgeGray;
      const brightness = 0.82 + frontness * 0.28;
      // Keep front-facing 12-16 cards clearly visible & vibrant
      entry.element.style.opacity = String(0.45 + frontness * 0.55);
      entry.element.style.filter = `grayscale(${grayscale.toFixed(1)}%) brightness(${brightness.toFixed(2)})`;
      entry.element.style.zIndex = String(Math.round(frontness * 100));
    });
  }

  private animate(time: number) {
    if (this.destroyed) return;
    if (!this.lastFrame) this.lastFrame = time;
    const deltaMs = Math.min(48, time - this.lastFrame);
    this.lastFrame = time;
    const frameScale = deltaMs / 16.667;

    if (!document.hidden) {
      if (!this.pointer) {
        // Continuous auto-rotation constantly running in background
        const autoSpeed = Number(this.options.rotationSpeed) || 9.5;
        this.rotation += (autoSpeed * deltaMs) / 1000;

        if (Math.abs(this.velocity) > 0.015) {
          this.rotation += this.velocity * frameScale;
          this.velocity *= Math.pow(Number(this.options.inertia), frameScale);
        } else {
          this.velocity = 0;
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

  public destroy() {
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
      if (entry.type === 'video') (entry.media as HTMLVideoElement).pause();
    });
  }
}
