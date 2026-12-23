-- Acceso y trabajo de los usuarios: organizaciones, proyectos, conversaciones, frentes y restricciones.
-- Regla general: quien no es miembro de una organización no ve ni escribe nada.
-- Las organizaciones y sus miembros se administran desde Supabase, no desde la aplicación.

create table organizations (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  created_at timestamptz not null default now()
);

create table members (
  organization_id uuid not null references organizations on delete cascade,
  user_id         uuid not null references auth.users on delete cascade,
  role            text not null default 'member' check (role in ('admin', 'member')),
  created_at      timestamptz not null default now(),
  primary key (organization_id, user_id)
);
create index on members (user_id);

create table projects (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations on delete cascade,
  name            text not null check (name <> ''),
  created_at      timestamptz not null default now()
);
create index on projects (organization_id);

-- Los campos de conversaciones, frentes y restricciones siguen el estado de orientador.js.
create table conversations (
  id           uuid primary key default gen_random_uuid(),
  project_id   uuid not null references projects on delete cascade,
  created_by   uuid not null default auth.uid() references auth.users on delete cascade,
  active_stage text,
  engine_state jsonb not null default '{}',  -- candidatos, pregunta y opciones en curso
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index on conversations (project_id);
create index on conversations (created_by);

create table messages (
  id                 bigint generated always as identity primary key,
  conversation_id    uuid not null references conversations on delete cascade,
  role               text not null check (role in ('user', 'assistant')),
  content            text not null,
  -- Fuente citada. Sin clave foránea para que recargar una versión no toque el historial.
  catalog_version_id text,
  citations          jsonb not null default '[]',
  created_at         timestamptz not null default now()
);
create index on messages (conversation_id, id);

create table fronts (
  id                 uuid primary key default gen_random_uuid(),
  conversation_id    uuid not null references conversations on delete cascade,
  stage_key          text not null,
  confirmed          boolean not null default false,
  evidence           text not null default '',
  context            jsonb not null default '[]',
  gate               text check (gate in ('si', 'no', '?')),
  step               text not null default 'gate'
                     check (step in ('gate', 'block', 'dependency', 'followup', 'closure', 'terminal')),
  status             text not null default 'en_curso'
                     check (status in ('en_curso', 'pendiente_validacion', 'pausado', 'cerrado')),
  validation         text not null default '',
  active_restriction integer,
  block_checked      boolean not null default false,
  more_requested     boolean not null default false,
  updated_at         timestamptz not null default now(),
  unique (conversation_id, stage_key),
  check (status <> 'cerrado' or validation <> '')  -- no se cierra sin la validación declarada
);

create table restrictions (
  front_id   uuid not null references fronts on delete cascade,
  number     integer not null,
  kind       smallint not null check (kind between -1 and 4),
  detail     text not null default '',
  dependency text check (dependency in ('si', 'no', '?')),
  note       text not null default '',
  status     text not null default 'pendiente' check (status in ('pendiente', 'resuelta')),
  resolution text not null default '',
  primary key (front_id, number)
);

-- Funciones de permiso, fuera del esquema que publica la API.
-- "security definer" evita que las políticas de members se consulten a sí mismas.
create schema private;

create function private.is_member(org uuid default null) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members m
                 where m.user_id = auth.uid() and (org is null or m.organization_id = org))
$$;

create function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members m where m.user_id = auth.uid() and m.role = 'admin')
$$;

create function private.can_use_project(project uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.projects p where p.id = project and private.is_member(p.organization_id))
$$;

create function private.owns_conversation(conversation uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.conversations c
                 where c.id = conversation and c.created_by = auth.uid() and private.can_use_project(c.project_id))
$$;

create function private.owns_front(front uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.fronts f where f.id = front and private.owns_conversation(f.conversation_id))
$$;

revoke all on all functions in schema private from public;
grant usage on schema private to authenticated;
grant execute on all functions in schema private to authenticated;

alter table organizations enable row level security;
alter table members       enable row level security;
alter table projects      enable row level security;
alter table conversations enable row level security;
alter table messages      enable row level security;
alter table fronts        enable row level security;
alter table restrictions  enable row level security;

-- Permisos explícitos: la clave pública sin sesión (anon) no tiene ninguno.
revoke all on all tables in schema public from anon, authenticated;
-- El servidor (Edge Functions) no recibe permisos solo si el proyecto no expone las tablas nuevas.
grant all on all tables in schema public to service_role;
grant select on organizations, members to authenticated;
grant select, insert, update on projects to authenticated;
grant select, insert, update, delete on conversations, fronts, restrictions to authenticated;
grant select, insert on messages to authenticated;  -- el historial no se edita

create policy miembro_ve on organizations for select to authenticated using (private.is_member(id));
create policy miembro_ve on members for select to authenticated using (private.is_member(organization_id));

create policy miembro_ve on projects for select to authenticated using (private.is_member(organization_id));
create policy miembro_crea on projects for insert to authenticated with check (private.is_member(organization_id));
create policy miembro_edita on projects for update to authenticated
  using (private.is_member(organization_id)) with check (private.is_member(organization_id));

-- Cada conversación es privada de quien la creó.
create policy propias on conversations to authenticated
  using (created_by = (select auth.uid()) and private.can_use_project(project_id))
  with check (created_by = (select auth.uid()) and private.can_use_project(project_id));
create policy propios_leen on messages for select to authenticated
  using (private.owns_conversation(conversation_id));
create policy propios_escriben on messages for insert to authenticated
  with check (private.owns_conversation(conversation_id));
create policy propios on fronts to authenticated
  using (private.owns_conversation(conversation_id)) with check (private.owns_conversation(conversation_id));
create policy propias on restrictions to authenticated
  using (private.owns_front(front_id)) with check (private.owns_front(front_id));

-- Catálogo: lectura para miembros; nadie lo modifica desde la aplicación.
-- El inventario de OneDrive (rutas y objetos) solo para administradores.
do $$
declare t text;
begin
  foreach t in array array[
    'catalog_versions', 'dictionary', 'phases', 'sources', 'pm8_pages', 'processes', 'records', 'activities',
    'links', 'scopes', 'uses', 'roles', 'frameworks', 'applications', 'concepts', 'techniques', 'readings',
    'edition_comparisons', 'sheet_inventory', 'contribution_pages', 'version_history']
  loop
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy miembro_lee on public.%I for select to authenticated using ((select private.is_member()))', t);
  end loop;
  foreach t in array array['routes', 'drive_objects']
  loop
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy admin_lee on public.%I for select to authenticated using ((select private.is_admin()))', t);
  end loop;
end $$;
