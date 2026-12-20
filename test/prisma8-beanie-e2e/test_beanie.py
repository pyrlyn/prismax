import asyncio
import os
from uuid import uuid4

from beanie import init_beanie
from bson import ObjectId
from pymongo import AsyncMongoClient

from models import PrismaMember


def test_real_generated_beanie_crud():
    async def roundtrip():
        port = int(os.environ["PRISMAX_MONGODB_PORT"])
        assert 0 < port <= 65535
        name = "prismax_beanie_" + uuid4().hex
        async with AsyncMongoClient(
            "127.0.0.1", port, username="prismax_e2e", password="prismax_e2e",
            authSource="admin", directConnection=True, serverSelectionTimeoutMS=5000,
        ) as client:
            print("Authenticated MongoDB", (await client.admin.command("buildInfo"))["version"])
            assert name not in await client.list_database_names()
            try:
                await init_beanie(database=client[name], document_models=[PrismaMember], skip_indexes=True)
                collection = client[name]["e2e_members"]
                external = ObjectId()
                obj = PrismaMember(display_name="created", external_ref=external, enabled=True,
                                   rank=5, rating=1.25, payload_bytes=b"\x00\xff")
                await obj.insert()
                assert isinstance(obj.id, ObjectId)
                read = await PrismaMember.get(obj.id)
                assert (read.displayName, read.externalId, read.enabled, read.rank, read.rating, read.payload) == (
                    "created", external, True, 5, 1.25, b"\x00\xff",
                )
                assert await collection.find_one({
                    "_id": obj.id, "display_name": "created", "external_ref": external,
                    "rank": {"$type": "int"}, "rating": {"$type": "double"},
                    "payload_bytes": {"$type": "binData"},
                }) is not None
                read.displayName = "updated"
                await read.replace()
                assert (await PrismaMember.get(obj.id)).displayName == "updated"
                assert (await collection.find_one({"_id": obj.id}))["display_name"] == "updated"
                await read.delete()
                assert await PrismaMember.get(obj.id) is None
                assert await collection.find_one({"_id": obj.id}) is None
            finally:
                await client.drop_database(name)
                assert name not in await client.list_database_names()
    asyncio.run(roundtrip())
