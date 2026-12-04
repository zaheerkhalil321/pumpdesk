-- 0034_delete_customer_after_orders: a customer whose orders were all deleted can now be deleted too.
-- Before, deleted orders still counted, so a customer that ever had an order could never be deleted.
-- Both deletes are soft: the customer row and its deleted orders stay in the background, so old history
-- and billing still point at a real customer. Orders that are not deleted still block the delete.

create or replace function public.delete_customer(p_customer uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  cid uuid := private.company_id();
  c public.customers;
begin
  if cid is null or not private.has_role('{owner,admin}') then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select * into c from public.customers where id = p_customer and company_id = cid and deleted_at is null for update;
  if not found then
    raise exception 'customer not found' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.jobs where company_id = cid and customer_id = c.id and deleted_at is null) then
    raise exception 'customer has orders' using errcode = 'P0001';
  end if;

  update public.customers set deleted_at = now(), is_active = false, status = 'inactive' where id = c.id;
  update public.job_sites set is_active = false where company_id = cid and customer_id = c.id;
  return jsonb_build_object('id', c.id);
end
$$;
revoke execute on function public.delete_customer(uuid) from public, anon;
grant execute on function public.delete_customer(uuid) to authenticated;
