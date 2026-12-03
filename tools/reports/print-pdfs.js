/* Prints report pages to PDF with Chromium.

     node tools/reports/print-pdfs.js <dir> <page>:<Name> [<page>:<Name> ...]

   Each <dir>/<page>.html becomes <dir>/<Name>.pdf. The page's own @page rule
   sets the paper (Letter, portrait or landscape). */
const path = require("path");

function loadPlaywright() {
  for (const id of ["playwright", "playwright-core"]) {
    try { return require(id); } catch (_) { /* try the next */ }
  }
  throw new Error("playwright not found: run `npm i playwright` (and `npx playwright install chromium`)");
}

(async () => {
  const [dir, ...jobs] = process.argv.slice(2);
  if (!dir || !jobs.length) { console.error("usage: print-pdfs.js <dir> <page>:<Name> ..."); process.exit(2); }
  const { chromium } = loadPlaywright();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    for (const job of jobs) {
      const [html, name] = job.split(":");
      await page.goto("file://" + path.resolve(dir, html + ".html"), { waitUntil: "networkidle" });
      await page.pdf({ path: path.resolve(dir, name + ".pdf"), format: "Letter", printBackground: true, preferCSSPageSize: true });
    }
  } finally {
    await browser.close();
  }
})();
