package prismax.fixture;

import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.DriverManager;
import java.util.Arrays;
import org.jooq.SQLDialect;
import org.jooq.Table;
import org.jooq.impl.DSL;
import prismax.generated.jooq.Tables;

public final class JooqProbe {
    public static void main(String[] args) throws Exception {
        Table<?> note = null;
        for (var field : Tables.class.getFields()) {
            if (field.get(null) instanceof Table<?> table && table.getName().equals("Note-Table")) note = table;
        }
        if (note == null) throw new AssertionError("Mapped physical table missing");
        if (note.getPrimaryKey() == null || !"note_id".equals(note.getPrimaryKey().getFields().getFirst().getName())) {
            throw new AssertionError("Mapped primary key missing");
        }
        var columns = note.fields();
        var text = Arrays.stream(columns).filter(f -> f.getName().equals("note-text")).findFirst().orElseThrow();
        var details = Arrays.stream(columns).filter(f -> f.getName().equals("details")).findFirst().orElseThrow();
        if (text.getType() != String.class || text.getDataType().nullable() || !details.getDataType().nullable()) {
            throw new AssertionError("Incorrect generated types/nullability");
        }
        try (var connection = DriverManager.getConnection("jdbc:h2:mem:prismax_jooq")) {
            var context = DSL.using(connection, SQLDialect.H2);
            try (var statement = connection.createStatement()) {
                statement.execute(Files.readString(Path.of("schema.sql")));
            }
            context.insertInto(note).set(note.field("note-text", String.class), "synthetic")
                    .set(note.field("active", Boolean.class), true).execute();
            var row = context.selectFrom(note).fetchOne();
            if (row == null || !"synthetic".equals(row.get(text)) || row.get(details) != null) {
                throw new AssertionError("Generated metadata did not round-trip");
            }
        }
        System.out.println("Pinned jOOQ DDLDatabase generated compilable Java and round-tripped on in-memory H2.");
    }
}
