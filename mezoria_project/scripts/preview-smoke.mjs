import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const app = readFileSync("src/App.tsx", "utf8");
const routes = [...app.matchAll(/<Route\s+path="([^"]+)"/g)]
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
    assert.match(response.headers.get("content-type") || "", /text\/html/i, "Route " + route + " did not return HTML");
    const html = await response.text();
    assert.match(html, /<div id="root"><\/div>/, "Route " + route + " is missing the React root mount");
  }

  const home = await fetch(origin);
  const html = await home.text();
  const assets = [...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g)].map((match) => match[1]);
  assert.ok(assets.some((asset) => asset.endsWith(".js")), "Built HTML does not reference a JavaScript bundle");
  for (const asset of assets) {
    const response = await fetch(new URL(asset, origin));
    assert.equal(response.status, 200, "Built asset " + asset + " returned HTTP " + response.status);
  }

  console.log("Production preview HTTP smoke test passed: " + routes.length + " SPA routes and " + assets.length + " built assets.");
} finally {
  server.kill("SIGTERM");
}
