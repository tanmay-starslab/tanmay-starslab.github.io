// Optional authoring task. Use Playwright and a local Chromium browser when
// a project heading changes. No network requests or build dependency in CI.
const { chromium } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const root = path.resolve(__dirname, "../..");

async function main() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
    // file:// access to the shared fonts and sky. The site scripts are never run.
    await page.goto(pathToFileURL(path.join(root, "assets/css/project.css")).href);
    await page.setContent(`
      <link rel="stylesheet" href="site.css">
      <style>
        body { padding: 70px 82px; display: grid; grid-template-rows: auto 1fr auto;
          background: linear-gradient(90deg, #03050beb, #080e1c80), url(../../images/cosmic-bg.webp) center/cover; }
        body::before, body::after { content: none; }
        h1 { align-self: center; font-size: 84px; line-height: 1.1; }
        header { font: 600 41px var(--font-display); }
        footer { font: 450 24px var(--font-mono); letter-spacing: 0.05em; color: var(--accent); }
      </style>
      <header>Tanmay Singh</header><h1></h1><footer>ASTROPHYSICS · ARIZONA STATE UNIVERSITY</footer>`);
    const research = path.join(root, "research");
    for (const slug of fs.readdirSync(research)) {
      const article = path.join(research, slug, "index.html");
      if (!fs.existsSync(article)) continue;
      const title = fs.readFileSync(article, "utf8").match(/<h1>([^<]+)<\/h1>/)[1];
      await page.locator("h1").evaluate((el, text) => el.textContent = text, title);
      await page.evaluate(() => document.fonts.ready);
      if (await page.evaluate(() => document.body.scrollHeight > innerHeight)) {
        throw new Error("Adjust the cover heading for " + slug);
      }
      await page.screenshot({ path: path.join(research, slug, "preview.jpg"), quality: 90 });
    }
  } finally {
    await browser.close();
  }
}
main().catch(err => { console.error(err); process.exitCode = 1; });
