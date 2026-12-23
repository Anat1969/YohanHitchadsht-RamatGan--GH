-- קריניצי: מחולל מסה. שמירת מצב בענן, בלי התחברות.
-- קריאה פתוחה, כתיבה רק דרך הפונקציה שבודקת את המבנה ומגבילה קצב.
create table if not exists public.massa_state (
  id text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create table if not exists public.massa_history (
  n bigint generated always as identity primary key,
  id text not null,
  data jsonb not null,
  saved_at timestamptz not null default now()
);
alter table public.massa_state enable row level security;
alter table public.massa_history enable row level security;
create policy massa_state_read on public.massa_state for select to anon, authenticated using (deleted_at is null);

create or replace function public.massa_save(p_data jsonb)
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
  last_at timestamptz;
  now_at timestamptz := now();
begin
  if p_data is null or jsonb_typeof(p_data) <> 'object' then raise exception 'bad data'; end if;
  if octet_length(p_data::text) > 30000 then raise exception 'too large'; end if;
  if exists (select 1 from jsonb_object_keys(p_data) k where k not in ('params','presetId','saved','gates','group','recommended','notes','updatedAt')) then
    raise exception 'unknown key';
  end if;
  if jsonb_typeof(p_data->'params') <> 'object' or jsonb_typeof(p_data->'params'->'buildings') <> 'array'
     or jsonb_array_length(p_data->'params'->'buildings') <> 3 then raise exception 'bad params'; end if;
  if p_data ? 'saved' and (jsonb_typeof(p_data->'saved') <> 'array' or jsonb_array_length(p_data->'saved') > 3) then raise exception 'bad saved'; end if;
  if p_data ? 'notes' and length(coalesce(p_data->>'notes','')) > 4000 then raise exception 'notes too long'; end if;

  select updated_at into last_at from massa_state where id = 'main';
  if last_at is not null and now_at - last_at < interval '700 milliseconds' then raise exception 'too fast'; end if;

  insert into massa_state (id, data, updated_at) values ('main', p_data, now_at)
  on conflict (id) do update set data = excluded.data, updated_at = excluded.updated_at, deleted_at = null;

  if not exists (select 1 from massa_history where id = 'main' and saved_at > now_at - interval '1 minute') then
    insert into massa_history (id, data, saved_at) values ('main', p_data, now_at);
    delete from massa_history where n <= (select max(n) - 200 from massa_history);
  end if;
  return now_at;
end $$;
revoke all on function public.massa_save(jsonb) from public;
grant execute on function public.massa_save(jsonb) to anon, authenticated;
