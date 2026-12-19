import os
from uuid import uuid4

from bson import ObjectId
from mongoengine import connect, disconnect

from models import PrismaMember


def test_real_generated_mongoengine_crud():
    port = int(os.environ["PRISMAX_MONGODB_PORT"])
    assert 0 < port <= 65535
    database = "prismax_mongoengine_" + uuid4().hex
    client = connect(
        database, host="127.0.0.1", port=port, username="prismax_e2e",
        password="prismax_e2e", authentication_source="admin",
        directConnection=True, serverSelectionTimeoutMS=5000, uuidRepresentation="standard",
    )
    try:
        version = client.admin.command("buildInfo")["version"]
        print(f"Authenticated MongoDB {version}")
        assert database not in client.list_database_names()
        collection = client[database]["e2e_members"]
        external = ObjectId()
        created = PrismaMember(displayName="created", externalId=external,
                     enabled=True, rank=5, rating=1.25, payload=b"\x00\xff").save(force_insert=True)
        key = created.id
        assert isinstance(key, ObjectId)
        read = PrismaMember.objects.get(id=key)
        assert (read.displayName, read.externalId, read.enabled, read.rank, read.rating, read.payload) == (
            "created", external, True, 5, 1.25, b"\x00\xff",
        )
        assert collection.find_one({
            "_id": key, "display_name": "created", "external_ref": external,
            "rank": {"$type": "int"}, "rating": {"$type": "double"},
            "payload_bytes": {"$type": "binData"},
        }) is not None
        assert PrismaMember.objects(id=key).update_one(set__displayName="updated") == 1
        assert PrismaMember.objects.get(id=key).displayName == "updated"
        assert collection.find_one({"_id": key})["display_name"] == "updated"
        assert PrismaMember.objects(id=key).delete() == 1
        assert PrismaMember.objects(id=key).first() is None
        assert collection.find_one({"_id": key}) is None
    finally:
        client.drop_database(database)
        assert database not in client.list_database_names()
        disconnect()
