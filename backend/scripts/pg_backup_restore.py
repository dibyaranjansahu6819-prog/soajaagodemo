"""Local PostgreSQL backup and restore test (work plan v3 section 4 "Database", Task 1.12 "backup and restore test").

    python scripts/pg_backup_restore.py info
    python scripts/pg_backup_restore.py backup
    python scripts/pg_backup_restore.py restore --file backups/<dump file>
    python scripts/pg_backup_restore.py verify [--django]

This is a LOCAL rehearsal of the production procedure (docs/BACKUP_RESTORE_RUNBOOK.md); production backups and
point-in-time recovery come from the hosting provider and are not done by this script.

Safety
  * SOURCE = the load-test database named by LOADTEST_DATABASE_URL (environment or backend/.env). It is only ever READ:
    pg_dump, and read-only queries. It is never dropped, restored into or modified.
  * TARGET = a scratch database that must be named exactly "jaago_restore_test". It is created if missing; if it already
    exists and holds ANY table, the script refuses and touches nothing (delete it yourself, deliberately, if you want it
    replaced). It never drops anything.
  * Refuses unless the host is local, the source name contains "loadtest", the source and target differ, and the process is
    not running under production settings.
  * The password is read from the environment/.env at run time and handed to the PostgreSQL tools through the
    PGPASSWORD environment variable of the child process only. It is never written to a file, a command line, or the output.
  * Dump files are written to backend/backups/ (git- and docker-ignored, owner-only where the OS supports it). They contain
    every row, including token rows: treat them like credentials.
"""
import argparse
import hashlib
import os
import re
import shutil
import subprocess
import sys
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from urllib.parse import unquote, urlparse

BACKEND_DIR = Path(__file__).resolve().parent.parent
BACKUP_DIR = BACKEND_DIR / "backups"
SCRATCH_NAME = "jaago_restore_test"
LOCAL_HOSTS = {"localhost", "127.0.0.1", "::1"}


class Refused(Exception):
    """A safety rule stopped the script. Nothing was changed."""


@dataclass
class Connection:
    host: str
    port: int
    user: str
    dbname: str
    password: str = field(default="", repr=False)  # never printed

    def kwargs(self, dbname=None):
        return {"host": self.host, "port": self.port, "user": self.user, "password": self.password,
                "dbname": dbname or self.dbname}

    def env(self):
        return {**os.environ, "PGPASSWORD": self.password}

    def url(self, dbname=None):
        """A database URL for a CHILD process environment only (never printed)."""
        from urllib.parse import quote
        return f"postgres://{quote(self.user, safe='')}:{quote(self.password, safe='')}@{self.host}:{self.port}/{dbname or self.dbname}"


# --------------------------------------------------------------------------- pure helpers (unit tested)
def parse_url(url: str) -> Connection:
    parsed = urlparse(url or "")
    if parsed.scheme not in {"postgres", "postgresql"} or not parsed.path.strip("/"):
        raise Refused("LOADTEST_DATABASE_URL must be a postgres:// URL with a database name.")
    return Connection(
        host=(parsed.hostname or "localhost"), port=parsed.port or 5432, user=unquote(parsed.username or ""),
        dbname=unquote(parsed.path[1:]), password=unquote(parsed.password or ""),
    )


def load_source_url(environ=None, env_file: Path = BACKEND_DIR / ".env") -> str:
    environ = os.environ if environ is None else environ
    if environ.get("LOADTEST_DATABASE_URL"):
        return environ["LOADTEST_DATABASE_URL"].strip()
    if env_file.exists():
        from dotenv import dotenv_values

        return (dotenv_values(env_file).get("LOADTEST_DATABASE_URL") or "").strip()
    return ""


def check_plan(source: Connection, scratch_name: str = SCRATCH_NAME, settings_module: str = "") -> None:
    """Raise Refused unless this is a local source -> scratch rehearsal. Pure: no connection is made."""
    if str(settings_module).endswith("settings_prod"):
        raise Refused("Refusing to run under production settings.")
    if source.host.lower() not in LOCAL_HOSTS:
        raise Refused("The source database host is not local. This rehearsal only runs against a local PostgreSQL.")
    if "loadtest" not in re.sub(r"[^a-z0-9]", "", source.dbname.lower()):
        raise Refused('The source database name must contain "loadtest".')
    if scratch_name != SCRATCH_NAME:
        raise Refused(f"The scratch database must be named exactly {SCRATCH_NAME!r}.")
    if source.dbname == scratch_name:
        raise Refused("The source and the scratch database must be different.")


