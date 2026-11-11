# Integration checklist

- [ ] Confirm the project is React-based and identify the Active Missions component.
- [ ] Confirm whether `gsap` is already installed.
- [ ] Add the hook and import it from the Active Missions component.
- [ ] Attach the returned ref to the section/grid wrapping only the mission cards.
- [ ] Add `mission-card` to each existing card root without removing current classes.
- [ ] Keep all card content, data, design, buttons and handlers intact.
- [ ] Confirm ScrollTrigger starts at `top 82%` and `once: true`.
- [ ] Confirm reduced-motion preference skips the animation while leaving cards visible.
- [ ] Confirm the GSAP context is reverted on cleanup.
- [ ] Test scroll entry, stagger, settling, mobile layout, hover states and button clicks.
- [ ] Run the project's lint/type-check/build commands and report actual results.
