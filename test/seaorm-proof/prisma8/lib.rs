//! Native SeaORM proof against a fresh SQLite database and Prisma 8-generated entities.
#[cfg(test)]
mod entities;

#[cfg(test)]
mod tests {
    use super::entities::{join_key, widget};
    use sea_orm::{
        ActiveModelTrait, ConnectionTrait, Database, DbBackend, EntityName, EntityTrait,
        IdenStatic, Iterable, PrimaryKeyTrait, Set, Statement,
    };

    #[tokio::test]
    async fn mapped_sqlite_crud_with_single_and_composite_keys() -> Result<(), sea_orm::DbErr> {
        let db = Database::connect("sqlite::memory:").await?;
        for sql in [
            "CREATE TABLE widgets (widget_id INTEGER PRIMARY KEY AUTOINCREMENT, display_name TEXT NOT NULL, note TEXT, active BOOLEAN NOT NULL, total BIGINT NOT NULL, price REAL NOT NULL, payload BLOB)",
            "CREATE TABLE join_keys (owner_id INTEGER NOT NULL, member_id INTEGER NOT NULL, PRIMARY KEY (owner_id, member_id))",
        ] {
            db.execute_raw(Statement::from_string(DbBackend::Sqlite, sql)).await?;
        }
        assert_eq!(widget::Entity.table_name(), "widgets");
        assert_eq!(widget::Column::Title.as_str(), "display_name");
        assert!(widget::PrimaryKey::auto_increment());
        assert!(!join_key::PrimaryKey::auto_increment());
        assert_eq!(join_key::PrimaryKey::iter().map(|key| key.as_str()).collect::<Vec<_>>(), ["owner_id", "member_id"]);
        let inserted = widget::ActiveModel {
            title: Set("created".into()),
            note: Set(None),
            active: Set(true),
            total: Set(4_294_967_296),
            price: Set(9.25),
            payload: Set(Some(vec![0, 255])),
            ..Default::default()
        }.insert(&db).await?;
        assert_eq!(inserted.id, 1);

        let read = widget::Entity::find_by_id(inserted.id).one(&db).await?.expect("row was inserted");
        assert_eq!(read.title, "created");
        assert!(read.active);
        assert_eq!(read.total, 4_294_967_296);
        assert_eq!(read.price, 9.25);
        assert_eq!(read.note, None);
        assert_eq!(read.payload, Some(vec![0, 255]));

        let key = read.id;
        let mut changed: widget::ActiveModel = read.into();
        changed.title = Set("updated".into());
        changed.note = Set(Some("present".into()));
        changed.payload = Set(None);
        changed.update(&db).await?;
        let reread = widget::Entity::find_by_id(key).one(&db).await?.expect("row was updated");
        assert_eq!(reread.title, "updated");
        assert_eq!(reread.note.as_deref(), Some("present"));
        assert_eq!(reread.payload, None);
        assert_eq!(widget::Entity::delete_by_id(key).exec(&db).await?.rows_affected, 1);
        assert!(widget::Entity::find_by_id(key).one(&db).await?.is_none());

        join_key::ActiveModel { owner_id: Set(2), member_id: Set(11) }.insert(&db).await?;
        let joint = join_key::Entity::find_by_id((2, 11)).one(&db).await?.expect("composite row was inserted");
        assert_eq!((joint.owner_id, joint.member_id), (2, 11));
        assert_eq!(join_key::Entity::delete_by_id((2, 11)).exec(&db).await?.rows_affected, 1);
        assert!(join_key::Entity::find_by_id((2, 11)).one(&db).await?.is_none());
        Ok(())
    }
}
