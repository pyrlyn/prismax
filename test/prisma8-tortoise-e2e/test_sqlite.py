"""Verify the generated Tortoise model against independently declared SQLite DDL."""
import asyncio
import sqlite3

from models import PrismaItem
from tortoise import Tortoise


def test_generated_tortoise_sqlite(tmp_path):
    database = tmp_path / "proof.sqlite"
    with sqlite3.connect(database) as connection:
        connection.execute("""
            CREATE TABLE app_items (
                item_id INTEGER PRIMARY KEY AUTOINCREMENT, display_title TEXT NOT NULL,
                note TEXT, active INTEGER NOT NULL, total INTEGER NOT NULL,
                score REAL NOT NULL, data BLOB
            )
        """)

    async def roundtrip():
        await Tortoise.init(db_url=f"sqlite://{database}", modules={"models": ["models"]})
        try:
            created = await PrismaItem.create(
                title="created", note=None, active=True, total=1 << 36, score=1.25, data=b"\x00\xff",
            )
            assert created.id == 1
            read = await PrismaItem.get(id=created.id)
            assert (read.title, read.note, read.active, read.total, read.score, read.data) == (
                "created", None, True, 1 << 36, 1.25, b"\x00\xff",
            )
            assert await PrismaItem.filter(id=read.id).update(note="updated") == 1
            assert (await PrismaItem.get(id=read.id)).note == "updated"
            with sqlite3.connect(database) as control:
                assert control.execute("SELECT item_id, display_title, note FROM app_items").fetchall() == [
                    (1, "created", "updated"),
                ]
            assert await PrismaItem.filter(id=read.id).delete() == 1
            assert await PrismaItem.get_or_none(id=read.id) is None
        finally:
            await Tortoise.close_connections()

    asyncio.run(roundtrip())
    with sqlite3.connect(database) as control:
        assert control.execute("SELECT COUNT(*) FROM app_items").fetchone() == (0,)
