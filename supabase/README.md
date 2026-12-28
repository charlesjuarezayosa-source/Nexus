# Arquitectura de la base de datos

PostgreSQL en Supabase. Solo estructura: este repositorio es público y no contiene datos ni claves.

## Migraciones (en este orden)

| Archivo | Contenido |
|---|---|
| `20261224000000_catalogo.sql` | El Excel maestro: una tabla por hoja |
| `20261224000100_acceso.sql` | Organizaciones, proyectos, conversaciones y permisos |
| `20261224000200_busqueda.sql` | Búsqueda en español que devuelve la fuente |
| `20261224000300_contexto.sql` | Título, nota y encabezados de cada hoja; explicación de las celdas «Uso» y «Alcance» |

## Catálogo

Cada fila se identifica por `version_id` e ID, así que varias ediciones del libro conviven. Las carga `importador/`.

```mermaid
erDiagram
  catalog_versions ||--o{ sources : version
  sources ||--o{ records : "origen de"
  records ||--o{ links : "respalda"
  activities ||--o{ links : "tiene"
  phases ||--o{ activities : agrupa
  processes ||--o{ activities : referencia
  records ||--o| scopes : condicion
  activities ||--o| roles : responsables
  activities ||--o{ uses : utilidad
```

| Grupo | Tabla (hoja) |
|---|---|
| Núcleo | `activities` (Actividades), `records` (Registros), `links` (Vínculos), `sources` (Fuentes), `scopes` (Alcances) |
| Clasificación | `phases` (Fases), `processes` (Procesos), `roles` (Roles), `uses` (Usos) |
| Referencias | `concepts` (Conceptos), `techniques` (Técnicas), `frameworks` (Otros marcos), `applications` (Aplicaciones), `pm8_pages` (Páginas PM8), `contribution_pages` (Aportes) |
| Control documental | `readings` (Lecturas), `edition_comparisons` (Ediciones), `sheet_inventory` (Inventario), `version_history` (Versiones), `dictionary` (Diccionario) |
| OneDrive | `routes` (Rutas), `drive_objects` (Objetos) |

## Contexto del libro

- `sheet_context`: por cada hoja, su título, la nota de cómo leerla, los encabezados originales y las anotaciones sueltas.
- `activity_context` y `record_context` (vistas): devuelven el texto al que remiten las celdas «Uso» y «Alcance».

No se guardan los formatos, colores ni botones de navegación: las relaciones se siguen por ID.

## Trabajo de los usuarios

```mermaid
erDiagram
  organizations ||--o{ members : tiene
  organizations ||--o{ projects : tiene
  projects ||--o{ conversations : contiene
  conversations ||--o{ messages : historial
  conversations ||--o{ fronts : "un frente por etapa"
  fronts ||--o{ restrictions : bloqueos
```

## Quién puede qué

| Persona | Acceso |
|---|---|
| Sin sesión, o con cuenta pero sin organización | Nada |
| Miembro | Lee el catálogo; ve y crea proyectos de su organización; solo ve sus propias conversaciones |
| Administrador | Lo anterior y el inventario de OneDrive (`routes`, `drive_objects`) |

- Las organizaciones y los miembros se dan de alta desde Supabase, no desde la aplicación.
- El catálogo solo lo escribe el importador.
- Los mensajes no se editan ni se borran sueltos; se borran con su conversación.
- El catálogo es común a todas las organizaciones.

## Búsqueda

`search_catalog('texto', 10)` busca en actividades y registros de la última versión cargada y devuelve ID, fuente y localizador. Usa el diccionario `spanish` de PostgreSQL, que distingue tildes.

## Probar en local

Desde `importador/`:

```powershell
uv run --python 3.12 --with-requirements requirements.txt --with pgserver python -m unittest test_importar test_permisos
```

## Función `asistente`

Recibe `{ "pregunta": "..." }` de un usuario con sesión, busca con `search_catalog` usando sus permisos y responde citando los registros. Sin citas válidas responde que no consta. Sin el secreto `OPENAI_API_KEY` devuelve solo los registros encontrados y no envía nada fuera.

Secretos (Edge Functions → Secrets): `OPENAI_API_KEY` y, opcionalmente, `OPENAI_MODEL`.

Publicar, desde la raíz del repositorio:

```
npx supabase login
npx supabase functions deploy asistente --project-ref <ref-del-proyecto> --no-verify-jwt
```

`--no-verify-jwt` desactiva la comprobación previa de la plataforma; la función valida la sesión por sí misma.

Desde la migración `20261228000000_otro_formato.sql`, `scopes.other_format_id` puede ser un registro o una fuente; lo comprueba el importador.
