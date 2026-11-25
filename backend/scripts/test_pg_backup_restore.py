"""Unit tests for scripts/pg_backup_restore.py. No database, no PostgreSQL tools and no network are used."""
import tempfile
from datetime import datetime
from pathlib import Path
from unittest import mock

from django.test import SimpleTestCase

from scripts import pg_backup_restore as tool


def conn(host="localhost", dbname="jaago_loadtest"):
    return tool.Connection(host=host, port=5432, user="u", dbname=dbname, password="s3cret-pw")


class UrlTests(SimpleTestCase):
    def test_parses_a_url_with_encoded_characters(self):
        parsed = tool.parse_url("postgres://me:p%40ss%3Aword@localhost:5433/jaago_loadtest")
        self.assertEqual((parsed.host, parsed.port, parsed.user, parsed.dbname), ("localhost", 5433, "me", "jaago_loadtest"))
        self.assertEqual(parsed.password, "p@ss:word")

    def test_the_password_never_appears_in_repr(self):
        self.assertNotIn("s3cret-pw", repr(conn()))

    def test_bad_urls_are_refused(self):
        for url in ("", "sqlite:///db.sqlite3", "postgres://u:p@localhost:5432/", "mysql://u@h/x"):
            with self.subTest(url=url), self.assertRaises(tool.Refused):
                tool.parse_url(url)

    def test_the_url_comes_from_the_environment_first(self):
        self.assertEqual(tool.load_source_url({"LOADTEST_DATABASE_URL": " postgres://a/b "}, Path("nope")), "postgres://a/b")
        self.assertEqual(tool.load_source_url({}, Path("does-not-exist.env")), "")


class SafetyPlanTests(SimpleTestCase):
    def test_a_local_loadtest_source_is_accepted(self):
        for host in ("localhost", "127.0.0.1", "::1", "LOCALHOST"):
            tool.check_plan(conn(host=host))

    def test_a_remote_host_is_refused(self):
        for host in ("db.example.org", "10.0.0.5", "staging.internal"):
            with self.subTest(host=host), self.assertRaises(tool.Refused):
                tool.check_plan(conn(host=host))

    def test_a_source_without_loadtest_in_its_name_is_refused(self):
        for name in ("soajaago", "prod", "jaago_staging"):
            with self.subTest(name=name), self.assertRaises(tool.Refused):
                tool.check_plan(conn(dbname=name))

    def test_only_the_exact_scratch_name_is_allowed(self):
        for name in ("jaago_loadtest", "jaago_restore_test2", "postgres", "Jaago_Restore_Test", ""):
            with self.subTest(name=name), self.assertRaises(tool.Refused):
                tool.check_plan(conn(), name)

    def test_the_source_can_never_be_the_target(self):
        with self.assertRaises(tool.Refused):  # a source that is itself named like the scratch database
            tool.check_plan(tool.Connection("localhost", 5432, "u", "jaago_restore_test", "x"), "jaago_restore_test")

    def test_production_settings_are_refused(self):
        with self.assertRaises(tool.Refused):
            tool.check_plan(conn(), tool.SCRATCH_NAME, "config.settings_prod")
        tool.check_plan(conn(), tool.SCRATCH_NAME, "config.settings_dev")


class ToolSelectionTests(SimpleTestCase):
    def test_the_exact_major_is_preferred_and_older_tools_are_never_used(self):
        candidates = [(17, Path("/pg17/bin")), (18, Path("/pg18/bin")), (19, Path("/pg19/bin"))]
        self.assertEqual(tool.pick_tool_dir(candidates, 18), Path("/pg18/bin"))
        self.assertEqual(tool.pick_tool_dir(candidates, 17), Path("/pg17/bin"))
        self.assertEqual(tool.pick_tool_dir([(17, Path("/pg17/bin")), (19, Path("/pg19/bin"))], 18), Path("/pg19/bin"))

    def test_tools_older_than_the_server_are_refused(self):
        with self.assertRaises(tool.Refused):
            tool.pick_tool_dir([(16, Path("/pg16/bin")), (17, Path("/pg17/bin"))], 18)
        with self.assertRaises(tool.Refused):
            tool.pick_tool_dir([], 18)


