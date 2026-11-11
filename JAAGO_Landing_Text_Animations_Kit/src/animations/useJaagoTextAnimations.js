"use client";

import { useLayoutEffect } from "react";
import { gsap } from "gsap";
import { SplitText } from "gsap/SplitText";
import { TextPlugin } from "gsap/TextPlugin";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import "./jaagoTextAnimations.css";

gsap.registerPlugin(SplitText, TextPlugin, ScrollTrigger);

/**
 * Adds JAAGO's hero typewriter and landing-page word-slide animations.
 * Attach rootRef to the landing-page wrapper. Mark the hero text with
 * [data-typewriter] and plain section headings with [data-word-slide].
 */
export function useJaagoTextAnimations(rootRef) {
  useLayoutEffect(() => {
    const root = rootRef?.current;
    if (!root) return undefined;

    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    const splitInstances = [];
    const context = gsap.context(() => {
      const hero = root.querySelector("[data-typewriter]");
      if (hero) {
        const finalText =
          hero.getAttribute("data-typewriter-text") || hero.textContent.trim();

        if (prefersReducedMotion) {
          hero.textContent = finalText;
        } else {
          // Start with a stable text box so the hero layout does not collapse.
          hero.textContent = "";
          gsap.to(hero, {
            duration: 2,
            text: { value: finalText, delimiter: "" },
            ease: "none",
            delay: 0.2,
            overwrite: "auto",
          });
        }
      }

      const headings = root.querySelectorAll("[data-word-slide]");
      headings.forEach((heading) => {
        if (prefersReducedMotion) return;

        const split = SplitText.create(heading, {
          type: "words",
          wordsClass: "jaago-animated-word",
          aria: "auto",
          autoSplit: true,
          onSplit(self) {
            return gsap.from(self.words, {
              opacity: 0,
              y: 40,
              rotation: 5,
              transformOrigin: "50% 100%",
              transformPerspective: 600,
              duration: 0.6,
              stagger: 0.1,
              ease: "power3.out",
              scrollTrigger: {
                trigger: heading,
                start: "top 85%",
                once: true,
              },
            });
          },
        });
        splitInstances.push(split);
      });
    }, root);

    return () => {
      splitInstances.forEach((split) => split.revert());
      context.revert();
    };
  }, [rootRef]);
}
