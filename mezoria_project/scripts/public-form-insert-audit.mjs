import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const root = process.cwd();
const sql = fs.readFileSync(path.join(root, '..', 'supabase', 'migrations', '20261231102402_restrict_public_form_insert_columns.sql'), 'utf8');
const workflowLockdown = fs.readFileSync(path.join(root, '..', 'supabase', 'migrations', '20261231102435_revoke_public_contact_workflow_fields.sql'), 'utf8');
const serviceForm = fs.readFileSync(path.join(root, 'src', 'pages', 'Services', 'Services.tsx'), 'utf8');
const talentForm = fs.readFileSync(path.join(root, 'src', 'pages', 'Talent', 'TalentApplicationPage.tsx'), 'utf8');

for (const table of ['contact_messages', 'newsletter_subscribers', 'talent_applications']) {
  assert.match(sql, new RegExp('revoke insert on public\\.' + table + ' from anon, authenticated', 'i'));
}
assert.match(sql, /grant insert \([\s\S]*name, email, subject, message, project_stage, target_delivery_date[\s\S]*affiliate_referral_code, affiliate_visitor_id, affiliate_campaign_code[\s\S]*\) on public\.contact_messages/i);
assert.match(sql, /grant insert \(email\) on public\.newsletter_subscribers/i);
assert.match(sql, /grant insert \([\s\S]*full_name, email, category, skills, portfolio_url, availability, experience_summary[\s\S]*\) on public\.talent_applications/i);
assert.match(serviceForm, /from\('contact_messages'\)\.insert\(/);
assert.match(serviceForm, /affiliate_referral_code/);
assert.match(serviceForm, /affiliate_visitor_id/);
assert.match(serviceForm, /affiliate_campaign_code/);
assert.doesNotMatch(serviceForm, /internal_notes|service_paid_at|service_refunded_at|quoted_amount|assigned_to/);
assert.match(talentForm, /from\('talent_applications'\)\.insert\(/);
assert.doesNotMatch(talentForm, /reviewer_notes|reviewed_by|status\s*:/);
console.log('Public form insert privilege audit passed.');
