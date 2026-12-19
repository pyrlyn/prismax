//! Proof of the Prismax CLI's generated entities against an existing SQLite schema.
#[cfg(test)]
mod entities;

#[cfg(test)]
mod tests {
    use super::entities::{category, current_user, membership};
    use sea_orm::{
        ActiveModelTrait, ColumnTrait, ConnectionTrait, Database, DbBackend, EntityName,
        EntityTrait,
        IdenStatic, Iterable, PrimaryKeyTrait, Set, Statement,
    };

    #[tokio::test]
    async fn mapped_columns_auto_ids_and_nullable_sqlite_values_round_trip()
    -> Result<(), sea_orm::DbErr> {
        let db = Database::connect("sqlite::memory:").await?;
        for sql in [
            r#"CREATE TABLE "Current user" ("user-key" INTEGER PRIMARY KEY AUTOINCREMENT, "Display label" TEXT, enabled BOOLEAN NOT NULL, rating REAL NOT NULL, payload BLOB, counter BIGINT NOT NULL, kind TEXT NOT NULL, kind_2 TEXT NOT NULL, kind_3 TEXT NOT NULL)"#,
            r#"CREATE TABLE access (account_no INTEGER NOT NULL, "tenant-code" TEXT NOT NULL, note TEXT, PRIMARY KEY ("tenant-code", account_no))"#,
            r#"CREATE TABLE categories (category_key TEXT PRIMARY KEY NOT NULL)"#,
        ] {
            db.execute_raw(Statement::from_string(DbBackend::Sqlite, sql))
                .await?;
        }
        assert_eq!(current_user::Entity.table_name(), "Current user");
        assert_eq!(current_user::Column::Label.as_str(), "Display label");
        assert!(current_user::Column::Label.def().is_null());
        assert!(!current_user::Column::Enabled.def().is_null());
        assert!(matches!(
            current_user::Column::Label.def().get_column_type(),
            sea_orm::sea_query::ColumnType::Text
        ));
        assert!(current_user::PrimaryKey::auto_increment());
        assert!(!membership::PrimaryKey::auto_increment());
        assert!(!category::PrimaryKey::auto_increment());
        assert_eq!(
            membership::PrimaryKey::iter()
                .map(|key| key.as_str())
                .collect::<Vec<_>>(),
            ["tenant-code", "account_no"],
        );
        let first = current_user::ActiveModel {
            label: Set(None),
            enabled: Set(true),
            rating: Set(4.25),
            counter: Set(4_294_967_296),
            payload: Set(Some(vec![0, 255])),
            type_field: Set("first".into()),
            type_field_2: Set("second".into()),
            type_field2_2: Set("third".into()),
            ..Default::default()
        }
        .insert(&db)
        .await?;
        assert_eq!(first.user_id, 1);
        assert_eq!(first.label, None);
        assert_eq!(first.payload, Some(vec![0, 255]));
        assert_eq!(first.rating, 4.25);
        assert_eq!(first.counter, 4_294_967_296);
        assert_eq!(first.type_field_2, "second");
        assert_eq!(first.type_field2_2, "third");
        let mut edited: current_user::ActiveModel = first.into();
        edited.label = Set(Some("updated".into()));
        edited.payload = Set(None);
        edited.update(&db).await?;
        let row = current_user::Entity::find_by_id(1).one(&db).await?.unwrap();
        assert_eq!(row.label.as_deref(), Some("updated"));
        assert_eq!(row.payload, None);
        assert!(row.enabled);
        assert_eq!(
            current_user::Entity::delete_by_id(1)
                .exec(&db)
                .await?
                .rows_affected,
            1
        );
        assert!(
            current_user::Entity::find_by_id(1)
                .one(&db)
                .await?
                .is_none()
        );

        membership::ActiveModel {
            tenant: Set("tenant-A".into()),
            account: Set(9),
            note: Set(Some("present".into())),
        }
        .insert(&db)
        .await?;
        let membership = membership::Entity::find_by_id(("tenant-A".to_owned(), 9))
            .one(&db)
            .await?
            .unwrap();
        assert_eq!(membership.note.as_deref(), Some("present"));
        category::ActiveModel {
            code: Set("stable".into()),
        }
        .insert(&db)
        .await?;
        assert!(
            category::Entity::find_by_id("stable")
                .one(&db)
                .await?
                .is_some()
        );
        Ok(())
    }
}
