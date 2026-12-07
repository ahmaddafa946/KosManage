create or replace function public.generate_property_bills(
  p_property_id uuid,
  p_billing_period text,
  p_due_date date
)
returns table (
  eligible_count integer,
  created_count integer,
  skipped_count integer
)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_period_start date;
  v_period_end date;
  v_eligible_count integer := 0;
  v_created_count integer := 0;
begin
  if auth.uid() is null then
    raise exception 'AUTHENTICATION_REQUIRED';
  end if;

  if p_property_id is null
     or not coalesce(private.is_property_owner(p_property_id), false) then
    raise exception 'PROPERTY_ACCESS_DENIED';
  end if;

  if p_billing_period is null
     or p_billing_period !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' then
    raise exception 'INVALID_BILLING_PERIOD';
  end if;

  v_period_start := pg_catalog.to_date(p_billing_period || '-01', 'YYYY-MM-DD');
  v_period_end := (v_period_start + interval '1 month' - interval '1 day')::date;

  if p_due_date is null
     or p_due_date < v_period_start
     or p_due_date > v_period_end then
    raise exception 'INVALID_DUE_DATE';
  end if;

  with eligible as materialized (
    select
      t.id as tenant_id,
      t.property_id,
      t.room_id,
      t.rent_price
    from public.tenants t
    where t.property_id = p_property_id
      and t.status = 'active'
      and t.rent_price > 0
      and t.start_date <= v_period_end
      and (t.end_date is null or t.end_date >= v_period_start)
  ),
  inserted as (
    insert into public.payments (
      property_id,
      tenant_id,
      room_id,
      billing_period,
      due_date,
      amount_due,
      amount_paid,
      period_start,
      period_end,
      is_renewal
    )
    select
      e.property_id,
      e.tenant_id,
      e.room_id,
      p_billing_period,
      p_due_date,
      e.rent_price,
      0,
      v_period_start,
      v_period_end,
      true
    from eligible e
    on conflict (tenant_id, billing_period) do nothing
    returning id, tenant_id, billing_period
  ),
  tenant_notifications as (
    insert into public.notifications (
      profile_id,
      title,
      message,
      type,
      data
    )
    select
      t.profile_id,
      'Tagihan Sewa Baru',
      'Tagihan sewa periode ' || i.billing_period ||
        ' telah diterbitkan. Buka menu Pembayaran untuk melihat nominal dan tanggal jatuh tempo.',
      'billing_created',
      pg_catalog.jsonb_build_object(
        'payment_id', i.id,
        'billing_period', i.billing_period
      )
    from inserted i
    join public.tenants t on t.id = i.tenant_id
    where t.profile_id is not null
    returning id
  )
  select
    (select count(*)::integer from eligible),
    (select count(*)::integer from inserted)
  into v_eligible_count, v_created_count;

  return query
  select
    v_eligible_count,
    v_created_count,
    v_eligible_count - v_created_count;
end;
$function$;

revoke all on function public.generate_property_bills(uuid, text, date) from public, anon;
grant execute on function public.generate_property_bills(uuid, text, date) to authenticated;

comment on function public.generate_property_bills(uuid, text, date) is
  'Owner-only, idempotent batch invoice generation for active tenants whose rental period overlaps the selected billing month. New invoices trigger in-app tenant notifications.';
