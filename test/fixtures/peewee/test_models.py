"""Exercise the generated mappings against independently created SQLite tables."""
from peewee import SqliteDatabase
from models import Item, Membership, bind_sqlite


def test_generated_models_sqlite(tmp_path):
    db = SqliteDatabase(tmp_path / "proof.sqlite")
    bind_sqlite(db)
    with db.connection_context():
        db.execute_sql('''
            CREATE TABLE "Ältere item" (
                "item id" INTEGER PRIMARY KEY AUTOINCREMENT, "label text" TEXT,
                live INTEGER NOT NULL, amount INTEGER NOT NULL, ratio REAL NOT NULL,
                binary BLOB, "select column" TEXT NOT NULL, "class column" TEXT NOT NULL
            )
        ''')
        db.execute_sql('''
            CREATE TABLE "membership table" (
                "team key" TEXT NOT NULL, "member key" INTEGER NOT NULL, note TEXT,
                PRIMARY KEY ("team key", "member key")
            )
        ''')
        assert Item._meta.table_name == "Ältere item"
        assert Item.label.column_name == "label text" and Item.label.null
        assert Item.select_.column_name == "select column"
        assert Item.prisma_class.column_name == "class column"
        item = Item.create(label=None, live=True, amount=4_294_967_296, ratio=4.25,
                           binary=b"\x00\xff", select_="selected", prisma_class="kind")
        assert item.get_id() == 1
        found = Item.get_by_id(1)
        assert (found.label, found.live, found.amount, found.ratio) == (None, True, 4_294_967_296, 4.25)
        assert (found.binary, found.select_, found.prisma_class) == (b"\x00\xff", "selected", "kind")
        assert Item.update(label="changed").where(Item.id == 1).execute() == 1
        assert Item.get_by_id(1).label == "changed"
        assert Item.delete_by_id(1) == 1
        assert Item.get_or_none(Item.id == 1) is None

        assert Membership._meta.primary_key.field_names == ("team", "member")
        Membership.create(team="north", member=4, note=None)
        Membership.create(team="north", member=5, note="other")
        assert Membership.get_by_id(("north", 4)).note is None
        assert Membership.get_by_id(("north", 5)).note == "other"
        assert Membership.update(note="changed").where(
            (Membership.team == "north") & (Membership.member == 4)
        ).execute() == 1
        assert Membership.get_by_id(("north", 4)).note == "changed"
        assert Membership.delete_by_id(("north", 4)) == 1
        assert Membership.get_or_none((Membership.team == "north") & (Membership.member == 4)) is None
        assert Membership.get_by_id(("north", 5)).note == "other"
