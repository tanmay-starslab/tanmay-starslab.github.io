# Tanmay Singh Academic Website

Static GitHub Pages website for `https://tanmaysingh.uk/` (custom domain, DNS and proxy on Cloudflare; `tanmay-starslab.github.io` redirects here).

The live site is a custom one-page academic astrophysics portfolio adapted from the BootstrapMade SnapFolio visual direction. It is served directly from the repository root with `.nojekyll`; the old AcademicPages/Jekyll source files are retained only as content/archive references unless explicitly removed.

## Current Site Structure

- `index.html` - main one-page academic website.
- `useful-links.html` - static Useful Links page migrated from the old website.
- `assets/css/snapfolio-astro.css` - custom dark astrophysics UI, responsive layout, glass panels, mobile navigation, and background layers.
- `assets/js/snapfolio-astro.js` - navigation behavior, intro transition, reveal effects, timeline progress, and interactive star/cosmic-web canvas.
- `assets/vendor/` - Bootstrap and Bootstrap Icons assets used by the static pages.
- `images/headshot_tanmay.jpeg` - profile photo used in the sidebar and hero.
- `images/cosmic-bg.webp` - fixed full-viewport nebula background layer.
- `images/project-site.webp`, `images/project-solar.webp`, `images/project-waves.webp` - project-card visual textures.
- `files/cv.pdf` - linked CV.

## Shared styles

Edit `assets/css/snapfolio-astro.css`, `light-theme.css` or `dark-theme.css`,
then run `python3 tools/build_css.py` before previewing. Commit the generated
`assets/css/site.css` alongside the sources. Both pages use this compact
stylesheet in every language. The [font notes](assets/fonts/README.md)
cover rebuilding the common glyph files when changing the typefaces.

## Local Preview

From the repository root:

```bash
python3 -m http.server 8000
```

Open:

```text
http://localhost:8000/
http://localhost:8000/useful-links.html
```

If port `8000` is already in use:

```bash
python3 -m http.server 8001
```

## Deployment

GitHub Pages is configured to serve from:

```text
branch: master
path: /
```

Typical update flow:

```bash
git status
git add <changed files>
git commit -m "Describe the website update"
git push origin website-redesign-snapfolio-astro
gh pr create --base master --head website-redesign-snapfolio-astro
gh pr merge <PR number> --merge
```

After merge, check Pages:

```bash
gh api repos/tanmay-starslab/tanmay-starslab.github.io/pages
```

## Notes

- Keep the BootstrapMade credit in the footer unless a paid license allows removal.
- Do not edit generated `_site/` output as the source of truth.
- Do not reintroduce demo AcademicPages publications, talks, or portfolio items as real content.
- Prefer root static pages and the SnapFolio assets for future visible website changes.
