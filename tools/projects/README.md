# Research articles

These are the English project pages linked from the multilingual homepage.
Edit the corresponding `tools/projects/<slug>.html.in` article. The plain-text
`h1` and `p.lead` supply the title and summary in link previews and search
metadata. The O VI article includes `$figure` to reuse the homepage plot and
its credit. Keep project names in `PROJECTS` aligned with the homepage IDs.

Run from the repository root after changing an article, the homepage plot,
or the shared assets and their versions.

```sh
python3 tools/projects/build.py
python3 tools/projects/build.py --check
```

Commit the generated `research/<slug>/index.html` pages. The generator
uses only the Python standard library and the site's existing HTML parser.

If a heading changes, also regenerate the 1200 × 630 social covers with
`node tools/projects/covers.cjs` after building. This optional authoring step
requires Playwright and a Chromium browser. To use an existing browser, set
`CHROMIUM_PATH` to its executable. The renderer uses the site's local fonts
and sky background. Check and commit the resulting `preview.jpg` files.
