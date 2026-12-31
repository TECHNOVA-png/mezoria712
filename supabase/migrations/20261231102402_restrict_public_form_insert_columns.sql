-- Public forms may submit only visitor-controlled fields. Status, ownership,
-- review, assignment, billing, refund, and attribution-result columns are server/admin
-- controlled. The contact-message trigger derives user_id and validates referral
-- attribution before the row is stored.

revoke insert on public.contact_messages from anon, authenticated;
grant insert (
  name, email, subject, message, project_stage, target_delivery_date,
  affiliate_referral_code, affiliate_visitor_id, affiliate_campaign_code
) on public.contact_messages to anon, authenticated;

revoke insert on public.newsletter_subscribers from anon, authenticated;
grant insert (email) on public.newsletter_subscribers to anon, authenticated;

revoke insert on public.talent_applications from anon, authenticated;
grant insert (
  full_name, email, category, skills, portfolio_url, availability, experience_summary
) on public.talent_applications to anon, authenticated;
