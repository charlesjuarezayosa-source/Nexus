-- Un registro por mensaje enviado a la IA: sirve para el límite diario y para medir el gasto.
create table ai_usage (
  id            bigint generated always as identity primary key,
  user_id       uuid not null references auth.users on delete cascade,
  model         text not null,
  input_tokens  integer not null default 0,
  cached_tokens integer not null default 0,
  output_tokens integer not null default 0,
  calls         integer not null default 0,
  created_at    timestamptz not null default now()
);
create index on ai_usage (user_id, created_at);

-- Escribe solo el servidor; lee solo un administrador.
alter table ai_usage enable row level security;
revoke all on ai_usage from anon, authenticated;
grant select on ai_usage to authenticated;
grant all on ai_usage to service_role;
create policy admin_lee on ai_usage for select to authenticated using ((select private.is_admin()));
