function parseAllowedOrigins(raw: string | undefined): Set<string> {
  const origins = new Set<string>();
  for (const entry of (raw || "").split(/[\n,]/).map((value) => value.trim()).filter(Boolean)) {
    try {
      const parsed = new URL(entry);
      const localHttp = parsed.protocol === "http:" && ["localhost", "127.0.0.1"].includes(parsed.hostname);
      if ((parsed.protocol !== "https:" && !localHttp) || parsed.origin !== entry || parsed.username || parsed.password) continue;
      origins.add(parsed.origin);
    } catch { /* Ignore malformed configuration; never widen access. */ }
  }
  return origins;
}
function appendVary(headers: Headers, value: string) {
  const values = (headers.get("Vary") || "").split(",").map((item) => item.trim()).filter(Boolean);
  if (!values.some((item) => item.toLowerCase() === value.toLowerCase())) values.push(value);
  headers.set("Vary", values.join(", "));
}
export function withCors(handler: (request: Request) => Response | Promise<Response>) {
  return async (request: Request): Promise<Response> => {
    const origin = request.headers.get("Origin");
    const allowedOrigins = parseAllowedOrigins(Deno.env.get("ALLOWED_ORIGINS"));
    if (origin && !allowedOrigins.has(origin)) {
      return new Response(JSON.stringify({ error: "This website origin is not allowed." }), {
        status: 403,
        headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Vary": "Origin" },
      });
    }
    const response = await handler(request);
    const headers = new Headers(response.headers);
    headers.delete("Access-Control-Allow-Origin");
    appendVary(headers, "Origin");
    if (origin && allowedOrigins.has(origin)) headers.set("Access-Control-Allow-Origin", origin);
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
  };
}
