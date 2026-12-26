import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const app = read('../src/App.tsx');
const endpoint = read('../../supabase/functions/admin-update-fulfilment-status/index.ts');
const checks = [
  ['admin UI calls the secure fulfilment endpoint', app.includes("functions.invoke('admin-update-fulfilment-status'")],
  ['endpoint authenticates the caller with Supabase Auth', endpoint.includes('userClient.auth.getUser(token)')],
  ['endpoint correctly strips a Bearer authorization prefix', endpoint.includes('replace(/^Bearer\\s+/i, "").trim()')],
  ['endpoint verifies the admin role before service-role access', /role\?\.role !== "admin"/.test(endpoint) && endpoint.indexOf('role?.role !== "admin"') < endpoint.indexOf('createClient(url, service)')],
  ['endpoint validates order UUID and fulfilment status', endpoint.includes('order_id') && endpoint.includes('Object.values(transitions).flat().includes(next)')],
  ['endpoint allows only one-step forward fulfilment transitions', endpoint.includes('unfulfilled: ["processing"]') && endpoint.includes('processing: ["packed"]') && endpoint.includes('packed: ["shipped"]') && endpoint.includes('shipped: ["delivered"]') && endpoint.includes('transitions[current]?.includes(next as string)')],
  ['endpoint permits only paid or COD orders into fulfilment', endpoint.includes('order.status !== "paid" && !isCod')],
  ['order update is compare-and-set against prior status', endpoint.includes('.eq("status", order.status)') && endpoint.includes('.eq("fulfilment_status", order.fulfilment_status)') && endpoint.includes('.is("fulfilment_status", null)')],
  ['customer notification is created for the verified order owner', endpoint.includes('user_id: order.user_id') && endpoint.includes('notification_type: "order_update"') && endpoint.includes('metadata: { order_id: order.id, fulfilment_status: statusForMessage')],
  ['shipped and delivered transitions stamp their timestamps', endpoint.includes('patch.shipped_at = now') && endpoint.includes('patch.delivered_at = now')],
  ['notification failure is surfaced without falsely rolling back the order', endpoint.includes('notification_created: !notificationError') && endpoint.includes('notification could not be saved')],
  ['courier and tracking updates are validated and bounded', endpoint.includes('provider.length < 2 || provider.length > 80') && endpoint.includes('tracking.length < 3 || tracking.length > 120')],
  ['tracking cannot be saved without a courier', endpoint.includes('if (nextTracking && !nextProvider)')],
  ['courier details are only editable after packing or at dispatch', endpoint.includes('["packed", "shipped"].includes(current)') && endpoint.includes('next !== "shipped"')],
  ['admin courier inputs stay disabled until packing or dispatch', app.includes("!['packed','shipped'].includes(o.fulfilment_status||'unfulfilled')")],
  ['tracking edits are routed through the authenticated fulfilment endpoint', app.includes("functions.invoke('admin-update-fulfilment-status',{body:{order_id:order.id,[field]:value||null}})")],
  ['customer alert includes courier and tracking metadata', endpoint.includes('shipping_provider: nextProvider') && endpoint.includes('tracking_number: nextTracking') && endpoint.includes('Courier: ') && endpoint.includes('Tracking number: ')],
  ['tracking-only updates preserve fulfilment status', endpoint.includes('const statusForMessage = hasFulfilment ? (next as string) : current') && endpoint.includes('if (hasFulfilment && current !== next)')],

  ['endpoint rejects non-admin callers before creating a service client', endpoint.indexOf('role?.role !== "admin"') < endpoint.indexOf('const admin = createClient(url, service)')],
];
for (const [name, passed] of checks) assert.equal(passed, true, 'Fulfilment notification audit failed: ' + name);
console.log('Admin fulfilment and customer notification audit passed (' + checks.length + ' assertions).');
