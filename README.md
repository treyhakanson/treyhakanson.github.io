# treyhakanson.com

My personal site: a React + three.js home page, plus a few older static pages.

## Develop

```bash
npm install
npm run dev        # http://localhost:5174
npm test
npm run build      # typecheck, then build to dist/
npm run preview    # serve dist/ locally
```

## Layout

- `src/` — the home page.
  - `data/links.ts` — name, title, social links and project cards.
  - `components/` — page sections, and `FoxStage`/`FoxCanvas`, which lazy-load the fox.
  - `fox/` — the 3D fox. There is no model file: `foxShape.ts` describes the
    head as one blended volume (plus where the paint goes), `surfaceNets.ts`
    meshes it into a single low-poly skin at load, and `buildFox.ts` adds the
    jaw, eyes and nose. `pose.ts` (expressions), `mood.ts` (which expression
    when) and `tracking.ts` (where it looks) are pure and unit-tested;
    `FoxScene.ts` ties them to the renderer.
- `public/` — copied verbatim to the site root: the older standalone pages
  (`wordwork.html`, `sightwords.html`, `vday.html`, `mothers-day-2024.html`),
  their assets, `CNAME` and the favicon.

In development, `__fox.force("happy")` in the browser console pins an
expression (`neutral`, `curious`, `surprised`, `happy`, `sleepy`; `null` to
release).

## Deploy

Pushing to `master` runs `.github/workflows/deploy.yml`, which tests, builds
and publishes `dist/` to GitHub Pages. The repository's Pages source must be
set to "GitHub Actions".

`/photography` and `/habit-tracker` are separate repositories published as
project pages under the same domain.