def dump_name(source_db: str, now: datetime) -> str:
    return f"{source_db}-{now.strftime('%Y%m%d-%H%M%S')}.dump"


def pick_tool_dir(candidates: list[tuple[int, Path]], server_major: int) -> Path:
    """pg_dump must be at least as new as the server: the exact major if installed, else the lowest newer one."""
    usable = sorted((major, path) for major, path in candidates if major >= server_major)
    if not usable:
        raise Refused(f"No PostgreSQL client tools of version {server_major} or newer found (set PG_BIN to their folder).")
    return usable[0][1]


def find_tool_dirs() -> list[tuple[int, Path]]:
    found = []
    roots = [Path(os.environ.get("ProgramFiles", r"C:\Program Files")) / "PostgreSQL", Path("/usr/lib/postgresql")]
    for root in roots:
        if root.is_dir():
            for child in root.iterdir():
                bin_dir = child / "bin"
                if child.name.isdigit() and ((bin_dir / "pg_dump.exe").exists() or (bin_dir / "pg_dump").exists()):
                    found.append((int(child.name), bin_dir))
    if os.environ.get("PG_BIN"):
        path = Path(os.environ["PG_BIN"])
        match = re.search(r"(\d+)", path.parent.name or "")
        found.append((int(match.group(1)) if match else 99, path))
    return found


def tool(name: str, bin_dir: Path) -> str:
    for suffix in (".exe", ""):
        candidate = bin_dir / (name + suffix)
        if candidate.exists():
            return str(candidate)
    raise Refused(f"{name} not found in {bin_dir}.")


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with open(path, "rb") as handle:
        for block in iter(lambda: handle.read(1 << 20), b""):
            digest.update(block)
    return digest.hexdigest()


# --------------------------------------------------------------------------- database access (read-only helpers)
def _connect(conn: Connection, dbname=None, autocommit=False, read_only=False):
    import psycopg

    connection = psycopg.connect(**conn.kwargs(dbname), connect_timeout=10, autocommit=autocommit)
    if read_only:
        connection.read_only = True
    return connection


def server_major(conn: Connection) -> int:
    with _connect(conn, read_only=True) as c:
        return int(c.execute("SHOW server_version_num").fetchone()[0]) // 10000


def database_exists(conn: Connection, name: str) -> bool:
    with _connect(conn, "postgres", read_only=True) as c:
        return c.execute("SELECT 1 FROM pg_database WHERE datname = %s", (name,)).fetchone() is not None


def user_table_count(conn: Connection, name: str) -> int:
    with _connect(conn, name, read_only=True) as c:
        return c.execute("SELECT count(*) FROM pg_tables WHERE schemaname NOT IN ('pg_catalog', 'information_schema')").fetchone()[0]


def snapshot(conn: Connection, dbname: str) -> dict:
    """Read-only facts about one database, compared between the source and the restored copy."""
    from psycopg import sql

    facts = {}
    with _connect(conn, dbname, read_only=True) as c:
        tables = [r[0] for r in c.execute("SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY 1")]
        facts["tables"] = tables
        facts["rows"] = {t: c.execute(sql.SQL("SELECT count(*) FROM {}").format(sql.Identifier(t))).fetchone()[0] for t in tables}
        facts["constraints"] = dict(c.execute(
            "SELECT contype::text, count(*) FROM pg_constraint c JOIN pg_namespace n ON n.oid = c.connamespace "
            "WHERE n.nspname = 'public' GROUP BY 1").fetchall())
        facts["indexes"] = c.execute("SELECT count(*) FROM pg_indexes WHERE schemaname = 'public'").fetchone()[0]
        facts["sequences"] = dict(c.execute("SELECT sequencename, coalesce(last_value, 0) FROM pg_sequences WHERE schemaname = 'public'").fetchall())
        facts["migrations"] = sorted(c.execute("SELECT app, name FROM django_migrations").fetchall()) if "django_migrations" in tables else []
        if "accounts_memberprofile" in tables:
            facts["members"] = facts["rows"]["accounts_memberprofile"]
            facts["distinct_jaago_ids"] = c.execute("SELECT count(DISTINCT jaago_id) FROM accounts_memberprofile").fetchone()[0]
            facts["max_jaago_id"] = c.execute("SELECT max(jaago_id) FROM accounts_memberprofile").fetchone()[0]
            facts["jaago_sequence"] = c.execute("SELECT year, last_number FROM accounts_jaagoidsequence ORDER BY year").fetchall()
        if "accounts_user" in tables:
            facts["seeded_users"] = c.execute("SELECT count(*) FROM accounts_user WHERE email LIKE %s", ("%@loadtest.invalid",)).fetchone()[0]
    return facts


