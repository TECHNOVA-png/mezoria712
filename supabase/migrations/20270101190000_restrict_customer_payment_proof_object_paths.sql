-- Restrict customer payment-proof object keys to the expected
-- user-id/order-id/filename layout and accepted file extensions.
-- Actual file signatures are checked by submit-payment-proof before submission.
begin;

drop policy if exists "customers upload own payment proofs" on storage.objects;

create policy "customers upload own payment proofs"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'payment-proofs'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and name ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/[A-Za-z0-9._-]{1,160}\.(png|jpe?g|webp|pdf)$'
);

commit;
