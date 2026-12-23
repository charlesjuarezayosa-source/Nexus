-- Búsqueda de texto completo en español sobre el catálogo, devolviendo la fuente de cada resultado.

alter table activities add column search tsvector generated always as (
  setweight(to_tsvector('spanish', coalesce(name, '')), 'A') ||
  setweight(to_tsvector('spanish', coalesce(deliverable, '')), 'B') ||
  setweight(to_tsvector('spanish', coalesce(work_group, '')), 'C')
) stored;
create index on activities using gin (search);

alter table records add column search tsvector generated always as (
  setweight(to_tsvector('spanish', coalesce(concept, '')), 'A') ||
  setweight(to_tsvector('spanish', coalesce(detail, '')), 'B') ||
  setweight(to_tsvector('spanish', coalesce(subject, '')), 'C')
) stored;
create index on records using gin (search);

create function current_catalog_version() returns text
language sql stable set search_path = '' as $$
  select max(version_id) from public.catalog_versions
$$;

-- Se ejecuta con los permisos de quien pregunta: las políticas de fila siguen aplicando.
create function search_catalog(query text, max_results integer default 10, version text default null)
returns table (
  version_id text, kind text, id text, title text, excerpt text,
  source_id text, source_title text, locator text, rank real
)
language sql stable set search_path = '' as $$
  with q as (
    select pg_catalog.websearch_to_tsquery('pg_catalog.spanish', query) as ts,
           coalesce(version, public.current_catalog_version()) as v
  ),
  hits as (
    select a.version_id, 'activity' as kind, a.id, a.name as title, a.deliverable as excerpt,
           a.base_source_id as source_id, r.locator, pg_catalog.ts_rank(a.search, q.ts) as rank
    from q
    join public.activities a on a.version_id = q.v and a.search operator(pg_catalog.@@) q.ts
    left join public.records r on r.version_id = a.version_id and r.id = a.base_record_id
    union all
    select r.version_id, 'record', r.id, coalesce(r.concept, r.subject), r.detail,
           r.source_id, r.locator, pg_catalog.ts_rank(r.search, q.ts)
    from q
    join public.records r on r.version_id = q.v and r.search operator(pg_catalog.@@) q.ts
  )
  select h.version_id, h.kind, h.id, h.title, h.excerpt, h.source_id, s.title, h.locator, h.rank
  from hits h
  left join public.sources s on s.version_id = h.version_id and s.id = h.source_id
  order by h.rank desc, h.kind, h.id
  limit least(greatest(max_results, 1), 50)
$$;

revoke all on function current_catalog_version(), search_catalog(text, integer, text) from public, anon;
grant execute on function current_catalog_version(), search_catalog(text, integer, text) to authenticated, service_role;
