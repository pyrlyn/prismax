package prismax.generated.ktorm

import java.nio.file.Path
import java.sql.DriverManager
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.io.TempDir
import org.junit.jupiter.api.Assertions.*
import org.ktorm.database.Database
import org.ktorm.dsl.*

class KtormCrudTest {
    @TempDir lateinit var dir: Path

    @Test fun generatedTablesRunCrud() {
        val url = "jdbc:sqlite:" + dir.resolve("fixture.db")
        DriverManager.getConnection(url).use { c ->
            c.createStatement().use {
                it.executeUpdate("CREATE TABLE notes (note_id INTEGER PRIMARY KEY, note_text TEXT NOT NULL, active INTEGER NOT NULL, score REAL)")
            }
        }
        val db = Database.connect(url, driver = "org.sqlite.JDBC")
        val t = Model_Note
        assertEquals(1, db.insert(t) { set(it.column_id, 42); set(it.column_body, "old"); set(it.column_active, true) })
        val first = db.from(t).select().where { t.column_id eq 42 }.map { row ->
            Triple(row[t.column_body], row[t.column_active], row[t.column_score])
        }.single()
        assertEquals(Triple("old", true, null), first)
        assertEquals(1, db.update(t) { set(it.column_body, "new"); set(it.column_score, 2.5); where { it.column_id eq 42 } })
        assertEquals("new" to 2.5, db.from(t).select().where { t.column_id eq 42 }
            .map { it[t.column_body] to it[t.column_score] }.single())
        DriverManager.getConnection(url).use { c ->
            c.createStatement().use { q -> q.executeQuery("SELECT note_text FROM notes WHERE note_id = 42").use {
                assertTrue(it.next()); assertEquals("new", it.getString(1))
            } }
        }
        assertEquals(1, db.delete(t) { it.column_id eq 42 })
        assertTrue(db.from(t).select().where { t.column_id eq 42 }.map { it[t.column_id] }.isEmpty())
    }
}
