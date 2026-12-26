import { withCors } from "./cors.ts";

Deno.test("CORS allows only exact configured origins and preserves preflight headers", async () => {
  const previous = Deno.env.get("ALLOWED_ORIGINS");
  Deno.env.set("ALLOWED_ORIGINS", "https://mezoria.example, http://localhost:5173");
  try {
    let calls = 0;
    const handler = withCors((request) => {
      calls++;
      return new Response("ok", { headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "authorization, content-type",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Vary": "Accept-Encoding",
      } });
    });
    const allowed = await handler(new Request("https://edge.example/function", { method: "OPTIONS", headers: { Origin: "https://mezoria.example" } }));
    if (allowed.status !== 200 || allowed.headers.get("Access-Control-Allow-Origin") !== "https://mezoria.example") throw new Error("Configured origin was not reflected exactly.");
    if (!allowed.headers.get("Vary")?.toLowerCase().includes("origin") || !allowed.headers.get("Vary")?.toLowerCase().includes("accept-encoding")) throw new Error("Vary values must be preserved and include Origin.");
    if (allowed.headers.get("Access-Control-Allow-Methods") !== "POST, OPTIONS") throw new Error("Preflight headers were not preserved.");
    if (allowed.headers.has("Access-Control-Allow-Credentials")) throw new Error("Credentialed CORS must remain disabled.");

    const deniedOrigins = [
      "https://attacker.example",
      "https://mezoria.example.attacker.test",
      "https://mezoria.example.evil",
      "null",
      "http://mezoria.example",
    ];
    for (const origin of deniedOrigins) {
      const denied = await handler(new Request("https://edge.example/function", { headers: { Origin: origin } }));
      if (denied.status !== 403 || denied.headers.has("Access-Control-Allow-Origin")) throw new Error(`Untrusted origin was not rejected: ${origin}`);
    }
    if (calls !== 1) throw new Error("An untrusted origin reached the endpoint handler.");

    const server = await handler(new Request("https://edge.example/function"));
    if (server.status !== 200 || server.headers.has("Access-Control-Allow-Origin")) throw new Error("Origin-less server request should not receive browser CORS.");
    const local = await handler(new Request("https://edge.example/function", { headers: { Origin: "http://localhost:5173" } }));
    if (local.headers.get("Access-Control-Allow-Origin") !== "http://localhost:5173") throw new Error("Local development origin was not allowed.");
  } finally {
    if (previous === undefined) Deno.env.delete("ALLOWED_ORIGINS");
    else Deno.env.set("ALLOWED_ORIGINS", previous);
  }
});

Deno.test("CORS configuration rejects wildcard, path, credentials and non-local HTTP entries", async () => {
  const previous = Deno.env.get("ALLOWED_ORIGINS");
  Deno.env.set("ALLOWED_ORIGINS", "*, https://mezoria.example/path, https://user:pass@mezoria.example, http://dev.mezoria.example");
  try {
    const handler = withCors(() => new Response("must not run"));
    for (const origin of ["https://attacker.example", "https://mezoria.example", "http://dev.mezoria.example"]) {
      const response = await handler(new Request("https://edge.example/function", { headers: { Origin: origin } }));
      if (response.status !== 403 || response.headers.has("Access-Control-Allow-Origin")) throw new Error(`Invalid allowlist entry was accepted: ${origin}`);
    }
  } finally {
    if (previous === undefined) Deno.env.delete("ALLOWED_ORIGINS");
    else Deno.env.set("ALLOWED_ORIGINS", previous);
  }
});
