"""Carga el Excel maestro de preconstrucción en PostgreSQL.

    python importar.py LIBRO.xlsx --solo-validar
    python importar.py LIBRO.xlsx              (usa la variable de entorno DATABASE_URL)

Todo entra en una sola transacción: o coincide con el libro o no se carga nada.
"""
import argparse
import datetime as dt
import hashlib
import json
import os
import re
import sys
from collections import Counter
from decimal import Decimal
from pathlib import Path

import openpyxl
from openpyxl.utils import get_column_letter, range_boundaries
from openpyxl.utils.datetime import from_excel

HEADER_ROW = 6
FIRST_COL = 2  # la columna A queda vacía en todas las hojas


def cols(spec):
    """'Encabezado=columna:tipo; ...' -> [(encabezado, columna, tipo)]. Tipo por defecto: texto."""
    result = []
    for item in spec.split(";"):
        header, target = item.strip().split("=")
        column, _, kind = target.partition(":")
        result.append((header, column, kind or "text"))
    return result


# En orden de carga: cada tabla va después de las que referencia.
SHEETS = [
    ("Diccionario", "dictionary", cols("Tabla=table_name; Unidad de información=unit; Clave=key_name; "
        "Relaciones=relations; Filas=row_count:int; Definición y alcance=definition")),
    ("Fases", "phases", cols("ID fase=id; Fase de referencia=name; Qué comprende=includes; "
        "Etapas RIBA afines=riba_stages")),
    ("Fuentes", "sources", cols("ID fuente=id; Tipo=kind; Documento o recurso=title; "
        "Organización o ámbito=organization; Edición o corte=edition; Extensión=extent; "
        "Cobertura temática=coverage; OneDrive Personal=onedrive_url; Publicación de origen=publication_url; "
        "SHA-256=sha256; Bytes=bytes:int; ID en OneDrive=onedrive_id; Revisión técnica=revision_tag")),
    ("Páginas PM8", "pm8_pages", cols("Pág. PDF=pdf_page:int; Área o capítulo=chapter; "
        "Contenido identificado=content")),
    ("Procesos", "processes", cols("Fuente=source_id; Sección=section; Clase=kind; Proceso=name; "
        "Dominio=domain; Área de enfoque=focus_area; Pág. PDF=pdf_page:int; Entradas seleccionadas=inputs; "
        "Técnica o herramienta aplicada=technique; Salidas seleccionadas=outputs; Figura=figure")),
    ("Registros", "records", cols("ID registro=id; ID fuente=source_id; Localizador=locator; "
        "Clase de registro=record_class; Materia=subject; Concepto de origen=concept; "
        "Detalle o referencia cruzada=detail; Naturaleza=nature; Tareas vinculadas=task_count:int; "
        "Comentario de uso=usage_note")),
    ("Actividades", "activities", cols("ID actividad=id; Actividad elemental=name; "
        "Producto o evidencia=deliverable; Grupo de trabajo=work_group; ID fase=phase_id; "
        "Fase de referencia=phase_name; Dominio PMBOK=pmbok_domain; Sección PMBOK=pmbok_section; "
        "Proceso de referencia=process_name; Área de enfoque=focus_area; Fuente base=base_source_id; "
        "Registro base=base_record_id; Vínculos de origen=link_count:int; Comentario de uso=usage_note")),
    ("Vínculos", "links", cols("ID actividad=activity_id; ID registro=record_id; ID fuente=source_id; "
        "Localizador de origen=locator; Tipo de vínculo=link_type")),
    ("Alcances", "scopes", cols("ID registro=record_id; Servicio o caso=service_case; "
        "Criterio comparable=criterion; Valor o condición de origen=source_value; Clase=kind; "
        "ID fase=phase_id; Fuente=source_id; Tipo de documento=document_type; Rol indicado=stated_role; "
        "Cantidad o valor=quantity; Unidad y base=unit_basis; Valor asociado=associated_value:num; "
        "Unidad asociada=associated_unit; ID actividad=activity_id; Otro formato=other_format_id; "
        "Comentario de uso=usage_note")),
    ("Usos", "uses", cols("ID de uso=id; Grupo de trabajo=work_group; "
        "Uso práctico del resultado=practical_use; Actividad de referencia=activity_id; "
        "ID registro base=record_id")),
    ("Roles", "roles", cols("ID actividad=activity_id; Rol ejecutor=executor_role; "
        "Rol decisor=decider_role; ID antecedente=previous_activity_id; "
        "Resultado posterior relacionado=related_result")),
    ("Otros marcos", "frameworks", cols("ID fuente=source_id; Código nativo=native_code; Clase=kind; "
        "Apartado o etapa=name; Familia=family; Pág. PDF=pdf_page:int; ID de ejemplo=example_activity_id; "
        "Sección PMI afín=pmbok_section")),
    ("Aplicaciones", "applications", cols("Fuente=source_id; Materia=subject; ID actividad=activity_id; "
        "Aplicación específica=application; Producto o límite=product_or_limit")),
    ("Conceptos", "concepts", cols("ID concepto=id; Clase=kind; Sección=section; "
        "Concepto en español=name_es; Original inglés=name_en; Aplicación a preconstrucción=application; "
        "Pág. PDF=pdf_page:int")),
    ("Técnicas", "techniques", cols("ID término=id; Capítulo=chapter; Nombre en español=name_es; "
        "Nombre original=name_en; Ejemplo de aplicación=example; Sección PMI afín=pmbok_section; "
        "Pág. PDF=pdf_page:int")),
    ("Lecturas", "readings", cols("ID lectura=id; ID fuente=source_id; Nombre en OneDrive=file_name; "
        "Ruta de origen=source_path; ID de objeto=object_id; Etiqueta de revisión=revision_tag; "
        "SHA-256=sha256; Enlace al original=original_url; Relación=relation; Unidades=units; "
        "Método de extracción=method")),
    ("Ediciones", "edition_comparisons", cols("ID lectura=reading_id; Hojas leídas=sheets_read:int; "
        "Textos distintos=distinct_texts:int; Diferencias de texto=text_differences:int; "
        "Alcance de la comparación=comparison_scope")),
    ("Inventario", "sheet_inventory", cols("ID fuente=source_id; Hoja original=sheet_name; "
        "Visibilidad=visibility; Celdas con contenido=filled_cells:int; Fórmulas de origen=formula_count:int; "
        "Filas de matrices=matrix_rows:int")),
    ("Aportes", "contribution_pages", cols("Pág. PDF=pdf_page:int; Tema observado=topic; Ámbito=area")),
    ("Rutas", "routes", cols("Clave=key; Prioridad=priority:int; Carpeta=folder; "
        "ID en OneDrive Personal=onedrive_id; Enlace=url; Alcance=scope_note")),
    ("Versiones", "version_history", cols("Versión=label; Fecha de corte=cutoff_date:date; "
        "Actividades=activity_count:int; Contenido de la edición=content; Enlace de respaldo=backup_url")),
    ("Objetos", "drive_objects", cols("Clave=key; Clase=kind; Carpeta o formato=folder_or_format; "
        "Carpeta madre=parent_key; ID lectura=reading_id; Archivos directos=direct_files:int; "
        "Subcarpetas=subfolders:int; Bytes=bytes:int; ID de objeto=object_id; "
        "SHA-256 de contenido=content_sha256; Etiqueta de revisión=revision_tag; "
        "SHA-256 del nombre=name_sha256; Modificación UTC=modified_at:utc; Páginas de lista=list_pages:int")),
]
# Desde la v0009 algunas celdas traen un código enlazado en lugar del texto. "destino": el texto está en la
# celda enlazada; "nota": solo en el texto emergente.
ENCODED = {
    ("records", "record_class"): "destino", ("records", "subject"): "destino", ("records", "detail"): "destino",
    ("activities", "phase_name"): "destino", ("activities", "pmbok_domain"): "destino",
    ("activities", "process_name"): "destino", ("activities", "focus_area"): "destino",
    ("links", "link_type"): "nota",
}
URL_TABLES = {"sources", "readings", "routes", "version_history", "drive_objects"}


