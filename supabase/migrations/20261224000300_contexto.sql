-- Contexto del libro: lo que explica cada hoja y lo que en Excel solo se ve siguiendo un enlace.

create table sheet_context (
  version_id  text not null references catalog_versions on delete cascade,
  sheet_name  text not null,
  table_name  text not null,
  title       text,            -- celda B2
  note        text,            -- celda B5: cómo leer la hoja
  columns     jsonb not null,  -- columna de la tabla -> encabezado original en el Excel
  other_cells jsonb,           -- anotaciones sueltas fuera de la tabla
  primary key (version_id, sheet_name)
);
alter table sheet_context enable row level security;
revoke all on sheet_context from anon, authenticated;
grant select on sheet_context to authenticated;
grant all on sheet_context to service_role;
-- Las hojas del inventario de OneDrive siguen siendo solo para administradores.
create policy miembro_lee on sheet_context for select to authenticated using (
  (select private.is_member()) and (table_name not in ('routes', 'drive_objects') or (select private.is_admin()))
);

-- En "Actividades", la celda "Uso" remite a la hoja Usos del mismo grupo de trabajo.
create view activity_context with (security_invoker = true) as
  select a.version_id, a.id,
         case when a.usage_note = 'Uso' then u.practical_use else a.usage_note end as explanation
  from activities a
  left join uses u on u.version_id = a.version_id and u.work_group = a.work_group;

-- En "Registros", "Uso" remite a la explicación de su actividad y "Alcance" a la de su alcance.
create view record_context with (security_invoker = true) as
  select r.version_id, r.id,
         case r.usage_note
           when 'Uso' then (select string_agg(distinct c.explanation, ' ')
                            from links l
                            join activity_context c on c.version_id = l.version_id and c.id = l.activity_id
                            where l.version_id = r.version_id and l.record_id = r.id)
           -- Un registro puede ser "otro formato" de un alcance ya descrito bajo otro registro.
           when 'Alcance' then (select string_agg(distinct s.usage_note, ' ') from scopes s
                                where s.version_id = r.version_id and r.id in (s.record_id, s.other_format_id))
           else r.usage_note
         end as explanation
  from records r;

revoke all on activity_context, record_context from anon, authenticated;
grant select on activity_context, record_context to authenticated, service_role;
