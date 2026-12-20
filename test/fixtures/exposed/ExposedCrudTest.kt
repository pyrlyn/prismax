package prismax.generated.exposed

import java.nio.file.Path
import java.sql.DriverManager
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.deleteWhere
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.selectAll
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import org.jetbrains.exposed.v1.jdbc.update
import org.junit.jupiter.api.Assertions.assertArrayEquals
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertNull
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.io.TempDir

class ExposedCrudTest {
    @TempDir lateinit var scratch: Path

    @Test
    fun generatedTablesRoundTripAgainstIndependentSqliteDdl() {
        val url = "jdbc:sqlite:" + scratch.resolve("exposed-fixture.db")
        DriverManager.getConnection(url).use { connection ->
            connection.createStatement().use { ddl ->
                ddl.executeUpdate(
                    """
                    CREATE TABLE "Note-Table" (
                        "note_id" INTEGER PRIMARY KEY AUTOINCREMENT,
                        "note-text" TEXT NOT NULL,
                        "details" TEXT,
                        "active" INTEGER NOT NULL,
                        "bytes" BLOB
                    )
                    """.trimIndent()
                )
                ddl.executeUpdate("""CREATE TABLE "Codes" ("Key" TEXT NOT NULL PRIMARY KEY, "value" REAL)""")
            }
        }

        val db = Database.connect(url, driver = "org.sqlite.JDBC")
        val initialPayload = byteArrayOf(0, 127, -1)
        val id = transaction(db) {
            val generatedId = NoteTable.insert {
                it[NoteTable.column_text] = "initial"
                it[NoteTable.column_active] = true
                it[NoteTable.column_bytes] = initialPayload
            }[NoteTable.column_id]
            CodeTable.insert { it[CodeTable.column_key] = "assigned" }
            generatedId
        }
        assertTrue(id > 0L)

        transaction(db) {
            val note = NoteTable.selectAll().where { NoteTable.column_id eq id }.single()
            assertEquals("initial", note[NoteTable.column_text])
            assertNull(note[NoteTable.column_details])
            assertTrue(note[NoteTable.column_active])
            assertArrayEquals(initialPayload, note[NoteTable.column_bytes])
            val code = CodeTable.selectAll().where { CodeTable.column_key eq "assigned" }.single()
            assertNull(code[CodeTable.column_value])
        }

        transaction(db) {
            assertEquals(1, NoteTable.update({ NoteTable.column_id eq id }) {
                it[NoteTable.column_text] = "changed"
                it[NoteTable.column_details] = "now present"
                it[NoteTable.column_active] = false
                it[NoteTable.column_bytes] = null
            })
            assertEquals(1, CodeTable.update({ CodeTable.column_key eq "assigned" }) {
                it[CodeTable.column_value] = 2.5
            })
        }

        transaction(db) {
            val note = NoteTable.selectAll().where { NoteTable.column_id eq id }.single()
            assertEquals("changed", note[NoteTable.column_text])
            assertEquals("now present", note[NoteTable.column_details])
            assertEquals(false, note[NoteTable.column_active])
            assertNull(note[NoteTable.column_bytes])
            assertEquals(2.5, CodeTable.selectAll().single()[CodeTable.column_value])
        }

        DriverManager.getConnection(url).use { connection ->
            connection.prepareStatement("""SELECT "note-text" FROM "Note-Table" WHERE "note_id" = ?""").use { query ->
                query.setLong(1, id)
                query.executeQuery().use { row ->
                    assertTrue(row.next())
                    assertEquals("changed", row.getString(1))
                }
            }
        }

        transaction(db) {
            assertEquals(1, NoteTable.deleteWhere { NoteTable.column_id eq id })
            assertEquals(1, CodeTable.deleteWhere { CodeTable.column_key eq "assigned" })
        }
        transaction(db) {
            assertEquals(0L, NoteTable.selectAll().count())
            assertEquals(0L, CodeTable.selectAll().count())
        }
    }
}
