using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Prismax.Generated;

static void Require(bool condition, string message) {
    if (!condition) throw new InvalidOperationException(message);
}
using var connection = new SqliteConnection("Data Source=:memory:");
connection.Open();
using (var command = connection.CreateCommand()) {
    command.CommandText = """
      CREATE TABLE member_records (member_id INTEGER PRIMARY KEY AUTOINCREMENT, display_name TEXT NOT NULL, note TEXT NULL);
      INSERT INTO member_records(member_id,display_name) VALUES(40,'seed');
      """;
    command.ExecuteNonQuery();
}
var options = new DbContextOptionsBuilder<PrismaxContext>().UseSqlite(connection).Options;
using (var db = new PrismaxContext(options)) {
    var member = new Entity_Member { Field_name = "before" };
    db.Add(member);
    Require(db.SaveChanges() == 1 && member.Field_id == 41, "insert or SQLite identity");
}
using (var db = new PrismaxContext(options)) {
    var member = db.Set<Entity_Member>().Single(x => x.Field_id == 41);
    Require(member.Field_name == "before" && member.Field_note is null, "initial read");
    member.Field_name = "updated";
    member.Field_note = "saved";
    Require(db.SaveChanges() == 1, "update");
}
using (var db = new PrismaxContext(options)) {
    var member = db.Set<Entity_Member>().Single(x => x.Field_id == 41);
    Require(member.Field_name == "updated" && member.Field_note == "saved", "independent reread");
    db.Remove(member);
    Require(db.SaveChanges() == 1, "delete");
}
using (var db = new PrismaxContext(options)) {
    Require(!db.Set<Entity_Member>().Any(x => x.Field_id == 41) && db.Set<Entity_Member>().Count() == 1, "record absence or seed changed");
}
Console.WriteLine("PASS: Prisma 8 generated EF Core models performed SQLite insert/read/update/reread/delete/absence against independent DDL.");