class ImportFailure(Exception):
    pass


def convert(value, kind):
    if value is None or value == "":
        return None
    # Una fecha sin formato llega como el número de serie de Excel.
    if kind in ("date", "utc") and isinstance(value, (int, float)) and not isinstance(value, bool):
        value = from_excel(value)
    if isinstance(value, float) and value.is_integer():
        value = int(value)
    if kind == "text":
        if isinstance(value, (dt.date, dt.time)):
            raise ValueError("fecha en una columna de texto")
        return str(value)
    if kind == "int":
        if isinstance(value, bool) or not re.fullmatch(r"-?\d+", str(value).strip()):
            raise ValueError("no es un número entero")
        return int(value)
    if kind == "num":
        return Decimal(str(value))
    if kind == "date":
        return value.date() if isinstance(value, dt.datetime) else dt.date.fromisoformat(str(value))
    if kind == "utc":
        moment = value if isinstance(value, dt.datetime) else dt.datetime.fromisoformat(str(value))
        return moment if moment.tzinfo else moment.replace(tzinfo=dt.timezone.utc)
    raise AssertionError(kind)


def full_text(cell, mode):
    """Texto completo de una celda abreviada; el valor de la celda si no lo está."""
    link = cell.hyperlink
    if link is None or link.target or not link.location:
        return cell.value
    if mode == "nota":
        return link.tooltip or cell.value
    sheet, _, ref = link.location.rpartition("!")
    workbook = cell.parent.parent
    value = workbook[sheet.strip("'")][ref].value if sheet.strip("'") in workbook.sheetnames else None
    return value if value not in (None, "") else cell.value


