"use client";

import { useRef } from "react";
import { useJaagoTextAnimations } from "../animations/useJaagoTextAnimations";

/** Example only: merge these attributes into the existing JAAGO landing page. */
export default function JaagoLandingTextExample() {
  const landingRef = useRef(null);
  useJaagoTextAnimations(landingRef);

  return (
    <main ref={landingRef}>
      <section className="hero">
        <h1 aria-label="Small Acts, Bigger Tomorrow">
          <span className="jaago-sr-only">Small Acts, Bigger Tomorrow</span>
          <span
            className="jaago-typewriter"
            data-typewriter
            data-typewriter-text="Small Acts, Bigger Tomorrow"
            aria-hidden="true"
          >
            Small Acts, Bigger Tomorrow
          </span>
        </h1>
        <p>Be the change. Join an initiative near you.</p>
      </section>

      <section className="landing-section">
        <h2 data-word-slide>See the change you can create</h2>
        <p>Keep existing section content and components unchanged.</p>
      </section>

      <section className="landing-section">
        <h2 data-word-slide>Every action creates an impact</h2>
        <p>Use the same attribute on other plain-text section headings.</p>
      </section>
    </main>
  );
}
