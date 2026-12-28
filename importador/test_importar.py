"""Pruebas del importador con un libro inventado y un PostgreSQL temporal.

No usan datos reales: el repositorio es público.
"""
import datetime as dt
import shutil
import tempfile
import unittest
from pathlib import Path

import openpyxl
import pgserver
import psycopg
from openpyxl.worksheet.hyperlink import Hyperlink
from openpyxl.worksheet.table import Table

import importar

MIGRATIONS = sorted((Path(__file__).parent.parent / "supabase" / "migrations").glob("*.sql"))

# Piezas de Supabase que usan las migraciones: roles, auth.users y auth.uid.
SUPABASE = """
drop schema if exists public, auth, private cascade;
create schema public;
grant usage on schema public to public;
do $$ begin
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
exception when duplicate_object then null;
end $$;
create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated;
"""


def apply_schema(conn):
    conn.execute(SUPABASE)
    for migration in MIGRATIONS:
        conn.execute(migration.read_text(encoding="utf-8"))

# Una fila coherente por hoja; las columnas no citadas quedan vacías.
ROWS = {
    "phases": {"id": "F01"},
    "sources": {"id": "S1", "title": "Documento", "bytes": 10},
    "pm8_pages": {"pdf_page": 1},
    "processes": {"source_id": "S1", "section": "1.1", "pdf_page": 1},
    "records": {"id": "R1", "source_id": "S1"},
    "activities": {"id": "A1", "name": "Acción de ejemplo", "phase_id": "F01", "pmbok_section": "1.1",
                   "base_source_id": "S1", "base_record_id": "R1", "link_count": 1},
    "links": {"activity_id": "A1", "record_id": "R1", "source_id": "S1", "link_type": "Procedencia"},
    "scopes": {"record_id": "R1", "quantity": "1–2", "associated_value": 1.5, "activity_id": "A1"},
    "uses": {"id": "U1", "activity_id": "A1", "record_id": "R1"},
    "roles": {"activity_id": "A1", "previous_activity_id": "A1"},
    "frameworks": {"source_id": "S1", "native_code": "5.1", "example_activity_id": "A1"},
    "applications": {"source_id": "S1", "activity_id": "A1"},
    "concepts": {"id": "C1", "pdf_page": 1},
    "techniques": {"id": "T1", "pdf_page": 1},
    "readings": {"id": "L1", "source_id": "S1"},
    "edition_comparisons": {"reading_id": "L1"},
    "sheet_inventory": {"source_id": "S1", "sheet_name": "Hoja1"},
    "contribution_pages": {"pdf_page": 1},
    "routes": {"key": "K1"},
    "version_history": {"label": "v0001", "cutoff_date": "2026-01-01", "activity_count": 1},
    "drive_objects": {"key": "K1", "object_id": "O1", "modified_at": dt.datetime(2026, 1, 1, 12, 0)},
}


def build_workbook(path, change=None):
    wb = openpyxl.Workbook()
    wb.remove(wb.active)
    for name, table, spec in importar.SHEETS:
        ws = wb.create_sheet(name)
        ws["B2"], ws["B5"] = f"Título de {name}", f"Cómo leer {name}"
        for col, (header, column, _) in enumerate(spec, importar.FIRST_COL):
            ws.cell(importar.HEADER_ROW, col, header)
            if table != "dictionary":
                ws.cell(importar.HEADER_ROW + 1, col, ROWS[table].get(column))
    for offset, (name, _, _) in enumerate(importar.SHEETS):
        row = importar.HEADER_ROW + 1 + offset
        wb["Diccionario"].cell(row, 2, name)
        wb["Diccionario"].cell(row, 6, len(importar.SHEETS) if name == "Diccionario" else 1)
    wb["Fuentes"]["D7"].hyperlink = "https://example.test/documento"
    if change:
        change(wb)
    wb.save(path)


class ImporterTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.dir = Path(tempfile.mkdtemp())
        cls.server = pgserver.get_server(cls.dir / "pg", cleanup_mode="stop")
        cls.url = cls.server.get_uri()

    @classmethod
    def tearDownClass(cls):
        cls.server.cleanup()
        shutil.rmtree(cls.dir, ignore_errors=True)

    def setUp(self):
        self.conn = psycopg.connect(self.url, autocommit=True)
        apply_schema(self.conn)
        self.book = self.dir / "libro_v0001.xlsx"
        build_workbook(self.book)

    def tearDown(self):
        self.conn.close()

    def scalar(self, query):
        return self.conn.execute(query).fetchone()[0]

    def test_counts_match_and_second_load_does_not_duplicate(self):
        _, counts, warnings, loaded = importar.load(self.conn, self.book)
        self.assertTrue(loaded)
        self.assertEqual(warnings, [])
        self.assertFalse(importar.load(self.conn, self.book)[3])
        self.assertTrue(importar.load(self.conn, self.book, replace=True)[3])
        for table, total in counts.items():
            self.assertEqual(self.scalar(f"select count(*) from {table}"), total, table)
        self.assertEqual(self.scalar("select urls->>'title' from sources"), "https://example.test/documento")

    def test_sheet_context_is_kept(self):
        build_workbook(self.book, lambda wb: wb["Fases"].__setitem__("H7", "Nota suelta"))
        importar.load(self.conn, self.book)
        row = self.conn.execute("select title, note, columns->>'riba_stages', other_cells->>'H7' "
                                "from sheet_context where sheet_name = 'Fases'").fetchone()
        self.assertEqual(row, ("Título de Fases", "Cómo leer Fases", "Etapas RIBA afines", "Nota suelta"))

    def test_coded_cells_are_expanded(self):
        def abbreviate(wb):
            phase = wb["Actividades"]["G7"]
            phase.value = "F"
            phase.hyperlink = Hyperlink(ref="G7", location="'Fases'!B7", tooltip="recortado")
            link = wb["Vínculos"]["F7"]
            link.value = "P"
            link.hyperlink = Hyperlink(ref="F7", location="'Diccionario'!B7", tooltip="Procedencia")

        build_workbook(self.book, abbreviate)
        importar.load(self.conn, self.book)
        full = openpyxl.load_workbook(self.book)["Fases"]["B7"].value
        self.assertEqual(self.scalar("select phase_name from activities"), full)
        self.assertEqual(self.scalar("select link_type from links"), "Procedencia")

    def test_dates_written_as_excel_numbers_are_read(self):
        self.assertEqual(importar.convert(46023.5, "utc"), dt.datetime(2026, 1, 1, 12, tzinfo=dt.timezone.utc))
        self.assertEqual(importar.convert(46023, "date"), dt.date(2026, 1, 1))

    def test_every_table_has_row_level_security(self):
        self.assertEqual(self.scalar("select count(*) from pg_tables where schemaname = 'public' "
                                     "and not rowsecurity"), 0)

    def test_different_file_with_same_version_is_refused(self):
        importar.load(self.conn, self.book)
        build_workbook(self.book, lambda wb: wb["Fases"].__setitem__("C7", "Otro nombre"))
        with self.assertRaisesRegex(importar.ImportFailure, "archivo distinto"):
            importar.load(self.conn, self.book)

    def test_broken_reference_loads_nothing(self):
        build_workbook(self.book, lambda wb: wb["Vínculos"].__setitem__("B7", "A999"))
        with self.assertRaises(psycopg.errors.ForeignKeyViolation):
            importar.load(self.conn, self.book)
        self.assertEqual(self.scalar("select count(*) from catalog_versions"), 0)

    def test_declared_count_must_match(self):
        build_workbook(self.book, lambda wb: wb["Fases"].append([None, "F02"]))
        with self.assertRaisesRegex(importar.ImportFailure, "Fases: Diccionario declara 1"):
            importar.load(self.conn, self.book)

    def test_renamed_column_is_rejected(self):
        build_workbook(self.book, lambda wb: wb["Fases"].__setitem__("B6", "Código"))
        with self.assertRaisesRegex(importar.ImportFailure, "encabezados"):
            importar.read_workbook(self.book)

    def test_rows_below_the_excel_table_are_loaded(self):
        def short_table(wb):
            wb["Fases"].append([None, "F02"])
            wb["Fases"].add_table(Table(displayName="BD_fases", ref="B6:E7"))
            wb["Diccionario"]["F8"] = 2  # fila de Fases en el diccionario
        build_workbook(self.book, short_table)
        _, _, data, _, warnings = importar.read_workbook(self.book)
        self.assertEqual(len(data["phases"]), 2)
        self.assertTrue(any("termina en E7" in w for w in warnings))


if __name__ == "__main__":
    unittest.main()
