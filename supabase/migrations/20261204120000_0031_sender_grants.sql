-- 0031_sender_grants: the text sender (service_role, on the server) writes the text log itself.
-- Newer hosted Supabase projects do not give service_role table rights by default, so on live the
-- sender's texts went out but were never logged, and the volume unit could not be read.
-- Only what the sender reads and writes directly; everything else goes through security-definer functions.
grant select, insert on public.sms_messages to service_role;
grant select on public.company_settings to service_role;
