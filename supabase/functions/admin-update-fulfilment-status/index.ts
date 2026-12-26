import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { withCors } from "../_shared/cors.ts";

const headers = {
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers });
const transitions: Record<string, string[]> = {
  unfulfilled: ["processing"],
  processing: ["packed"],
  packed: ["shipped"],
  shipped: ["delivered"],
  delivered: [],
};

Deno.serve(withCors(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);
  try {
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "").trim();
    if (!token) return json({ error: "Authentication required." }, 401);
    const url = Deno.env.get("SUPABASE_URL");
    const anon = Deno.env.get("SUPABASE_ANON_KEY");
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !anon || !service) return json({ error: "Order fulfilment service is not configured." }, 500);
    const userClient = createClient(url, anon, { global: { headers: { Authorization: `Bearer ${token}` } } });
    const { data: { user }, error: authError } = await userClient.auth.getUser(token);
    if (authError || !user) return json({ error: "Session expired. Please sign in again." }, 401);
    const { data: role, error: roleError } = await userClient.from("user_roles").select("role").eq("user_id", user.id).maybeSingle();
    if (roleError) return json({ error: "Could not verify administrator permissions." }, 500);
    if (role?.role !== "admin") return json({ error: "Admin access required." }, 403);

    const raw = await req.text();
    if (raw.length > 4096) return json({ error: "Request body is too large." }, 413);
    let body: unknown;
    try { body = JSON.parse(raw); } catch { return json({ error: "Invalid JSON request." }, 400); }
    if (!body || typeof body !== "object" || Array.isArray(body)) return json({ error: "Invalid request." }, 400);
    const { order_id, fulfilment_status: next, shipping_provider, tracking_number } = body as Record<string, unknown>;
    const hasProvider = Object.prototype.hasOwnProperty.call(body, "shipping_provider");
    const hasTracking = Object.prototype.hasOwnProperty.call(body, "tracking_number");
    const hasFulfilment = Object.prototype.hasOwnProperty.call(body, "fulfilment_status");
    if (typeof order_id !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(order_id) ||
        (hasFulfilment && (typeof next !== "string" || !Object.values(transitions).flat().includes(next))) ||
        (!hasFulfilment && !hasProvider && !hasTracking) ||
        (hasProvider && shipping_provider !== null && typeof shipping_provider !== "string") ||
        (hasTracking && tracking_number !== null && typeof tracking_number !== "string")) {
      return json({ error: "A valid order ID and fulfilment or tracking update are required." }, 400);
    }
    const provider = hasProvider && typeof shipping_provider === "string" ? shipping_provider.trim() : undefined;
    const tracking = hasTracking && typeof tracking_number === "string" ? tracking_number.trim() : undefined;
    if (provider !== undefined && provider.length > 0 && (provider.length < 2 || provider.length > 80)) return json({ error: "Courier name must contain 2 to 80 characters." }, 400);
    if (tracking !== undefined && tracking.length > 0 && (tracking.length < 3 || tracking.length > 120)) return json({ error: "Tracking number must contain 3 to 120 characters." }, 400);

    const admin = createClient(url, service);
    const { data: order, error: lookupError } = await admin.from("orders")
      .select("id,user_id,status,metadata,fulfilment_status,shipped_at,delivered_at,shipping_provider,tracking_number")
      .eq("id", order_id).maybeSingle();
    if (lookupError || !order) return json({ error: "Order not found." }, 404);
    const current = order.fulfilment_status || "unfulfilled";
    if (hasFulfilment && current !== next && !transitions[current]?.includes(next as string)) return json({ error: "Fulfilment must move forward one step at a time." }, 409);
    if ((hasProvider || hasTracking) && !["packed", "shipped"].includes(current) && next !== "shipped") {
      return json({ error: "Courier and tracking details can be saved once the order is packed or shipped." }, 409);
    }
    const isCod = order.metadata?.payment_method === "cod" || order.metadata?.fulfillment === "cash_on_delivery";
    if (order.status !== "paid" && !isCod) return json({ error: "Only paid orders or COD orders can enter fulfilment." }, 409);
    if (!order.user_id) return json({ error: "Order has no customer account." }, 409);

    const now = new Date().toISOString();
    const patch: Record<string, unknown> = {};
    if (hasFulfilment && current !== next) {
      patch.fulfilment_status = next;
      if ((next === "shipped" || next === "delivered") && !order.shipped_at) patch.shipped_at = now;
      if (next === "delivered" && !order.delivered_at) patch.delivered_at = now;
    }
    if (hasProvider) patch.shipping_provider = provider || null;
    if (hasTracking) patch.tracking_number = tracking || null;
    const nextProvider = hasProvider ? (provider || null) : (order.shipping_provider || null);
    const nextTracking = hasTracking ? (tracking || null) : (order.tracking_number || null);
    if (nextTracking && !nextProvider) return json({ error: "Add a courier name before saving a tracking number." }, 400);
    if (!Object.keys(patch).length) return json({ success: true, unchanged: true, fulfilment_status: current });
    let update = admin.from("orders").update(patch).eq("id", order.id).eq("status", order.status);
    update = order.fulfilment_status
      ? update.eq("fulfilment_status", order.fulfilment_status)
      : update.is("fulfilment_status", null);
    const { data: updated, error: updateError } = await update.select("id,fulfilment_status").maybeSingle();
    if (updateError) return json({ error: "Could not update order fulfilment." }, 500);
    if (!updated) return json({ error: "Order changed in another session. Refresh and try again." }, 409);

    const labels: Record<string, string> = {
      processing: "Your order is being prepared.",
      packed: "Your order has been packed and is ready for dispatch.",
      shipped: "Your order has been shipped. Check your order page for courier details.",
      delivered: "Your order has been marked as delivered. Thank you for shopping with MÉZORIA!",
    };
    const statusForMessage = hasFulfilment ? (next as string) : current;
    const trackingDetails = nextTracking
      ? " Courier: " + String(nextProvider) + ". Tracking number: " + String(nextTracking) + "."
      : "";
    const isTrackingUpdate = hasProvider || hasTracking;
    const { error: notificationError } = await admin.from("user_notifications").insert({
      user_id: order.user_id,
      notification_type: "order_update",
      title: isTrackingUpdate ? "Your MÉZORIA courier details were updated" : statusForMessage === "shipped" ? "Your MÉZORIA order has shipped" : statusForMessage === "delivered" ? "Your MÉZORIA order was delivered" : "Your MÉZORIA order is progressing",
      body: (isTrackingUpdate ? "Your courier information is now available." : labels[statusForMessage] || "Your order was updated.") + trackingDetails,
      metadata: { order_id: order.id, fulfilment_status: statusForMessage, shipping_provider: nextProvider, tracking_number: nextTracking },
    });
    return json({
      success: true,
      fulfilment_status: statusForMessage,
      shipping_provider: nextProvider,
      tracking_number: nextTracking,
      notification_created: !notificationError,
      ...(notificationError ? { warning: "Order updated, but the customer notification could not be saved. Contact the customer manually until notification recovery is available." } : {}),
    });
  } catch (error) {
    console.error("Admin fulfilment update failed", error);
    return json({ error: "Order fulfilment could not be updated. Please try again." }, 500);
  }
}));
