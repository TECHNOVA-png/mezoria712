-- Associate authenticated service/contact enquiries with their account so customers can track them.
alter table public.contact_messages
  add column if not exists user_id uuid references auth.users(id) on delete set null;

create index if not exists contact_messages_user_created_idx
  on public.contact_messages(user_id, created_at desc)
  where user_id is not null;

create or replace function public.set_contact_message_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null then
    new.user_id := auth.uid();
  end if;
  return new;
end;
$$;

-- The trigger owns this helper; it is not an RPC for browser clients.
revoke all on function public.set_contact_message_owner() from public, anon, authenticated;

drop trigger if exists set_contact_message_owner_before_insert on public.contact_messages;
create trigger set_contact_message_owner_before_insert
before insert on public.contact_messages
for each row execute function public.set_contact_message_owner();

drop policy if exists "public submit contact message" on public.contact_messages;
create policy "public submit contact message"
on public.contact_messages for insert to anon, authenticated
with check (user_id is null or user_id = (select auth.uid()));

drop policy if exists "customers read own contact messages" on public.contact_messages;
create policy "customers read own contact messages"
on public.contact_messages for select to authenticated
using (user_id = (select auth.uid()));

grant select on public.contact_messages to authenticated;
