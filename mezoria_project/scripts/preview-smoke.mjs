import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const app = readFileSync("src/App.tsx", "utf8");
const routes = [...app.matchAll(/<Route\\s+path="([^"]+)"/g)]
  .map((match) => match[1])
  .filter((route) => route !== "*");
const port = 4178;
const origin = "http://127.0.0.1:" + port;
const server = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "preview", "--host", "127.0.0.1", "--port", String(port), "--strictPort"], {
  stdio: "ignore",
  env: { ...process.env, NO_COLOR: "1" },
});

try {
  let ready = false;
  for (let attempt = 0; attempt < 40; attempt += 1) {
    if (server.exitCode !== null) throw new Error("Vite preview exited with code " + server.exitCode);
    try {
      const response = await fetch(origin);
      if (response.ok) { ready = true; break; }
    } catch { /* Wait for the preview server to bind. */ }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  assert.ok(ready, "Vite preview did not become ready within 20 seconds");

  for (const route of routes) {
    const response = await fetch(new URL(route, origin));
    assert.equal(response.status, 200, "Route " + route + " returned HTTP " + response.status);
    assert.match(response.headers.get("content-type") || "", /text\\/html/i, "Route " + route + " did not return HTML");
    const html = await response.text();
    assert.match(html, /<div id="root"><\\/div>/, "Route " + route + " is missing the React root mount");
  }

  const home = await fetch(origin);
  assert.equal(home.status, 200, "Homepage did not return HTTP 200");
  const html = await home.text();
  assert.match(html, /<html lang="en">/, "Built HTML is missing its document language");
  assert.match(html, /<title>MÉZORIA — Learn, Create, Grow<\\/title>/, "Built HTML is missing the branded title");
  assert.match(html, /name="description" content="[^"]{40,}"/, "Built HTML is missing a useful meta description");
  assert.match(html, /name="robots" content="index, follow/, "Public homepage is not marked indexable");
  assert.match(html, /property="og:image" content="\\/og-cover\\.svg"/, "Open Graph image metadata is missing");
  assert.match(html, /name="twitter:card" content="summary_large_image"/, "Twitter card metadata is missing");

  const assets = [...html.matchAll(/(?:src|href)="([^"]+\\.(?:js|css))"/g)].map((match) => match[1]);
  assert.ok(assets.some((asset) => asset.endsWith(".js")), "Built HTML does not reference a JavaScript bundle");
  for (const asset of assets) {
    const response = await fetch(new URL(asset, origin));
    assert.equal(response.status, 200, "Built asset " + asset + " returned HTTP " + response.status);
    const type = response.headers.get("content-type") || "";
    assert.match(type, asset.endsWith(".js") ? /javascript|ecmascript/i : /text\\/css/i, "Built asset " + asset + " has an unexpected content type");
  }

  for (const asset of ["/favicon.svg", "/og-cover.svg"]) {
    const response = await fetch(new URL(asset, origin));
    assert.equal(response.status, 200, asset + " is missing from the production build");
    assert.match(response.headers.get("content-type") || "", /image\\/svg\\+xml/i, asset + " is not served as SVG");
    assert.match(await response.text(), /<svg[\\s>]/i, asset + " does not contain SVG markup");
  }

  const robots = await fetch(new URL("/robots.txt", origin));
  assert.equal(robots.status, 200, "robots.txt is missing from the production build");
  const robotsText = await robots.text();
  assert.match(robotsText, /User-agent:\\s*\\*/, "robots.txt is missing its user-agent rule");
  for (const privatePath of ["/admin", "/dashboard", "/checkout", "/login", "/register", "/forgot-password"]) {
    assert.match(robotsText, new RegExp("Disallow:\\\\s*" + privatePath.replaceAll("/", "\\\\/")), "robots.txt does not disallow " + privatePath);
  }

  const fallback = await fetch(new URL("/__mezoria_spa_fallback_probe__", origin));
  assert.equal(fallback.status, 200, "Unknown client-side path did not receive the SPA fallback");
  assert.match(await fallback.text(), /<div id="root"><\\/div>/, "SPA fallback did not return the application shell");

  console.log("Production preview HTTP smoke test passed: " + routes.length + " registered SPA routes, " + assets.length + " built assets, SEO metadata, public SVG assets, robots.txt and SPA fallback.");
} finally {
  server.kill("SIGTERM");
}
