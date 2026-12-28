-- Desde la v0013, "Otro formato" de un alcance puede ser un registro o una fuente.
-- El importador comprueba que el código exista en una de las dos hojas.
alter table scopes drop constraint scopes_version_id_other_format_id_fkey;
