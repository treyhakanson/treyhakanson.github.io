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
  - `fox/` — the 3D fox. `fox.glb` is the model, and `buildFox.ts` loads it
    and adds the smiling eyes and blush. `pose.ts` (expressions), `mood.ts`
    (which expression when) and `tracking.ts` (where it looks) are pure and
    unit-tested; `FoxScene.ts` ties them to the renderer.
- `tools/fox/build_fox.py` — generates the fox model in Blender (see below).
- `public/` — copied verbatim to the site root: the older standalone pages
  (`wordwork.html`, `sightwords.html`, `vday.html`, `mothers-day-2024.html`),
  their assets, `CNAME` and the favicon.

In development, `__fox.force("happy")` in the browser console pins an
expression (`neutral`, `curious`, `surprised`, `happy`, `sleepy`; `null` to
release).

## Editing the fox model

`src/fox/fox.glb` is generated, not hand-edited. The source is
`tools/fox/build_fox.py`: a low-poly cage (rings lofted from skull to snout,
with ears and cheek fur extruded from it), smoothed by subdivision, coloured
per face, with shape keys for the ears and a hinged jaw. To change the model,
edit the numbers at the top of that file, then run this in Blender's Python
console (Blender 5.1+):

```python
ns = {}
exec(open("tools/fox/build_fox.py").read(), ns)   # use the full path
scene = ns["build"]()                              # rebuilds the "Fox" scene
ns["preview"](scene, "/tmp")                       # optional: renders three views
ns["export"](scene, "src/fox/fox.glb")             # full path again
ns["build"]()                                      # restore the editable cage
```

The favicon is a still of the same model: after `preview`, run
`ns["icon"](scene, "/tmp")` and copy `fox_icon_192.png` to
`public/favicon.png`. `public/favicon.ico` holds the 32px and 16px versions.

## Deploy

Pushing to `master` runs `.github/workflows/deploy.yml`, which tests, builds
and publishes `dist/` to GitHub Pages. The repository's Pages source must be
set to "GitHub Actions".

`/photography` and `/habit-tracker` are separate repositories published as
project pages under the same domain.