def read_sheet(ws, table, spec, errors, warnings):
    headers = [h for h, _, _ in spec]
    found = [ws.cell(HEADER_ROW, c).value for c in range(FIRST_COL, ws.max_column + 1)]
    while found and found[-1] in (None, ""):
        found.pop()
    if found != headers:
        errors.append(f"{ws.title}: los encabezados de la fila {HEADER_ROW} cambiaron. "
                      f"Esperados: {headers}. Encontrados: {found}")
        return []

    last_col = FIRST_COL + len(spec) - 1
    rows, last_row, stray = [], HEADER_ROW, []
    for cells in ws.iter_rows(min_row=HEADER_ROW + 1, min_col=FIRST_COL):
        inside, outside = cells[:len(spec)], cells[len(spec):]
        stray += [c.coordinate for c in outside if c.value not in (None, "")]
        if all(c.value in (None, "") for c in inside):
            continue
        row, urls = {}, {}
        for cell, (header, column, kind) in zip(inside, spec):
            if cell.data_type == "f":
                errors.append(f"{ws.title}!{cell.coordinate}: hay una fórmula; se esperan valores")
                continue
            try:
                mode = ENCODED.get((table, column))
                row[column] = convert(full_text(cell, mode) if mode else cell.value, kind)
            except (ValueError, ArithmeticError) as exc:
                errors.append(f"{ws.title}!{cell.coordinate} ({header}): {exc}: {cell.value!r}")
            link = cell.hyperlink
            if link is not None and link.target:
                target = link.target + (f"#{link.location}" if link.location else "")
                if target != cell.value:
                    urls[column] = target
        rows.append((row, urls))
        last_row = cells[0].row

    if stray:
        warnings.append(f"{ws.title}: hay anotaciones fuera de la tabla en {', '.join(stray[:5])} (se guardan aparte)")
    for table in ws.tables.values():
        _, _, end_col, end_row = range_boundaries(table.ref)
        if end_col == last_col and end_row < last_row:
            warnings.append(f"{ws.title}: la tabla de Excel termina en {get_column_letter(end_col)}{end_row} "
                            f"pero hay datos hasta la fila {last_row} (se cargan todos)")
    return rows