def compare(source: dict, restored: dict) -> list[tuple[str, bool, str]]:
    """(check name, passed, detail) for every comparison. Detail never contains row data."""
    results = []

    def check(name, passed, detail=""):
        results.append((name, bool(passed), detail))

    check("same tables", source["tables"] == restored["tables"], f"{len(source['tables'])} tables")
    for table in source["tables"]:
        a, b = source["rows"][table], restored["rows"].get(table)
        check(f"rows: {table}", a == b, f"{a} vs {b}")
    check("constraints by type", source["constraints"] == restored["constraints"], str(source["constraints"]))
    check("index count", source["indexes"] == restored["indexes"], f"{source['indexes']} vs {restored['indexes']}")
    check("sequence values", source["sequences"] == restored["sequences"], f"{len(source['sequences'])} sequences")
    check("applied migrations identical", source["migrations"] == restored["migrations"],
          f"{len(source['migrations'])} vs {len(restored['migrations'])}")
    if "members" in source:
        check("member count identical", source["members"] == restored.get("members"), f"{source['members']} vs {restored.get('members')}")
        check("JAAGO IDs unique in the copy", restored.get("distinct_jaago_ids") == restored.get("members"),
              f"{restored.get('distinct_jaago_ids')} distinct of {restored.get('members')}")
        check("highest JAAGO ID identical", source["max_jaago_id"] == restored.get("max_jaago_id"), "")
        check("JAAGO ID counter identical", source["jaago_sequence"] == restored.get("jaago_sequence"), "")
    if "seeded_users" in source:
        check("seeded load-test users identical", source["seeded_users"] == restored.get("seeded_users"),
              f"{source['seeded_users']} vs {restored.get('seeded_users')}")
    return results


# --------------------------------------------------------------------------- commands
def _context():
    source = parse_url(load_source_url())
    check_plan(source, SCRATCH_NAME, os.environ.get("DJANGO_SETTINGS_MODULE", ""))
    major = server_major(source)
    bin_dir = pick_tool_dir(find_tool_dirs(), major)
    return source, major, bin_dir


def cmd_info(_args):
    source, major, bin_dir = _context()
    print(f"Source database : {source.dbname} on {source.host}:{source.port} (PostgreSQL {major})")
    print(f"Scratch database: {SCRATCH_NAME} ({'exists' if database_exists(source, SCRATCH_NAME) else 'does not exist yet'})")
    print(f"Client tools    : {bin_dir}")
    print(f"Backup folder   : {BACKUP_DIR}")


def cmd_backup(args):
    source, _major, bin_dir = _context()
    BACKUP_DIR.mkdir(parents=True, exist_ok=True)
    target = BACKUP_DIR / dump_name(source.dbname, datetime.now())
    started = datetime.now()
    result = subprocess.run(
        [tool("pg_dump", bin_dir), "-Fc", "--no-owner", "--no-privileges", "-h", source.host, "-p", str(source.port),
         "-U", source.user, "-d", source.dbname, "-f", str(target)],
        env=source.env(), capture_output=True, text=True,
    )
    if result.returncode != 0:
        target.unlink(missing_ok=True)
        raise Refused(f"pg_dump failed (exit {result.returncode}): {result.stderr.strip()[:300]}")
    try:
        os.chmod(target, 0o600)
    except OSError:
        pass
    print(f"Backup written : backups/{target.name}")
    print(f"Size           : {target.stat().st_size / 1_000_000:.1f} MB   took {(datetime.now() - started).total_seconds():.1f} s")
    print(f"SHA-256        : {sha256(target)}")
    print("The source database was only read.")


