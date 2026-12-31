-- Public service inquiries may include a free-form brief and referral context,
-- but workflow stage and target delivery date are admin-controlled fields.
revoke insert (project_stage, target_delivery_date)
  on public.contact_messages from anon, authenticated;