def sheet_context(ws, table, spec):
    """Título, nota de lectura, encabezados originales y anotaciones sueltas de una hoja."""
    loose = {c.coordinate: str(c.value)
             for row in ws.iter_rows(min_row=HEADER_ROW, min_col=FIRST_COL + len(spec))
             for c in row if c.value not in (None, "")}
    return (ws.title, table, ws["B2"].value, ws["B5"].value,
            json.dumps({column: header for header, column, _ in spec}, ensure_ascii=False),
            json.dumps(loose, ensure_ascii=False) if loose else None)


def read_workbook(path):
    """Devuelve (versión, fecha de corte, {tabla: [(fila, urls)]}, contexto, avisos) o lanza ImportFailure."""
    wb = openpyxl.load_workbook(path)
    errors, warnings, data = [], [], {}
    expected = {name for name, _, _ in SHEETS}
    if set(wb.sheetnames) != expected:
        raise ImportFailure(f"Las hojas cambiaron. Faltan: {sorted(expected - set(wb.sheetnames))}. "
                            f"Sobran: {sorted(set(wb.sheetnames) - expected)}")
    for name, table, spec in SHEETS:
        data[table] = read_sheet(wb[name], table, spec, errors, warnings)
    if errors:
        raise ImportFailure("\n".join(errors[:30]))

    known = {row["id"] for table in ("records", "sources") for row, _ in data[table]}
    unknown = sorted({row["other_format_id"] for row, _ in data["scopes"]} - known - {None})
    if unknown:
        errors.append(f"Alcances: 'Otro formato' no está en Registros ni en Fuentes: {', '.join(unknown[:5])}")

    declared = {row["table_name"]: row["row_count"] for row, _ in data["dictionary"]}
    for name, table, _ in SHEETS:
        if declared.get(name) != len(data[table]):
            errors.append(f"{name}: Diccionario declara {declared.get(name)} filas y la hoja tiene {len(data[table])}")

    history = [row for row, _ in data["version_history"]]
    if not history:
        raise ImportFailure("La hoja Versiones está vacía")
    current = max(history, key=lambda row: row["label"] or "")
    version = current["label"]
    if not re.fullmatch(r"v\d{4}", version or ""):
        errors.append(f"Versiones: etiqueta de versión no válida: {version!r}")
    in_name = re.search(r"_(v\d{4})(?!\d)", Path(path).name)
    if in_name and in_name.group(1) != version:
        errors.append(f"El nombre del archivo dice {in_name.group(1)} y la hoja Versiones dice {version}")
    if current["activity_count"] != len(data["activities"]):
        errors.append(f"Versiones declara {current['activity_count']} actividades y hay {len(data['activities'])}")
    if errors:
        raise ImportFailure("\n".join(errors))

    # "Vínculos de origen" cuenta los vínculos que no son afinidades propuestas.
    origin = Counter(row["activity_id"] for row, _ in data["links"] if row["link_type"] != "Afinidad propuesta")
    off = [row["id"] for row, _ in data["activities"] if row["link_count"] != origin[row["id"]]]
    if off:
        warnings.append(f"Actividades: 'Vínculos de origen' no cuadra con la hoja Vínculos en {len(off)} "
                        f"filas, p. ej. {', '.join(off[:5])}")
    context = [sheet_context(wb[name], table, spec) for name, table, spec in SHEETS]
    return version, current["cutoff_date"], data, context, warnings


def count_rows(cur, table, version):
    cur.execute(f"select count(*) from {table} where version_id = %s", (version,))
    return cur.fetchone()[0]