def cmd_restore(args):
    source, _major, bin_dir = _context()
    dump = Path(args.file)
    dump = dump if dump.is_absolute() else BACKEND_DIR / dump
    if not dump.is_file() or BACKUP_DIR.resolve() not in dump.resolve().parents:
        raise Refused("--file must be an existing dump inside backend/backups/.")
    if database_exists(source, SCRATCH_NAME):
        tables = user_table_count(source, SCRATCH_NAME)
        if tables:
            raise Refused(
                f"{SCRATCH_NAME} already exists and holds {tables} tables. Not touching it. Inspect it, and if you really want "
                "it replaced, drop it yourself deliberately, then run this again."
            )
        print(f"{SCRATCH_NAME} exists and is empty: restoring into it.")
    else:
        with _connect(source, "postgres", autocommit=True) as c:
            c.execute(f'CREATE DATABASE "{SCRATCH_NAME}"')
        print(f"Created the empty scratch database {SCRATCH_NAME}.")
    started = datetime.now()
    result = subprocess.run(
        [tool("pg_restore", bin_dir), "--no-owner", "--no-privileges", "--exit-on-error", "-h", source.host, "-p",
         str(source.port), "-U", source.user, "-d", SCRATCH_NAME, str(dump)],
        env=source.env(), capture_output=True, text=True,
    )
    if result.returncode != 0:
        raise Refused(f"pg_restore failed (exit {result.returncode}): {result.stderr.strip()[:300]}. "
                      f"{SCRATCH_NAME} was left as it is for inspection.")
    print(f"Restored in {(datetime.now() - started).total_seconds():.1f} s.")


def cmd_verify(args):
    source, _major, _bin = _context()
    if not database_exists(source, SCRATCH_NAME):
        raise Refused(f"{SCRATCH_NAME} does not exist: restore first.")
    results = compare(snapshot(source, source.dbname), snapshot(source, SCRATCH_NAME))
    failed = [r for r in results if not r[1]]
    for name, passed, detail in results:
        print(f"{'PASS' if passed else 'FAIL'}  {name}" + (f"  ({detail})" if detail else ""))
    if args.django:
        env = {**os.environ, "DATABASE_URL": source.url(SCRATCH_NAME), "DJANGO_SETTINGS_MODULE": "config.settings_dev"}
        env.pop("LOADTEST_DATABASE_URL", None)
        for label, command in (("manage.py check", ["check"]), ("manage.py migrate --check (changes nothing)", ["migrate", "--check"])):
            run = subprocess.run([sys.executable, "manage.py", *command], cwd=BACKEND_DIR, env=env, capture_output=True, text=True)
            ok = run.returncode == 0
            print(f"{'PASS' if ok else 'FAIL'}  Django on the restored copy: {label}")
            failed += [] if ok else [(label, False, "")]
    print(f"\n{len(results)} comparisons: {len(results) - len([r for r in results if not r[1]])} passed, {len(failed)} failed.")
    return 1 if failed else 0


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("info")
    sub.add_parser("backup")
    restore = sub.add_parser("restore")
    restore.add_argument("--file", required=True)
    verify = sub.add_parser("verify")
    verify.add_argument("--django", action="store_true", help="also run manage.py check and migrate --check on the restored copy")
    args = parser.parse_args(argv)
    try:
        return {"info": cmd_info, "backup": cmd_backup, "restore": cmd_restore, "verify": cmd_verify}[args.command](args) or 0
    except Refused as exc:
        print(f"REFUSED: {exc}", file=sys.stderr)
        return 2
    except Exception as exc:  # noqa: BLE001 - class name only: messages can contain connection details
        print(f"ERROR: {type(exc).__name__} (details hidden: they may contain connection settings)", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
