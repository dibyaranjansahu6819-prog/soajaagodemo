/*
  Kinetic Image Grid Background
  - 60 tiles on desktop and 20 on smaller screens
  - Random tile positions and rotations
  - Random staggered entrance
  - Independent, continuous floating animations

  Replace the sample paths below with your own local image paths.
  Example: "./assets/images/my-photo.webp"
*/

const IMAGE_POOL = [
  "./assets/images/image-01.svg",
  "./assets/images/image-02.svg",
  "./assets/images/image-03.svg",
  "./assets/images/image-04.svg",
  "./assets/images/image-05.svg",
  "./assets/images/image-06.svg",
  "./assets/images/image-07.svg",
  "./assets/images/image-08.svg",
  "./assets/images/image-09.svg",
  "./assets/images/image-10.svg",
  "./assets/images/image-11.svg",
  "./assets/images/image-12.svg"
];

const DESKTOP_IMAGE_COUNT = 60;
const MOBILE_IMAGE_COUNT = 20;
const container = document.querySelector(".image-bg");

if (!container) {
  console.warn('Kinetic Image Grid: could not find an element with class ".image-bg".');
} else if (!window.gsap) {
  console.error("Kinetic Image Grid: GSAP did not load. Check your internet connection or GSAP script tag.");
} else if (IMAGE_POOL.length === 0) {
  console.warn("Kinetic Image Grid: add at least one image path to IMAGE_POOL in js/app.js.");
} else {
  const random = gsap.utils.random;
  const media = gsap.matchMedia();

  // Rebuild the image layer automatically when the viewport crosses the breakpoint.
  media.add(
    {
      isMobile: "(max-width: 767px)",
      isDesktop: "(min-width: 768px)",
      reduceMotion: "(prefers-reduced-motion: reduce)"
    },
    (context) => {
      const { isMobile, reduceMotion } = context.conditions;
      const imageCount = isMobile ? MOBILE_IMAGE_COUNT : DESKTOP_IMAGE_COUNT;
      const images = [];

      container.replaceChildren();

      // Repeat the supplied image pool when fewer than 60 unique files are provided.
      for (let index = 0; index < imageCount; index += 1) {
        const image = document.createElement("img");
        image.className = "item";
        image.src = IMAGE_POOL[index % IMAGE_POOL.length];
        image.alt = "";
        image.draggable = false;
        image.decoding = "async";

        container.appendChild(image);
        images.push(image);

        gsap.set(image, {
          left: `${random(2, 98)}%`,
          top: `${random(3, 97)}%`,
          xPercent: -50,
          yPercent: -50,
          rotation: random(-15, 15),
          scale: random(0.72, 1.16)
        });
      }

      // Respect the visitor's reduced-motion accessibility preference.
      if (reduceMotion) {
        gsap.set(images, { autoAlpha: 0.48 });
        return () => {
          container.replaceChildren();
        };
      }

      // Bring tiles into view in a randomized stagger.
      gsap.from(images, {
        autoAlpha: 0,
        y: 60,
        scale: 0.8,
        rotation: () => random(-10, 10),
        duration: 1.2,
        ease: "back.out(1.4)",
        stagger: {
          amount: 1.8,
          from: "random"
        },
        onComplete: () => {
          // Each tile gets its own duration and movement range.
          images.forEach((image) => {
            gsap.to(image, {
              x: () => random(-24, 24),
              y: () => random(-30, 30),
              rotation: () => random(-11, 11),
              duration: () => random(4, 9),
              repeat: -1,
              yoyo: true,
              repeatRefresh: true,
              ease: "sine.inOut",
              delay: () => random(0, 1.5)
            });
          });
        }
      });

      // Clean up the old tiles and animations when the responsive query changes.
      return () => {
        gsap.killTweensOf(images);
        container.replaceChildren();
      };
    }
  );
}
