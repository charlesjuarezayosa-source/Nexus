# Importador del catálogo

Carga el Excel maestro en PostgreSQL con el esquema de `supabase/migrations/`. El Excel y la cadena de conexión nunca se guardan en el repositorio.

Necesita [uv](https://docs.astral.sh/uv/). Desde esta carpeta, en PowerShell:

```powershell
uv run --python 3.12 --with-requirements requirements.txt python importar.py "C:\ruta\libro_v0006.xlsx" --solo-validar
```

Para cargar, define `DATABASE_URL` en la sesión y quita `--solo-validar`. El esquema se aplica antes, una sola vez.

Pruebas (libro inventado y PostgreSQL temporal):

```powershell
uv run --python 3.12 --with-requirements requirements.txt --with pgserver python -m unittest -v test_importar
```

## Qué comprueba

- Las hojas y los encabezados de la fila 6 son exactamente los esperados.
- Cada hoja tiene las filas que declara `Diccionario`, y la base guarda esas mismas.
- El título, la nota y los encabezados de cada hoja se guardan en `sheet_context`.
- Las referencias entre hojas existen (claves foráneas). Si algo falla, no se carga nada.
- Cargar otra vez el mismo archivo no cambia nada. Un archivo distinto con la misma versión se rechaza salvo con `--reemplazar`.

Avisa sin detenerse si una tabla de Excel no abarca todas sus filas, si hay celdas fuera de la tabla o si `Vínculos de origen` no cuadra con la hoja `Vínculos`.

## Celdas abreviadas

Desde la v0009 algunas columnas traen un código con un enlace o una nota emergente (clase, materia y detalle de los registros; fase, dominio, proceso y enfoque de las actividades; tipo de vínculo). El importador guarda el texto completo. El libro no se modifica.
