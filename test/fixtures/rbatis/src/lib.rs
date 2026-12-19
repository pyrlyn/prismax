mod widget;

#[tokio::test]
async fn generated_rbatis_sqlite_crud() {
    use rbatis::RBatis;
    use rbdc_sqlite::driver::SqliteDriver;
    use widget::Widget;
    let rb = RBatis::new();
    rb.link(SqliteDriver {}, "sqlite://fixture.sqlite?mode=rwc").await.unwrap();
    rb.exec("CREATE TABLE app_widgets (widget_id INTEGER PRIMARY KEY, display_name TEXT NOT NULL, note TEXT)", vec![]).await.unwrap();
    let mut row = Widget { widget_id: (1_i64 << 60) + 3, display_name: "original".into(), note: None };
    Widget::insert(&rb, &row).await.unwrap();
    let read = Widget::select_by_map(&rb, rbs::value!{"widget_id": row.widget_id}).await.unwrap();
    assert_eq!(read.len(), 1);
    assert_eq!(read[0].display_name, "original");
    assert_eq!(read[0].note, None);
    row.display_name = "updated".into();
    row.note = Some("mapped".into());
    Widget::update_by_map(&rb, &row, rbs::value!{"widget_id": row.widget_id}).await.unwrap();
    let read = Widget::select_by_map(&rb, rbs::value!{"widget_id": row.widget_id}).await.unwrap();
    assert_eq!(read.len(), 1);
    assert_eq!(read[0].display_name, "updated");
    assert_eq!(read[0].note.as_deref(), Some("mapped"));
    Widget::delete_by_map(&rb, rbs::value!{"widget_id": row.widget_id}).await.unwrap();
    assert!(Widget::select_by_map(&rb, rbs::value!{"widget_id": row.widget_id}).await.unwrap().is_empty());
}
