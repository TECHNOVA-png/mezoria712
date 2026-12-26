-- Keep one canonical customer notification for each admin support reply.
-- Both legacy triggers currently write to user_notifications for the same message.
drop trigger if exists support_notify_customer_reply_after_message on public.support_messages;
drop function if exists public.support_notify_customer_reply();
