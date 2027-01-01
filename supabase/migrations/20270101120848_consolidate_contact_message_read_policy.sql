-- Merge the admin and customer SELECT paths while preserving the exact
-- authorization boundary: admins or the owner of the contact message.

drop policy if exists admin_select_contact_messages on public.contact_messages;
drop policy if exists "customers read own contact messages" on public.contact_messages;

create policy "Admins and customers read permitted contact messages"
on public.contact_messages
for select
to authenticated
using (
  (select private.is_admin())
  or user_id = (select auth.uid())
);
