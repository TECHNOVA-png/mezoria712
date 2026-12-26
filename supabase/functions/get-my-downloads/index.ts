import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { withCors } from "../_shared/cors.ts";
const cors = {
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json"
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: cors });

Deno.serve(withCors(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const authHeader = req.headers.get("Authorization") || "";
    const token = authHeader.replace(/^Bearer\s+/i, "").trim();
    if (!token) return json({ error: "Authentication required. Please sign in again." }, 401);
    const url = Deno.env.get("SUPABASE_URL")!;
    const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const userClient = createClient(url, anon, { global: { headers: { Authorization: `Bearer ${token}` } } });
    const { data: { user }, error: authError } = await userClient.auth.getUser(token);
    if (authError || !user) return json({ error: "Your session is invalid or expired. Please sign in again." }, 401);
    const admin = createClient(url, service);
    const { data: rows, error: queryError } = await admin
      .from("downloads")
      .select("id, object_path, created_at, expires_at, product_id, products(title, product_type, download_object_path), order_items!inner(order_id, product_id, orders!inner(status))")
      .eq("user_id", user.id)
      .eq("order_items.orders.status", "paid")
      .order("created_at", { ascending: false });
    if (queryError) { console.error("Customer download lookup failed", queryError); return json({ error: "Your downloads could not be loaded. Please try again." }, 500); }
    const downloads = [];
    const now = Date.now();
    for (const row of rows || []) {
      const item = row.order_items?.[0];
      const linkedOrder = item?.orders?.[0];
      const linkedProductId = item?.product_id || null;
      const product = row.products?.[0];
      const canonicalObjectPath = product?.download_object_path;
      const pathSegments = typeof row.object_path === "string" ? row.object_path.split("/") : [];
      const safeObjectPath = typeof canonicalObjectPath === "string" &&
        canonicalObjectPath.length > 0 &&
        row.object_path === canonicalObjectPath &&
        pathSegments.length >= 2 &&
        pathSegments.every((segment: string) => segment.length > 0 && segment !== "." && segment !== "..");
      if (!item?.order_id || linkedOrder?.status !== "paid" || !linkedProductId ||
        row.product_id !== linkedProductId || !safeObjectPath) continue;
      if (row.expires_at && new Date(row.expires_at).getTime() <= now) continue;
      const bucket = product?.product_type === "course" ? "course-files" : "product-files";
      const { data: signed, error: signError } = await admin.storage.from(bucket).createSignedUrl(row.object_path, 300);
      if (!signError && signed) {
        const fileName = row.object_path.split("/").pop() || "download";
        const ext = fileName.split(".").pop()?.toLowerCase() || "";
        const typeByExtension: Record<string, string> = {
          pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg",
          webp: "image/webp", gif: "image/gif", mp4: "video/mp4", webm: "video/webm",
          mp3: "audio/mpeg", wav: "audio/wav", m4a: "audio/mp4", zip: "application/zip"
        };
        downloads.push({
          id: row.id,
          title: product?.title || "Your download",
          file_name: fileName,
          file_type: typeByExtension[ext] || "application/octet-stream",
          url: signed.signedUrl,
          expires_in: 300
        });
      }
    }
    return json({ downloads });
  } catch (error) {
    console.error("Customer download request failed", error);
    return json({ error: "Your downloads could not be loaded. Please try again." }, 500);
  }
}));