class FileTests(SimpleTestCase):
    def test_dump_names_carry_the_database_and_time(self):
        self.assertEqual(tool.dump_name("jaago_loadtest", datetime(2026, 11, 22, 9, 5, 7)), "jaago_loadtest-20261122-090507.dump")

    def test_sha256(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "x"
            path.write_bytes(b"abc")
            self.assertEqual(tool.sha256(path), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad")

    def test_backup_dir_is_inside_the_backend_and_ignored_by_git_and_docker(self):
        self.assertEqual(tool.BACKUP_DIR.name, "backups")
        for ignore in (".gitignore", ".dockerignore"):
            text = (tool.BACKEND_DIR / ignore).read_text(encoding="utf-8")
            self.assertIn("backups/", text)
            self.assertIn("*.dump", text)


class CompareTests(SimpleTestCase):
    def facts(self, **changes):
        base = {
            "tables": ["accounts_memberprofile", "django_migrations"],
            "rows": {"accounts_memberprofile": 100, "django_migrations": 36},
            "constraints": {"p": 2, "f": 1}, "indexes": 9, "sequences": {"s": 5},
            "migrations": [("accounts", "0001_initial")], "members": 100, "distinct_jaago_ids": 100,
            "max_jaago_id": "JG-2026-0100", "jaago_sequence": [(2026, 100)], "seeded_users": 100,
        }
        base.update(changes)
        return base

    def test_identical_copies_pass_every_check(self):
        results = tool.compare(self.facts(), self.facts())
        self.assertTrue(results)
        self.assertTrue(all(passed for _name, passed, _detail in results))

    def test_every_kind_of_difference_is_caught(self):
        for change in (
            {"rows": {"accounts_memberprofile": 99, "django_migrations": 36}, "members": 99},
            {"tables": ["accounts_memberprofile"]},
            {"constraints": {"p": 2}}, {"indexes": 8}, {"sequences": {"s": 4}},
            {"migrations": []}, {"distinct_jaago_ids": 99}, {"max_jaago_id": "JG-2026-0099"},
            {"jaago_sequence": [(2026, 99)]}, {"seeded_users": 99},
        ):
            with self.subTest(change=str(change)[:40]):
                results = tool.compare(self.facts(), self.facts(**change))
                self.assertTrue(any(not passed for _n, passed, _d in results))

    def test_details_never_contain_row_data(self):
        for _name, _passed, detail in tool.compare(self.facts(), self.facts()):
            self.assertNotIn("JG-2026", detail)


class CommandSafetyTests(SimpleTestCase):
    def test_restore_refuses_a_file_outside_the_backup_folder(self):
        with mock.patch.object(tool, "_context", return_value=(conn(), 18, Path("/bin"))), \
                tempfile.TemporaryDirectory() as folder:
            outside = Path(folder) / "x.dump"
            outside.write_bytes(b"x")
            with self.assertRaises(tool.Refused):
                tool.cmd_restore(mock.Mock(file=str(outside)))

    def test_restore_never_touches_a_non_empty_scratch_database(self):
        backups = tool.BACKUP_DIR
        backups.mkdir(exist_ok=True)
        dump = backups / "unit-test-dummy.dump"
        dump.write_bytes(b"x")
        self.addCleanup(lambda: dump.unlink(missing_ok=True))
        with mock.patch.object(tool, "_context", return_value=(conn(), 18, Path("/bin"))), \
                mock.patch.object(tool, "database_exists", return_value=True), \
                mock.patch.object(tool, "user_table_count", return_value=16), \
                mock.patch.object(tool, "_connect") as connect, \
                mock.patch.object(tool.subprocess, "run") as run:
            with self.assertRaisesMessage(tool.Refused, "Not touching it"):
                tool.cmd_restore(mock.Mock(file=str(dump)))
        connect.assert_not_called()  # no CREATE DATABASE
        run.assert_not_called()  # no pg_restore

    def test_the_source_is_only_read_by_backup(self):
        """pg_dump is the only thing started, and it is given no write option."""
        with mock.patch.object(tool, "_context", return_value=(conn(), 18, Path("/bin"))), \
                mock.patch.object(tool, "tool", return_value="pg_dump"), \
                mock.patch.object(tool, "BACKUP_DIR", Path(tempfile.mkdtemp())), \
                mock.patch.object(tool.subprocess, "run") as run:
            run.return_value = mock.Mock(returncode=1, stderr="boom")
            with self.assertRaises(tool.Refused):
                tool.cmd_backup(mock.Mock())
        command = run.call_args[0][0]
        self.assertEqual(command[0], "pg_dump")
        self.assertNotIn("s3cret-pw", " ".join(command))  # the password is not on the command line
        self.assertEqual(run.call_args[1]["env"]["PGPASSWORD"], "s3cret-pw")  # it travels in the child environment only
