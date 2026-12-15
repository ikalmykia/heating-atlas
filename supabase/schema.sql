create table if not exists public.atlas_records (owner_id uuid not null references auth.users(id) on delete cascade,id text not null,payload jsonb not null,primary key(owner_id,id), constraint atlas_payload_check check (jsonb_typeof(payload)='object' and payload ? 'id' and payload->>'id'=id and payload ? 'updated' and jsonb_typeof(payload->'updated')='string' and payload ? 'kind' and payload->>'kind' in ('profile','measurement','scenario','calibration')));
alter table public.atlas_records enable row level security;
revoke all on public.atlas_records from public, anon, authenticated;
grant select,insert,update on public.atlas_records to authenticated;
create policy atlas_read on public.atlas_records for select to authenticated using ((select auth.uid())=owner_id);
create policy atlas_insert on public.atlas_records for insert to authenticated with check ((select auth.uid())=owner_id);
create policy atlas_update on public.atlas_records for update to authenticated using ((select auth.uid())=owner_id) with check ((select auth.uid())=owner_id);
create or replace function public.atlas_merge(items jsonb) returns void language sql security invoker set search_path='' as $$
 insert into public.atlas_records(owner_id,id,payload) select auth.uid(),x->>'id',x->'payload' from jsonb_array_elements(items) x where x->>'id'=x->'payload'->>'id'
 on conflict(owner_id,id) do update set payload=excluded.payload where (excluded.payload->>'updated',excluded.payload::text)>(atlas_records.payload->>'updated',atlas_records.payload::text);
$$;
revoke all on function public.atlas_merge(jsonb) from public,anon;
grant execute on function public.atlas_merge(jsonb) to authenticated;
