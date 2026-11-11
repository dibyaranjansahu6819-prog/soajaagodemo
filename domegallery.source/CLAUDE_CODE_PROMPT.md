# Claude Code Prompt: Add the official DomeGallery using the existing DriftWall images

You are working inside my existing React project. Add the **React Bits DomeGallery (JS-CSS)** component and make it display the **exact same images already used by my DriftWall component**.

Official component details:
- Docs: https://reactbits.dev/components/dome-gallery
- Exact JS-CSS registry item: https://reactbits.dev/r/DomeGallery-JS-CSS.json
- Install command: `npx shadcn@latest add @react-bits/DomeGallery-JS-CSS`

## 1. Find and reuse the DriftWall images first

1. Inspect the project and locate the existing DriftWall implementation. Search for `DriftWall`, `drift-wall`, `KineticImageGrid`, `assets/images`, image arrays, and `import.meta.glob` declarations.
2. Trace exactly where DriftWall gets its images. Reuse the same image references, asset paths, imports, and ordering for DomeGallery. Prefer reusing the existing image array/module directly rather than maintaining a second list.
3. If DriftWall uses local files in `src/assets/images`, `src/assets`, or `public`, reference those same files. Do not download, generate, replace, rename, duplicate, or invent images.
4. Do not use DomeGallery's sample Unsplash images once the real DriftWall collection has been found.
5. If DriftWall builds its image list with `import.meta.glob`, follow the same pattern and preserve its filtering and sorting behavior.

## 2. Install the official component source

1. Check the existing project structure and `components.json` first. Do not overwrite or reset project configuration.
2. Add the component with:

   ```bash
   npx shadcn@latest add @react-bits/DomeGallery-JS-CSS
   ```

3. Read the installed source and confirm its actual import path. The official registry declares `@use-gesture/react@^10.2.27`; make sure this dependency is present if the CLI did not install it automatically.
4. Keep the JavaScript + plain CSS variant. Do not convert the project to TypeScript or Tailwind.
5. If the CLI/registry cannot be used in this project, use the self-contained fallback files from this ZIP: `src/components/DomeGallery.jsx` and `src/components/DomeGallery.css`. That fallback uses native pointer events and does not need `@use-gesture/react`.

## 3. Wire it into the right place

1. Pass the existing DriftWall image collection to DomeGallery using its `images` prop. The component accepts URL strings or objects shaped like `{ src, alt }`. Normalize the existing collection only as needed, without changing which images it contains.
2. Render DomeGallery in the gallery section where DriftWall is currently shown, unless I specify a different location. Replace only that gallery rendering. Preserve surrounding page layout, headings, spacing, navigation, and all unrelated sections.
3. Do not remove DriftWall from other places where it is still used.
4. Give the component wrapper a real size. For a full-screen placement use `width: 100%` and `height: 100vh`. For a section placement, use a responsive height that fits the existing design.
5. Keep the existing site's visual language. Do not add a new background, border, card, heading, or unrelated animation unless the surrounding design already calls for it.

## 4. Reference usage

```jsx
import DomeGallery from './components/DomeGallery';

export default function GallerySection({ driftWallImages }) {
  return (
    <div style={{ width: '100%', height: '100vh' }}>
      <DomeGallery images={driftWallImages} />
    </div>
  );
}
```

Use the actual DriftWall array/module found in the repo, not the placeholder prop above.

## 5. Quality checks

- Preserve all existing routes, sections, interactions, and responsive behavior outside the requested gallery.
- Confirm every DomeGallery image comes from the same DriftWall collection. No demo Unsplash image should remain in the integrated gallery.
- Confirm drag-to-rotate, inertia, click-to-enlarge, Escape-to-close, and mobile pointer/touch interaction work.
- Check that the dome is not clipped by an ancestor with unintended `overflow: hidden`, and that its wrapper has a real height.
- Run the project's existing build command and fix integration errors without making unrelated changes.
- At the end, report the files changed, the exact DriftWall image source reused, whether the official registry component or ZIP fallback was used, and the build result.
