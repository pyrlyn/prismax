package prismax.generated.ebean;

import io.ebean.Database;
import java.nio.file.Path;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.sqlite.SQLiteDataSource;
import static org.junit.jupiter.api.Assertions.*;

class EbeanCrudTest {
  @TempDir Path dir;

  @Test void generatedEnhancedEntityRunsCrud() throws Exception {
    var ds = new SQLiteDataSource();
    ds.setUrl("jdbc:sqlite:" + dir.resolve("fixture.db"));
    try (var c = ds.getConnection(); var sql = c.createStatement()) {
      sql.executeUpdate("CREATE TABLE notes (note_id INTEGER PRIMARY KEY, note_text TEXT NOT NULL, active INTEGER NOT NULL, score REAL)");
    }
    Database db = Database.builder().name("fixture").register(false).defaultDatabase(false)
        .dataSource(ds).addClass(Entity_Note.class).build();
    try {
      var entity = new Entity_Note();
      entity.set_id(42); entity.set_body("old"); entity.set_active(true);
      db.insert(entity);
      var first = db.find(Entity_Note.class).setId(42).findOne();
      assertNotNull(first);
      assertEquals("old", first.get_body());
      assertEquals(true, first.get_active());
      assertNull(first.get_score());
      first.set_body("new");
      first.set_score(2.5);
      db.update(first);
      var updated = db.find(Entity_Note.class).setId(42).findOne();
      assertNotNull(updated);
      assertEquals("new", updated.get_body());
      assertEquals(2.5, updated.get_score());
      try (var c = ds.getConnection(); var sql = c.createStatement();
           var rows = sql.executeQuery("SELECT note_text FROM notes WHERE note_id = 42")) {
        assertTrue(rows.next()); assertEquals("new", rows.getString(1));
      }
      db.delete(updated);
      assertNull(db.find(Entity_Note.class).setId(42).findOne());
    } finally {
      db.shutdown();
    }
  }
}
