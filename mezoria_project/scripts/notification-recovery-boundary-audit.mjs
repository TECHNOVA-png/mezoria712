import { readFileSync, readdirSync } from 'node:fs';
import assert from 'node:assert/strict';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const privacy = read('../../supabase/migrations/20261224310000_privacy_notification_outbox.sql');
const payment = read('../../supabase/functions/admin-review-order/index.ts');
const fulfilment = read('../../supabase/functions/admin-update-fulfilment-status/index.ts');
const app = read('../src/App.tsx');
const migrations = readdirSync(new URL('../../supabase/migrations/', import.meta.url)).filter((name) => name.endsWith('.sql'));
const checks = [
  ['Existing outbox is explicitly privacy-request scoped', privacy.includes('create table if not exists public.privacy_notification_outbox') && privacy.includes('references public.privacy_requests(id)')],
  ['Privacy queue does not contain order/payment events', !/order_paid|payment_approved|fulfilment_updated/.test(privacy)],
  ['Privacy queue documents that email delivery is deferred', privacy.includes('Email delivery remains disabled until an approved provider worker is configured.')],
  ['Payment approval currently writes an in-app notification directly', payment.includes('admin.from("user_notifications").insert({') && payment.includes('Payment status changed, but the customer notification could not be saved.')],
  ['Fulfilment update reports notification persistence failure', fulfilment.includes('notification_created: !notificationError') && fulfilment.includes('notification recovery is available')],
  ['No generic order/payment outbox migration is falsely assumed', !migrations.some((name) => /generic.*notification|notification.*(order|payment).*outbox/i.test(name))],
  ['Admin UI exposes payment notification warnings', app.includes('notification_warning') && app.includes('setShippingNotice') && app.includes('manual follow-up')],
  ['Customer notification reads are scoped to the authenticated user', /\\.eq\\('user_id', user\\.id\\)/.test(read('../src/pages/Dashboard/CustomerNotifications.tsx'))],
  ['Customer notification page has an explicit manual refresh path', read('../src/pages/Dashboard/CustomerNotifications.tsx').includes('onClick={() => void load()}')),
  ['Customer notifications do not claim email delivery from in-app rows', !/email_sent|mail_delivered|provider_delivery_confirmed/.test(read('../src/pages/Dashboard/CustomerNotifications.tsx'))],
  ['Customer notification reads are scoped to the authenticated user', read('../src/pages/Dashboard/CustomerNotifications.tsx').includes(".eq('user_id', user.id)")],
  ['Customer notification page has an explicit manual refresh path', read('../src/pages/Dashboard/CustomerNotifications.tsx').includes('onClick={() => void load()}')],
  ['Customer notifications do not claim email delivery from in-app rows', !/email_sent|mail_delivered|provider_delivery_confirmed/.test(read('../src/pages/Dashboard/CustomerNotifications.tsx'))],
];
for (const [name, passed] of checks) {
  assert.ok(passed, name);
  console.log('PASS ' + name);
}
console.log('Notification recovery boundary audit passed: ' + checks.length + '/' + checks.length + '.');
