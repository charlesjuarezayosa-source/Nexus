"""Comprueba las políticas de fila, las vistas y la búsqueda con todas las migraciones aplicadas."""
import shutil
import tempfile
import unittest
import uuid
from pathlib import Path

import pgserver
import psycopg

import importar
from test_importar import apply_schema, build_workbook

class PermissionsTest(unittest.TestCase):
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
        self.db = psycopg.connect(self.url, autocommit=True)
        apply_schema(self.db)
        book = self.dir / "libro_v0001.xlsx"
        build_workbook(book)
        importar.load(self.db, book)
        self.admin, self.ana, self.luis, self.outsider = (uuid.uuid4() for _ in range(4))
        for user in (self.admin, self.ana, self.luis, self.outsider):
            self.db.execute("insert into auth.users values (%s)", (user,))
        self.org = self.one("insert into organizations (name) values ('Una') returning id")
        other = self.one("insert into organizations (name) values ('Otra') returning id")
        for org, user, role in ((self.org, self.admin, "admin"), (self.org, self.ana, "member"),
                                (other, self.luis, "member")):
            self.db.execute("insert into members values (%s, %s, %s)", (org, user, role))
        self.project = self.one("insert into projects (organization_id, name) values (%s, 'P') returning id", self.org)

    def tearDown(self):
        self.db.close()

    def one(self, query, *params):
        return self.db.execute(query, params or None).fetchone()[0]

    def act_as(self, user, role="authenticated"):
        self.db.execute("reset role")
        self.db.execute("select set_config('test.uid', %s, false)", (str(user or ""),))
        self.db.execute(f"set role {role}")

    def start_conversation(self, user):
        self.act_as(user)
        conversation = self.one("insert into conversations (project_id) values (%s) returning id", self.project)
        self.db.execute("insert into messages (conversation_id, role, content) values (%s, 'user', 'hola')",
                        (conversation,))
        front = self.one("insert into fronts (conversation_id, stage_key) values (%s, 'idea') returning id", conversation)
        self.db.execute("insert into restrictions (front_id, number, kind) values (%s, 1, 0)", (front,))
        return conversation

    def denied(self, query, *params):
        with self.assertRaises(psycopg.errors.InsufficientPrivilege):
            self.db.execute(query, params)

    def test_outsider_sees_and_writes_nothing(self):
        conversation = self.start_conversation(self.ana)
        self.act_as(self.outsider)
        for table in ("organizations", "members", "projects", "conversations", "messages", "fronts",
                      "restrictions", "catalog_versions", "activities", "sources", "drive_objects"):
            self.assertEqual(self.one(f"select count(*) from {table}"), 0, table)
        self.assertEqual(self.db.execute("select * from search_catalog('ejemplo')").fetchall(), [])
        self.denied("insert into projects (organization_id, name) values (%s, 'x')", self.org)
        self.denied("insert into conversations (project_id) values (%s)", self.project)
        self.denied("insert into messages (conversation_id, role, content) values (%s, 'user', 'x')", conversation)

    def test_anonymous_has_no_access(self):
        self.act_as(None, "anon")
        self.denied("select * from activities")
        self.denied("select * from projects")
        self.denied("select * from search_catalog('ejemplo')")

    def test_server_role_can_read_and_search(self):
        self.act_as(None, "service_role")
        self.assertEqual(self.one("select count(*) from activities"), 1)
        self.assertEqual(len(self.db.execute("select * from search_catalog('acciones')").fetchall()), 1)

    def test_conversations_are_private(self):
        conversation = self.start_conversation(self.ana)
        self.assertEqual(self.one("select count(*) from restrictions"), 1)
        for other in (self.admin, self.luis):
            self.act_as(other)
            for table in ("conversations", "messages", "fronts", "restrictions"):
                self.assertEqual(self.one(f"select count(*) from {table}"), 0, table)
        self.denied("insert into conversations (project_id, created_by) values (%s, %s)", self.project, self.ana)
        self.denied("insert into fronts (conversation_id, stage_key) values (%s, 'obra')", conversation)

    def test_removed_member_loses_access(self):
        self.start_conversation(self.ana)
        self.db.execute("reset role")
        self.db.execute("delete from members where user_id = %s", (self.ana,))
        self.act_as(self.ana)
        self.assertEqual(self.one("select count(*) from messages"), 0)

    def test_catalog_is_read_only_and_inventory_is_for_admins(self):
        self.act_as(self.ana)
        self.assertEqual(self.one("select count(*) from activities"), 1)
        self.assertEqual(self.one("select count(*) from drive_objects"), 0)
        self.denied("delete from activities")
        self.denied("insert into members values (%s, %s, 'admin')", self.org, self.outsider)
        self.act_as(self.admin)
        self.assertEqual(self.one("select count(*) from drive_objects"), 1)

    def test_context_views_follow_the_workbook_pointers(self):
        self.db.execute("update activities set usage_note = 'Uso', work_group = 'G'")
        self.db.execute("update uses set work_group = 'G', practical_use = 'Para qué sirve'")
        self.db.execute("update records set usage_note = 'Uso'")
        self.act_as(self.ana)
        for view in ("activity_context", "record_context"):
            self.assertEqual(self.one(f"select explanation from {view}"), "Para qué sirve", view)
        self.assertEqual(self.one("select count(*) from sheet_context"), 20)
        self.act_as(self.outsider)
        for view in ("activity_context", "record_context", "sheet_context"):
            self.assertEqual(self.one(f"select count(*) from {view}"), 0, view)
        self.act_as(None, "anon")
        self.denied("select * from record_context")

    def test_front_cannot_close_without_validation(self):
        self.start_conversation(self.ana)
        with self.assertRaises(psycopg.errors.CheckViolation):
            self.db.execute("update fronts set status = 'cerrado'")

    def test_search_returns_the_source(self):
        self.act_as(self.ana)
        rows = self.db.execute("select kind, id, source_id, source_title, version_id "
                               "from search_catalog('acciones')").fetchall()
        self.assertEqual(rows, [("activity", "A1", "S1", "Documento", "v0001")])


if __name__ == "__main__":
    unittest.main()
