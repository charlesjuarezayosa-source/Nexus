-- Catálogo de preconstrucción: una tabla por hoja del Excel maestro.
-- Cada fila se identifica por versión del libro e ID, así conviven varias versiones.
-- Solo estructura: los datos se cargan con importador/importar.py.

create table catalog_versions (
  version_id  text primary key check (version_id ~ '^v[0-9]{4}$'),
  file_name   text not null,
  file_sha256 text not null,
  cutoff_date date,
  row_counts  jsonb not null,
  loaded_at   timestamptz not null default now()
);

-- Hoja "Diccionario"
create table dictionary (
  version_id text not null references catalog_versions on delete cascade,
  table_name text not null,
  unit       text,
  key_name   text,
  relations  text,
  row_count  integer,
  definition text,
  primary key (version_id, table_name)
);

-- Hoja "Fases"
create table phases (
  version_id  text not null references catalog_versions on delete cascade,
  id          text not null,
  name        text,
  includes    text,
  riba_stages text,
  primary key (version_id, id)
);

-- Hoja "Fuentes"
create table sources (
  version_id       text not null references catalog_versions on delete cascade,
  id               text not null,
  kind             text,
  title            text,
  organization     text,
  edition          text,
  extent           text,
  coverage         text,
  onedrive_url     text,
  publication_url  text,
  sha256           text,
  bytes            bigint,
  onedrive_id      text,
  revision_tag     text,
  urls             jsonb,  -- hipervínculos cuyo destino no está escrito en la celda
  primary key (version_id, id)
);

-- Hoja "Páginas PM8"
create table pm8_pages (
  version_id text not null references catalog_versions on delete cascade,
  pdf_page   integer not null,
  chapter    text,
  content    text,
  primary key (version_id, pdf_page)
);

-- Hoja "Procesos"
create table processes (
  version_id     text not null references catalog_versions on delete cascade,
  section        text not null,
  source_id      text,
  kind           text,
  name           text,
  domain         text,
  focus_area     text,
  pdf_page       integer,
  inputs         text,
  technique      text,
  outputs        text,
  figure         text,
  primary key (version_id, section),
  foreign key (version_id, source_id) references sources,
  foreign key (version_id, pdf_page) references pm8_pages
);

-- Hoja "Registros"
create table records (
  version_id   text not null references catalog_versions on delete cascade,
  id           text not null,
  source_id    text,
  locator      text,
  record_class text,
  subject      text,
  concept      text,
  detail       text,
  nature       text,
  task_count   integer,
  usage_note   text,
  primary key (version_id, id),
  foreign key (version_id, source_id) references sources
);

-- Hoja "Actividades"
create table activities (
  version_id     text not null references catalog_versions on delete cascade,
  id             text not null,
  name           text,
  deliverable    text,
  work_group     text,
  phase_id       text,
  phase_name     text,
  pmbok_domain   text,
  pmbok_section  text,
  process_name   text,
  focus_area     text,
  base_source_id text,
  base_record_id text,
  link_count     integer,
  usage_note     text,
  primary key (version_id, id),
  foreign key (version_id, phase_id) references phases,
  foreign key (version_id, pmbok_section) references processes,
  foreign key (version_id, base_source_id) references sources,
  foreign key (version_id, base_record_id) references records
);

-- Hoja "Vínculos"
create table links (
  version_id  text not null references catalog_versions on delete cascade,
  activity_id text not null,
  record_id   text not null,
  source_id   text,
  locator     text,
  link_type   text,
  primary key (version_id, activity_id, record_id),
  foreign key (version_id, activity_id) references activities,
  foreign key (version_id, record_id) references records,
  foreign key (version_id, source_id) references sources
);
create index on links (version_id, record_id);

-- Hoja "Alcances"
create table scopes (
  version_id        text not null references catalog_versions on delete cascade,
  record_id         text not null,
  service_case      text,
  criterion         text,
  source_value      text,
  kind              text,
  phase_id          text,
  source_id         text,
  document_type     text,
  stated_role       text,
  quantity          text,  -- admite rangos como texto
  unit_basis        text,
  associated_value  numeric,
  associated_unit   text,
  activity_id       text,
  other_format_id   text,
  usage_note        text,
  primary key (version_id, record_id),
  foreign key (version_id, record_id) references records,
  foreign key (version_id, other_format_id) references records,
  foreign key (version_id, phase_id) references phases,
  foreign key (version_id, source_id) references sources,
  foreign key (version_id, activity_id) references activities
);

-- Hoja "Usos"
create table uses (
  version_id     text not null references catalog_versions on delete cascade,
  id             text not null,
  work_group     text,
  practical_use  text,
  activity_id    text,
  record_id      text,
  primary key (version_id, id),
  foreign key (version_id, activity_id) references activities,
  foreign key (version_id, record_id) references records
);

