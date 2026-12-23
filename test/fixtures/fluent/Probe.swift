import FluentKit
import FluentSQLiteDriver
import Logging
import NIOPosix

enum ProbeError: Error {
    case setup, identity, roundTrip
}

@main
struct Probe {
    static func main() async throws {
        let group = MultiThreadedEventLoopGroup.singleton
        let databases = Databases(threadPool: NIOThreadPool.singleton, on: group)
        databases.use(.sqlite(.memory), as: .sqlite)
        do {
            guard let db = databases.database(.sqlite, logger: Logger(label: "prismax.fluent.fixture"), on: group.any()) else {
                throw ProbeError.setup
            }
            // The fixture's own schema, deliberately built from literal physical names.
            try await db.schema("Note-Table")
                .field("note_id", .int64, .identifier(auto: true))
                .field("note-text", .string, .required)
                .field("details", .string)
                .field("active", .bool, .required)
                .create()
            try await db.schema("Codes")
                .field("Key", .string, .identifier(auto: false))
                .field("value", .double)
                .create()

            let note = NoteModel()
            note.column_text = "synthetic"
            note.column_active = true
            try await note.create(on: db)
            guard let id = note.id else { throw ProbeError.identity }
            let found = try await NoteModel.find(id, on: db)
            let code = CodeModel()
            code.id = "assigned"
            code.column_value = 2.5
            try await code.create(on: db)
            let assigned = try await CodeModel.find("assigned", on: db)
            guard found?.column_text == "synthetic", found?.column_active == true,
                  found?.column_details == nil, assigned?.column_value == 2.5 else {
                throw ProbeError.roundTrip
            }
        } catch {
            await databases.shutdownAsync()
            throw error
        }
        await databases.shutdownAsync()
        print("Generated Fluent models compiled and persisted/reloaded with assigned and generated IDs on in-memory SQLite.")
    }
}
