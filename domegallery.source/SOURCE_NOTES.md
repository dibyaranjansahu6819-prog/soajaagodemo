# Source notes

The official React Bits JS-CSS registry item was reviewed at:
https://reactbits.dev/r/DomeGallery-JS-CSS.json

The official component documentation was reviewed at:
https://reactbits.dev/components/dome-gallery

The registry declares `@use-gesture/react@^10.2.27`. This package intentionally replaces that gesture hook with native Pointer Events, so it can be copied into a React project without installing an additional runtime dependency. The 3D tile layout, configurable dome geometry, drag rotation, inertia, edge vignette, and image enlargement behavior are implemented in the included source files.
