import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import './KineticImageGrid.css';

const KINETIC_IMAGES = [
  '/images/kinetic/Picsart_26-11-06_12-30-24-765.webp',
  '/images/kinetic/Picsart_26-11-06_12-30-49-204.webp',
  '/images/kinetic/Picsart_26-11-06_12-31-06-499.webp',
  '/images/kinetic/Picsart_26-11-06_12-31-31-535.webp',
  '/images/kinetic/Picsart_26-11-06_12-31-52-147.webp',
  '/images/kinetic/Picsart_26-11-06_12-32-08-527.webp',
  '/images/kinetic/Picsart_26-11-06_12-32-25-194.webp',
  '/images/kinetic/Picsart_26-11-06_12-32-49-141.webp',
  '/images/kinetic/Picsart_26-11-06_12-33-06-289.webp',
  '/images/kinetic/Picsart_26-11-06_12-33-19-347.webp',
  '/images/kinetic/Picsart_26-11-06_12-33-34-074.webp',
  '/images/kinetic/Picsart_26-11-06_12-33-50-079.webp',
  '/images/kinetic/Picsart_26-11-06_12-34-12-730.webp',
  '/images/kinetic/Picsart_26-11-06_12-34-26-959.webp',
  '/images/kinetic/Picsart_26-11-06_12-34-43-719.webp',
  '/images/kinetic/Picsart_26-11-06_12-35-18-529.webp',
  '/images/kinetic/Picsart_26-11-06_12-35-31-552.webp',
  '/images/kinetic/Picsart_26-11-06_12-35-42-852.webp',
  '/images/kinetic/Picsart_26-11-06_13-07-36-241.webp',
  '/images/kinetic/Picsart_26-11-06_13-07-52-562.webp',
  '/images/kinetic/Picsart_26-11-06_13-08-09-046.webp',
  '/images/kinetic/Picsart_26-11-06_13-08-57-536.webp',
  '/images/kinetic/Picsart_26-11-06_13-09-09-581.webp',
  '/images/kinetic/Picsart_26-11-06_13-09-26-380.webp',
  '/images/kinetic/Picsart_26-11-06_13-09-47-879.webp',
  '/images/kinetic/Picsart_26-11-06_13-10-03-034.webp',
  '/images/kinetic/Picsart_26-11-06_13-10-17-767.webp',
  '/images/kinetic/Picsart_26-11-06_13-10-55-272.webp',
  '/images/kinetic/Picsart_26-11-06_13-11-12-466.webp',
  '/images/kinetic/Picsart_26-11-06_13-11-25-968.webp',
  '/images/kinetic/Picsart_26-11-06_13-11-53-034.webp',
  '/images/kinetic/Picsart_26-11-06_13-12-06-574.webp',
  '/images/kinetic/Picsart_26-11-06_13-12-19-493.webp',
  '/images/kinetic/Picsart_26-11-06_13-12-36-991.webp',
  '/images/kinetic/Picsart_26-11-06_13-12-49-937.webp',
  '/images/kinetic/Picsart_26-11-06_13-13-11-343.webp',
  '/images/kinetic/Picsart_26-11-06_13-13-24-357.webp',
  '/images/kinetic/Picsart_26-11-06_13-13-46-295.webp',
  '/images/kinetic/Picsart_26-11-06_13-14-17-689.webp',
  '/images/kinetic/Picsart_26-11-06_13-14-30-201.webp',
  '/images/kinetic/Picsart_26-11-06_13-14-46-076.webp',
  '/images/kinetic/Picsart_26-11-06_13-15-04-769.webp',
  '/images/kinetic/Picsart_26-11-06_13-15-15-118.webp',
  '/images/kinetic/Picsart_26-11-06_13-15-29-926.webp',
  '/images/kinetic/Picsart_26-11-06_13-15-43-970.webp',
  '/images/kinetic/Picsart_26-11-06_13-16-03-056.webp',
  '/images/kinetic/Picsart_26-11-06_13-16-18-086.webp',
  '/images/kinetic/Picsart_26-11-06_13-16-32-680.webp',
  '/images/kinetic/Picsart_26-11-06_13-16-53-829.webp',
  '/images/kinetic/Picsart_26-11-06_13-17-13-644.webp',
  '/images/kinetic/Picsart_26-11-06_13-17-27-698.webp',
  '/images/kinetic/Picsart_26-11-06_13-17-42-758.webp',
  '/images/kinetic/Picsart_26-11-06_13-17-57-996.webp',
  '/images/kinetic/Picsart_26-11-06_13-18-13-438.webp'
];

interface KineticImageGridProps {
  className?: string;
}

export default function KineticImageGrid({ className = '' }: KineticImageGridProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const DESKTOP_COUNT = 48;
    const MOBILE_COUNT = 18;
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const ctx = gsap.context(() => {
      const isMobile = window.innerWidth < 768;
      const count = isMobile ? MOBILE_COUNT : DESKTOP_COUNT;
      const images: HTMLImageElement[] = [];

      container.replaceChildren();

      for (let i = 0; i < count; i++) {
        const img = document.createElement('img');
        img.className = 'kinetic-tile';
        img.src = KINETIC_IMAGES[i % KINETIC_IMAGES.length];
        img.alt = '';
        img.draggable = false;
        img.decoding = 'async';

        container.appendChild(img);
        images.push(img);

        const left = gsap.utils.random(2, 96);
        const top = gsap.utils.random(4, 94);
        const rot = gsap.utils.random(-14, 14);
        const scale = gsap.utils.random(0.68, 1.05);

        gsap.set(img, {
          left: `${left}%`,
          top: `${top}%`,
          xPercent: -50,
          yPercent: -50,
          rotation: rot,
          scale
        });
      }

      if (reduceMotion) {
        gsap.set(images, { autoAlpha: 0.38 });
        return;
      }

      gsap.from(images, {
        autoAlpha: 0,
        y: 40,
        scale: 0.75,
        rotation: () => gsap.utils.random(-8, 8),
        duration: 1.1,
        ease: 'back.out(1.4)',
        stagger: {
          amount: 1.5,
          from: 'random'
        },
        onComplete: () => {
          images.forEach((img) => {
            gsap.to(img, {
              x: () => gsap.utils.random(-20, 20),
              y: () => gsap.utils.random(-24, 24),
              rotation: () => gsap.utils.random(-9, 9),
              duration: () => gsap.utils.random(4.5, 8.5),
              repeat: -1,
              yoyo: true,
              repeatRefresh: true,
              ease: 'sine.inOut',
              delay: () => gsap.utils.random(0, 1.2)
            });
          });
        }
      });
    }, container);

    return () => {
      ctx.revert();
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className={`kinetic-image-grid${className ? ` ${className}` : ''}`}
      aria-hidden="true"
    />
  );
}
