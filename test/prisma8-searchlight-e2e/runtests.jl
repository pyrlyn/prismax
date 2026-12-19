using SearchLight, SearchLightSQLite, Test
include(ARGS[1])
SearchLight.connect(Dict("database" => ARGS[2]))
@testset "generated SearchLight SQLite CRUD" begin
    SearchLight.query("""
        CREATE TABLE app_items (
            id INTEGER PRIMARY KEY AUTOINCREMENT, display_title TEXT NOT NULL,
            quantity INTEGER NOT NULL, score REAL NOT NULL
        )
        """)
    created = SearchLight.save!(PrismaItem(display_title="created", quantity=1 << 36, score=1.25))
    id = created.id.value
    @test id == 1
    read = SearchLight.findone(PrismaItem; id)
    @test (read.display_title, read.quantity, read.score) == ("created", 1 << 36, 1.25)
    read.display_title = "updated"
    SearchLight.save!(read)
    reread = SearchLight.findone(PrismaItem; id)
    @test reread.display_title == "updated"
    @test SearchLight.query("SELECT display_title FROM app_items")[1, :display_title] == "updated"
    SearchLight.delete(reread)
    @test SearchLight.findone(PrismaItem; id) === nothing
    @test SearchLight.query("SELECT COUNT(*) AS n FROM app_items")[1, :n] == 0
end
