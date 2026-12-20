using SQLite;
using Prismax.Generated;

static void Require(bool condition, string message) {
    if (!condition) throw new InvalidOperationException(message);
}
var path = Path.Combine(Path.GetTempPath(), "prismax-" + Guid.NewGuid() + ".db");
try {
    using (var db = new SQLiteConnection(path)) {
        db.Execute("CREATE TABLE member_records (member_id INTEGER PRIMARY KEY AUTOINCREMENT, display_name TEXT NOT NULL, note TEXT NULL)");
        db.Execute("INSERT INTO member_records(member_id,display_name) VALUES(40,'seed')");
        var member = new Entity_Member { Field_name = "before" };
        Require(db.Insert(member) == 1 && member.Field_id == 41, "insert or identity");
    }
    using (var db = new SQLiteConnection(path)) {
        var member = db.Get<Entity_Member>(41);
        Require(member.Field_name == "before" && member.Field_note is null, "initial read");
        member.Field_name = "updated";
        member.Field_note = "saved";
        Require(db.Update(member) == 1, "update");
    }
    using (var db = new SQLiteConnection(path)) {
        var member = db.Get<Entity_Member>(41);
        Require(member.Field_name == "updated" && member.Field_note == "saved", "independent reread");
        Require(db.Delete(member) == 1, "delete");
    }
    using (var db = new SQLiteConnection(path)) {
        Require(db.Find<Entity_Member>(41) is null && db.Table<Entity_Member>().Count() == 1, "record absence or seed changed");
    }
    Console.WriteLine("PASS: official Prisma 8 generated mapped sqlite-net models passed real SQLite CRUD/reread/absence.");
}
finally { File.Delete(path); }
