import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: cors });

function withStrictCors(handler: (request: Request) => Promise<Response>) {
  return async (request: Request): Promise<Response> => {
    const origin = request.headers.get("Origin");
    const values = [
      "https://mezoria712.netlify.app",
      "http://localhost:5173",
      "http://127.0.0.1:5173",
      ...(Deno.env.get("ALLOWED_ORIGINS") || "").split(/[\n,]/),
    ];
    const allowed = new Set<string>();
    for (const value of values.map((entry) => entry.trim()).filter(Boolean)) {
      try {
        const parsed = new URL(value);
        const local = parsed.protocol === "http:" && ["localhost", "127.0.0.1"].includes(parsed.hostname);
        if ((parsed.protocol === "https:" || local) && parsed.origin === value) allowed.add(parsed.origin);
      } catch { /* Ignore invalid origin configuration. */ }
    }
    if (origin && !allowed.has(origin)) {
      return new Response(JSON.stringify({ error: "This website origin is not allowed." }), {
        status: 403,
        headers: { ...cors, "Vary": "Origin" },
      });
    }
    const response = await handler(request);
    const headers = new Headers(response.headers);
    headers.set("Vary", "Origin");
    if (origin && allowed.has(origin)) headers.set("Access-Control-Allow-Origin", origin);
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
  };
}

Deno.serve(withStrictCors(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const token = req.headers.get("Authorization")?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
    if (!token) return json({ error: "Authentication required. Please sign in again." }, 401);

    const url = Deno.env.get("SUPABASE_URL");
    const anon = Deno.env.get("SUPABASE_ANON_KEY");
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !anon || !service) return json({ error: "Server configuration is incomplete." }, 503);

    const userClient = createClient(url, anon, { global: { headers: { Authorization: "Bearer " + token } } });
    const { data: { user }, error: authError } = await userClient.auth.getUser(token);
    if (authError || !user) return json({ error: "Your session is invalid or expired. Please sign in again." }, 401);

    const admin = createClient(url, service);
    const { data: rows, error: queryError } = await admin
      .from("downloads")
      .select("id, object_path, created_at, expires_at, product_id, products(title, product_type, download_object_path), order_items!inner(order_id, product_id, orders!inner(status))")
      .eq("user_id", user.id)
      .eq("order_items.orders.status", "paid")
      .order("created_at", { ascending: false })
      .limit(200);
    if (queryError) {
      console.error("Customer download lookup failed", queryError);
      return json({ error: "Your downloads could not be loaded. Please try again." }, 500);
    }

    const downloads = [];
    const now = Date.now();
    for (const row of rows || []) {
      const product = row.products?.[0];
      const matchingPaidItem = (row.order_items || []).some((item: any) =>
        item?.order_id &&
        item?.product_id === row.product_id &&
        (item?.orders || []).some((order: any) => order?.status === "paid")
      );
      const canonicalPath = product?.download_object_path;
      const segments = typeof row.object_path === "string" ? row.object_path.split("/") : [];
      const safePath = typeof canonicalPath === "string" &&
        canonicalPath.length > 0 &&
        row.object_path === canonicalPath &&
        segments.length >= 2 &&
        segments.every((segment: string) =>
          segment.length > 0 &&
          segment !== "." &&
          segment !== ".." &&
          !segment.includes("\\") &&
          !Array.from(segment).some((character) => {
            const code = character.charCodeAt(0);
            return code < 32 || code === 127;
          })
        ) &&
        row.object_path.toLowerCase().endsWith(".pdf");

      if (!matchingPaidItem || !row.product_id || !safePath) continue;
      if (row.expires_at && new Date(row.expires_at).getTime() <= now) continue;

      const bucket = product?.product_type === "course" ? "course-files" : "product-files";
      const { data: signed, error: signError } = await admin.storage.from(bucket).createSignedUrl(row.object_path, 300);
      if (signError || !signed?.signedUrl) continue;

      const fileName = segments[segments.length - 1] || "download.pdf";
      downloads.push({
        id: row.id,
        title: product?.title || "Your download",
        file_name: fileName,
        file_type: "application/pdf",
        url: signed.signedUrl,
        expires_in: 300,
      });
    }
    return json({ downloads });
  } catch (error) {
    console.error("Customer download request failed", error);
    return json({ error: "Your downloads could not be loaded. Please try again." }, 500);
  }
}));
