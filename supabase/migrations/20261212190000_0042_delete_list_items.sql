-- 0042_delete_list_items: Settings > Lists can delete a supplier, pour type, tag or inventory item that was added by
-- mistake, but only while no order uses it. Anything an order already uses can only be turned off (is_active),
-- so the order history never changes. Owners and admins only. Each delete is written to the activity log.
--
-- Orders keep these as text (jobs.supplier_name, jobs.pour_type, the name inside jobs.extra_items), so "used" means
-- an order that is not deleted carries the same name, any letters; for inventory also the item's id. Tags cannot
-- be put on anything yet, so a tag is never in use.

create function private.list_item_uses(p_kind text, p_company uuid, p_id uuid) returns integer
language plpgsql stable security definer set search_path = '' as $$
declare
  item_name text;
begin
  case p_kind
    when 'supplier' then
      select s.name into item_name from public.concrete_suppliers s where s.id = p_id and s.company_id = p_company;
      return (select count(*) from public.jobs j
              where j.company_id = p_company and j.deleted_at is null
                and lower(btrim(j.supplier_name)) = lower(btrim(item_name)));
    when 'pour_type' then
      select p.name into item_name from public.pour_types p where p.id = p_id and p.company_id = p_company;
      return (select count(*) from public.jobs j
              where j.company_id = p_company and j.deleted_at is null
                and lower(btrim(j.pour_type)) = lower(btrim(item_name)));
    when 'inventory' then
      select i.name into item_name from public.inventory_items i where i.id = p_id and i.company_id = p_company;
      return (select count(*) from public.jobs j
              where j.company_id = p_company and j.deleted_at is null
                and exists (select 1 from jsonb_array_elements(j.extra_items) e
                            where e ->> 'itemId' = p_id::text
                               or lower(btrim(e ->> 'name')) = lower(btrim(item_name))));
    when 'tag' then
      return 0;
    else
      raise exception 'unknown list' using errcode = '22023';
  end case;
end
$$;
revoke execute on function private.list_item_uses(text, uuid, uuid) from public, anon, authenticated;

/** How many orders use each item of one list, for the company of the signed-in user. Any member can read it. */
create function public.list_item_use_counts(p_kind text) returns table (id uuid, uses integer)
language plpgsql stable security definer set search_path = '' as $$
declare
  cid uuid := private.company_id();
begin
  if cid is null then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  case p_kind
    when 'supplier' then
      return query select s.id, private.list_item_uses(p_kind, cid, s.id) from public.concrete_suppliers s where s.company_id = cid;
    when 'pour_type' then
      return query select p.id, private.list_item_uses(p_kind, cid, p.id) from public.pour_types p where p.company_id = cid;
    when 'inventory' then
      return query select i.id, private.list_item_uses(p_kind, cid, i.id) from public.inventory_items i where i.company_id = cid;
    when 'tag' then
      return query select t.id, 0 from public.tags t where t.company_id = cid;
    else
      raise exception 'unknown list' using errcode = '22023';
  end case;
end
$$;
revoke execute on function public.list_item_use_counts(text) from public, anon;
grant execute on function public.list_item_use_counts(text) to authenticated;

/** Deletes one unused list item. Errors: 42501 not owner/admin, P0002 not found, P0001 in use. */
create function public.delete_list_item(p_kind text, p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  cid uuid := private.company_id();
  item_name text;
  entity text;
  label text;
  uses integer;
begin
  if cid is null or not private.has_role('{owner,admin}') then
    raise exception 'not allowed' using errcode = '42501';
  end if;

  case p_kind
    when 'supplier' then
      select s.name into item_name from public.concrete_suppliers s where s.id = p_id and s.company_id = cid for update;
      entity := 'concrete_suppliers'; label := 'concrete supplier';
    when 'pour_type' then
      select p.name into item_name from public.pour_types p where p.id = p_id and p.company_id = cid for update;
      entity := 'pour_types'; label := 'pour type';
    when 'inventory' then
      select i.name into item_name from public.inventory_items i where i.id = p_id and i.company_id = cid for update;
      entity := 'inventory_items'; label := 'inventory item';
    when 'tag' then
      select t.name into item_name from public.tags t where t.id = p_id and t.company_id = cid for update;
      entity := 'tags'; label := 'tag';
    else
      raise exception 'unknown list' using errcode = '22023';
  end case;
  if item_name is null then
    raise exception 'not found' using errcode = 'P0002';
  end if;

  uses := private.list_item_uses(p_kind, cid, p_id);
  if uses > 0 then
    raise exception 'in use on % orders', uses using errcode = 'P0001';
  end if;

  insert into public.activity_log (company_id, actor_id, entity_type, entity_id, action, changes, summary)
  values (cid, auth.uid(), entity, p_id, 'removed', jsonb_build_object('name', jsonb_build_array(item_name, null)),
          format('Removed %s "%s"', label, item_name));

  case p_kind
    when 'supplier' then delete from public.concrete_suppliers where id = p_id;
    when 'pour_type' then delete from public.pour_types where id = p_id;
    when 'inventory' then delete from public.inventory_items where id = p_id;
    when 'tag' then delete from public.tags where id = p_id;
  end case;
  return jsonb_build_object('id', p_id, 'name', item_name);
end
$$;
revoke execute on function public.delete_list_item(text, uuid) from public, anon;
grant execute on function public.delete_list_item(text, uuid) to authenticated;