def load(conn, path, replace=False):
    """Carga el libro. Devuelve (versión, {tabla: filas}, avisos, cargado)."""
    sha = hashlib.sha256(Path(path).read_bytes()).hexdigest()
    version, cutoff, data, context, warnings = read_workbook(path)
    counts = {table: len(rows) for table, rows in data.items()}
    counts["sheet_context"] = len(context)

    with conn.transaction(), conn.cursor() as cur:
        cur.execute("select pg_advisory_xact_lock(hashtext('nexus:catalogo'))")
        cur.execute("select file_sha256 from catalog_versions where version_id = %s", (version,))
        previous = cur.fetchone()
        if previous and previous[0] == sha and not replace:
            for table, total in counts.items():
                if count_rows(cur, table, version) != total:
                    raise ImportFailure(f"{table}: la base no coincide con el libro; use --reemplazar")
            return version, counts, warnings, False
        if previous and not replace:
            raise ImportFailure(f"{version} ya está cargada desde un archivo distinto. "
                                "Publique una versión nueva o use --reemplazar.")
        cur.execute("delete from catalog_versions where version_id = %s", (version,))
        cur.execute("insert into catalog_versions (version_id, file_name, file_sha256, cutoff_date, row_counts) "
                    "values (%s, %s, %s, %s, %s)",
                    (version, Path(path).name, sha, cutoff, json.dumps(counts)))
        for _, table, spec in SHEETS:
            columns = ["version_id"] + [column for _, column, _ in spec]
            with_urls = table in URL_TABLES
            if with_urls:
                columns.append("urls")
            with cur.copy(f"copy {table} ({', '.join(columns)}) from stdin") as copy:
                for row, urls in data[table]:
                    values = [version] + [row[column] for _, column, _ in spec]
                    if with_urls:
                        values.append(json.dumps(urls) if urls else None)
                    copy.write_row(values)
            stored = count_rows(cur, table, version)
            if stored != counts[table]:
                raise ImportFailure(f"{table}: se esperaban {counts[table]} filas y quedaron {stored}")
        with cur.copy("copy sheet_context (version_id, sheet_name, table_name, title, note, columns, "
                      "other_cells) from stdin") as copy:
            for row in context:
                copy.write_row((version, *row))
        if count_rows(cur, "sheet_context", version) != len(context):
            raise ImportFailure("No se guardó el contexto de todas las hojas")
    return version, counts, warnings, True


def main():
    parser = argparse.ArgumentParser(description="Carga el Excel maestro en PostgreSQL.")
    parser.add_argument("libro")
    parser.add_argument("--solo-validar", action="store_true", help="revisa el libro sin conectarse")
    parser.add_argument("--reemplazar", action="store_true", help="vuelve a cargar una versión existente")
    args = parser.parse_args()
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")

    try:
        if args.solo_validar:
            version, _, data, _, warnings = read_workbook(args.libro)
            counts = {table: len(rows) for table, rows in data.items()}
            status = "válida, no se cargó nada"
        else:
            url = os.environ.get("DATABASE_URL")
            if not url:
                raise ImportFailure("Falta la variable de entorno DATABASE_URL")
            import psycopg
            try:
                with psycopg.connect(url) as conn:
                    version, counts, warnings, loaded = load(conn, args.libro, args.reemplazar)
            except psycopg.Error as exc:
                raise ImportFailure(f"La base rechazó la carga, no se guardó nada: {exc}") from None
            status = "cargada" if loaded else "ya estaba cargada, sin cambios"
    except ImportFailure as exc:
        sys.exit(f"ERROR\n{exc}")

    for warning in warnings:
        print(f"AVISO {warning}")
    for name, table, _ in SHEETS:
        print(f"{name:<14} {counts[table]:>6}")
    print(f"Total {sum(counts[table] for _, table, _ in SHEETS)} filas. Versión {version}: {status}.")


if __name__ == "__main__":
    main()
