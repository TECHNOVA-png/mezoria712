import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, extname, join, resolve } from "node:path";
import assert from "node:assert/strict";

const root = resolve(process.cwd(), "src");
const sourceFiles = [];
function walk(directory) {
  for (const entry of readdirSync(directory)) {
    const path = join(directory, entry);
    if (statSync(path).isDirectory()) walk(path);
    else if (/\.(ts|tsx|js|jsx)$/.test(entry) && !/\.d\.ts$/.test(entry)) sourceFiles.push(path);
  }
}
walk(root);

const extensions = [".ts", ".tsx", ".js", ".jsx", ".json"];
const missingImports = [];
const emptyImports = [];
for (const file of sourceFiles) {
  const source = readFileSync(file, "utf8");
  const imports = [...source.matchAll(/(?:from\s*|import\s*)["'](\.{1,2}\/[^"']+)["']/g)];
  for (const [, specifier] of imports) {
    const base = resolve(dirname(file), specifier);
    const candidates = [base, ...extensions.map((extension) => base + extension), ...extensions.map((extension) => join(base, "index" + extension))];
    const match = candidates.find((candidate) => {
      try { return statSync(candidate).isFile(); } catch { return false; }
    });
    if (!match) missingImports.push(`${file.replace(root + "/", "")} -> ${specifier}`);
    else if (statSync(match).size === 0) emptyImports.push(`${file.replace(root + "/", "")} -> ${specifier}`);
  }
}

const appPath = join(root, "App.tsx");
const app = readFileSync(appPath, "utf8");
const routePaths = [...app.matchAll(/<Route\s+path="([^"]+)"/g)].map((match) => match[1]);
const requiredRoutes = [
  "/", "/shop", "/product/:slug", "/certificate/:code",
  "/academy", "/academy/:slug/enrol", "/academy/:slug",
  "/services", "/blog", "/blog/:slug", "/community", "/affiliate", "/seller-onboarding-preview",
  "/projects", "/work-with-us", "/contact",
  "/login", "/register", "/forgot-password", "/cart", "/checkout",
  "/dashboard", "/downloads", "/orders", "/membership", "/notifications",
  "/profile", "/settings", "/support", "/my-services", "/admin",
  "/shipping", "/privacy", "/terms", "/refund", "/cookies", "*",
];
const missingRoutes = requiredRoutes.filter((route) => {
  if (route === "/admin") return !routePaths.some((registered) => registered === "/admin" || registered === "/admin/:section?/:tool?");
  return !routePaths.includes(route);
});
const duplicateRoutes = routePaths.filter((route, index) => routePaths.indexOf(route) !== index);

assert.equal(missingImports.length, 0, `Unresolved relative imports:\n${missingImports.join("\n")}`);
assert.equal(emptyImports.length, 0, `Imports resolve to empty files:\n${emptyImports.join("\n")}`);
assert.equal(missingRoutes.length, 0, `Required routes missing:\n${missingRoutes.join(", ")}`);
assert.equal(duplicateRoutes.length, 0, `Duplicate route paths:\n${duplicateRoutes.join(", ")}`);

console.log(`Route/import audit passed: ${sourceFiles.length} source files, ${routePaths.length} routes, all relative imports resolve.`);
