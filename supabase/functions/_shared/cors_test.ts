import { withCors } from "./cors.ts";
Deno.test("CORS allows only exact configured origins and preserves preflight headers", async () => {
  const previous = Deno.env.get("ALLOWED_ORIGINS");
  Deno.env.set("ALLOWED_ORIGINS", "https://mezoria.example, http://localhost:5173");
  try {
    let calls = 0;
    const handler = withCors((request) => {
      calls++;
      return new Response("ok", { headers: { "Access-Control-Allow-Headers": "authorization, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" } });
    });
    const allowed = await handler(new Request("https://edge.example/function", { method: "OPTIONS", headers: { Origin: "https://mezoria.example" } }));
    if (allowed.status !== 200 || allowed.headers.get("Access-Control-Allow-Origin") !== "https://mezoria.example") throw new Error("Configured origin was not reflected exactly.");
    if (!allowed.headers.get("Vary")?.toLowerCase().includes("origin")) throw new Error("Vary: Origin is required.");
    if (allowed.headers.get("Access-Control-Allow-Methods") !== "POST, OPTIONS") throw new Error("Preflight headers were not preserved.");
    const denied = await handler(new Request("https://edge.example/function", { headers: { Origin: "https://attacker.example" } }));
    if (denied.status !== 403 || denied.headers.has("Access-Control-Allow-Origin") || calls !== 1) throw new Error("Unlisted origin reached the handler.");
    const server = await handler(new Request("https://edge.example/function"));
    if (server.status !== 200 || server.headers.has("Access-Control-Allow-Origin")) throw new Error("Origin-less server request should not receive browser CORS.");
    const local = await handler(new Request("https://edge.example/function", { headers: { Origin: "http://localhost:5173" } }));
    if (local.headers.get("Access-Control-Allow-Origin") !== "http://localhost:5173") throw new Error("Local development origin was not allowed.");
  } finally {
    if (previous === undefined) Deno.env.delete("ALLOWED_ORIGINS");
    else Deno.env.set("ALLOWED_ORIGINS", previous);
  }
});
