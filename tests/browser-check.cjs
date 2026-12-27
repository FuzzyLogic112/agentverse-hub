const { chromium } = require("playwright");
const assert = require("node:assert/strict"),
  path = require("node:path"),
  fs = require("node:fs");
const root = path.resolve(".");
const errors = [];
async function run() {
  const b = await chromium.launch({
    headless: true,
    args: ["--enable-unsafe-swiftshader"],
  });
  async function page(
    f = "index.html",
    width = 860,
    initial = {},
    tz = "Asia/Shanghai",
  ) {
    let p = await b.newPage({
      viewport: { width, height: 800 },
      timezoneId: tz,
      reducedMotion: "reduce",
    });
    p.setDefaultTimeout(15000);
    p.on("pageerror", (e) => errors.push(e.message));
    // Serve only repository files. Block external scripts and network calls.
    await p.route("**/*", (route) => {
      let url = new URL(route.request().url());
      let file = path.resolve(root, "." + decodeURIComponent(url.pathname));
      if (
        url.hostname !== "localhost" ||
        !file.startsWith(root + path.sep) ||
        !fs.existsSync(file) ||
        !fs.statSync(file).isFile()
      )
        return route.abort();
      return route.fulfill({ path: file });
    });
    await p.addInitScript((values) => {
      for (const [k, v] of Object.entries(values)) localStorage.setItem(k, v);
    }, initial);
    await p.goto("http://localhost/" + f);
    return p;
  }
  try {
    let p = await page("index.html", 1280, {
      "agentverse-saved": "{",
      "agentverse-stacks-v2": "[null]",
    });
    assert((await p.locator("article").count()) >= 10);
    const ids = await p
      .locator(".resource-row")
      .evaluateAll((rows) => rows.slice(0, 2).map((x) => x.dataset.resource));
    assert.equal(ids.length, 2);
    await p.evaluate((ids) => {
      localStorage.setItem(
        "agentverse-compare-v2",
        JSON.stringify(["missing", ids[0], ids[0], ids[1]]),
      );
    }, ids);
    await p.reload();
    assert.equal(await p.locator("#compare-count").textContent(), "2");
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
}
run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