-- Hoja "Roles"
create table roles (
  version_id           text not null references catalog_versions on delete cascade,
  activity_id          text not null,
  executor_role        text,
  decider_role         text,
  previous_activity_id text,
  related_result       text,
  primary key (version_id, activity_id),
  foreign key (version_id, activity_id) references activities,
  foreign key (version_id, previous_activity_id) references activities
);

-- Hoja "Otros marcos"
create table frameworks (
  version_id          text not null references catalog_versions on delete cascade,
  source_id           text not null,
  native_code         text not null,
  kind                text,
  name                text,
  family              text,
  pdf_page            integer,  -- página de su propia fuente, no de PM8
  example_activity_id text,
  pmbok_section       text,
  primary key (version_id, source_id, native_code),
  foreign key (version_id, source_id) references sources,
  foreign key (version_id, example_activity_id) references activities,
  foreign key (version_id, pmbok_section) references processes
);

-- Hoja "Aplicaciones"
create table applications (
  version_id        text not null references catalog_versions on delete cascade,
  source_id         text not null,
  activity_id       text not null,
  subject           text,
  application       text,
  product_or_limit  text,
  primary key (version_id, source_id, activity_id),
  foreign key (version_id, source_id) references sources,
  foreign key (version_id, activity_id) references activities
);

-- Hoja "Conceptos"
create table concepts (
  version_id  text not null references catalog_versions on delete cascade,
  id          text not null,
  kind        text,
  section     text,
  name_es     text,
  name_en     text,
  application text,
  pdf_page    integer,
  primary key (version_id, id),
  foreign key (version_id, pdf_page) references pm8_pages
);

-- Hoja "Técnicas"
create table techniques (
  version_id    text not null references catalog_versions on delete cascade,
  id            text not null,
  chapter       text,
  name_es       text,
  name_en       text,
  example       text,
  pmbok_section text,
  pdf_page      integer,
  primary key (version_id, id),
  foreign key (version_id, pmbok_section) references processes,
  foreign key (version_id, pdf_page) references pm8_pages
);

-- Hoja "Lecturas"
create table readings (
  version_id    text not null references catalog_versions on delete cascade,
  id            text not null,
  source_id     text,
  file_name     text,
  source_path   text,
  object_id     text,
  revision_tag  text,
  sha256        text,
  original_url  text,
  relation      text,
  units         text,
  method        text,
  urls          jsonb,
  primary key (version_id, id),
  foreign key (version_id, source_id) references sources
);

-- Hoja "Ediciones"
create table edition_comparisons (
  version_id       text not null references catalog_versions on delete cascade,
  reading_id       text not null,
  sheets_read      integer,
  distinct_texts   integer,
  text_differences integer,
  comparison_scope text,
  primary key (version_id, reading_id),
  foreign key (version_id, reading_id) references readings
);

-- Hoja "Inventario"
create table sheet_inventory (
  version_id     text not null references catalog_versions on delete cascade,
  source_id      text not null,
  sheet_name     text not null,
  visibility     text,
  filled_cells   integer,
  formula_count  integer,
  matrix_rows    integer,
  primary key (version_id, source_id, sheet_name),
  foreign key (version_id, source_id) references sources
);

-- Hoja "Aportes"
create table contribution_pages (
  version_id text not null references catalog_versions on delete cascade,
  pdf_page   integer not null,
  topic      text,
  area       text,
  primary key (version_id, pdf_page)
);

-- Hoja "Rutas"
create table routes (
  version_id  text not null references catalog_versions on delete cascade,
  key         text not null,
  priority    integer,
  folder      text,
  onedrive_id text,
  url         text,
  scope_note  text,
  urls        jsonb,
  primary key (version_id, key)
);

-- Hoja "Versiones": historial que declara el propio libro
create table version_history (
  version_id     text not null references catalog_versions on delete cascade,
  label          text not null,
  cutoff_date    date,
  activity_count integer,
  content        text,
  backup_url     text,
  urls           jsonb,
  primary key (version_id, label)
);

-- Hoja "Objetos"
create table drive_objects (
  version_id       text not null references catalog_versions on delete cascade,
  key              text not null,
  kind             text,
  folder_or_format text,
  parent_key       text,
  reading_id       text,
  direct_files     integer,
  subfolders       integer,
  bytes            bigint,
  object_id        text,
  content_sha256   text,
  revision_tag     text,
  name_sha256      text,
  modified_at      timestamptz,
  list_pages       integer,
  urls             jsonb,
  primary key (version_id, key),
  unique (version_id, object_id),
  foreign key (version_id, parent_key) references drive_objects deferrable initially deferred,
  foreign key (version_id, reading_id) references readings
);

-- Supabase publica el esquema "public" por su API. Con RLS activo y sin políticas,
-- nadie con la clave pública puede leer ni escribir; las políticas llegan con el acceso (Sprint 2).
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;
