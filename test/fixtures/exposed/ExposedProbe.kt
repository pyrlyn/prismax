package prismax.generated.exposed

import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.SchemaUtils
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.selectAll
import org.jetbrains.exposed.v1.jdbc.transactions.transaction

fun main() {
    val db = Database.connect("jdbc:sqlite::memory:", driver = "org.sqlite.JDBC")
    transaction(db) {
        SchemaUtils.create(NoteTable, CodeTable)
        val id = NoteTable.insert {
            it[column_text] = "synthetic"
            it[column_active] = true
            it[column_bytes] = byteArrayOf(0, 127, -1)
        }[NoteTable.column_id]
        check(id > 0)
        val note = NoteTable.selectAll().single()
        check(note[NoteTable.column_id] == id)
        check(note[NoteTable.column_text] == "synthetic")
        check(note[NoteTable.column_details] == null)
        check(note[NoteTable.column_active])
        check(note[NoteTable.column_bytes]?.contentEquals(byteArrayOf(0, 127, -1)) == true)
        CodeTable.insert { it[column_key] = "assigned" }
        check(CodeTable.selectAll().single()[CodeTable.column_key] == "assigned")
        val found = exec("""SELECT "note-text" FROM "Note-Table" WHERE "note_id" = $id""") {
            check(it.next())
            it.getString(1)
        }
        check(found == "synthetic")
        val names = exec("""PRAGMA table_info("Note-Table")""") {
            buildList {
                while (it.next()) add(Triple(it.getString("name"), it.getInt("notnull"), it.getInt("pk")))
            }
        }
        // SQLite rowid primary keys can report notnull=0 even though NULL generates a key.
        check(names?.any { it.first == "note_id" && it.third == 1 } == true)
        check(Triple("details", 0, 0) in names)
        check(Triple("note-text", 1, 0) in names)
    }
    println("Generated Exposed SQLite tables compiled and round-tripped, including physical names and primary-key/nullability metadata.")
}
