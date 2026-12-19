import FluentKit
import FluentSQLiteDriver
import Foundation
import Logging
import NIOPosix
import SQLKit

struct Failure: Error { let reason: String }

@main struct Probe {
    static func main() async throws {
        let group = MultiThreadedEventLoopGroup(numberOfThreads: 1)
        let pool = NIOThreadPool(numberOfThreads: 1)
        pool.start()
        let databases = Databases(threadPool: pool, on: group)
        let path = FileManager.default.temporaryDirectory.appendingPathComponent("prismax-" + UUID().uuidString + ".sqlite")
        defer { try? FileManager.default.removeItem(at: path) }
        databases.use(.sqlite(.file(path.path)), as: .sqlite)
        let db = databases.database(.sqlite, logger: Logger(label: "prismax-fluent"), on: group.next())!
        let result: Result<Void, Error>
        do {
            try await exercise(db)
            result = .success(())
        } catch {
            result = .failure(error)
        }
        await databases.shutdownAsync()
        try await pool.shutdownGracefully()
        try await group.shutdownGracefully()
        try result.get()
    }

    static func exercise(_ db: any Database) async throws {
        guard let sql = db as? any SQLDatabase else { throw Failure(reason: "expected SQLite SQLDatabase") }
        try await sql.raw("CREATE TABLE member_records (member_id INTEGER PRIMARY KEY AUTOINCREMENT, display_name TEXT NOT NULL, note TEXT NULL)").run()
        try await sql.raw("INSERT INTO member_records(member_id,display_name) VALUES(40,'seed')").run()
        let member = Entity_Member()
        member.field_name = "before"
        try await member.create(on: db)
        guard member.id == 41, let first = try await Entity_Member.find(41, on: db),
              first.field_name == "before", first.field_note == nil else { throw Failure(reason: "insert/read/identity") }
        first.field_name = "updated"
        first.field_note = "saved"
        try await first.update(on: db)
        guard let again = try await Entity_Member.find(41, on: db),
              again.field_name == "updated", again.field_note == "saved" else { throw Failure(reason: "independent reread") }
        try await again.delete(on: db)
        guard try await Entity_Member.find(41, on: db) == nil,
              try await Entity_Member.query(on: db).count() == 1 else { throw Failure(reason: "absence") }
        print("PASS: generated Fluent SQLite models passed actual CRUD, reread and absence")
    }
}
