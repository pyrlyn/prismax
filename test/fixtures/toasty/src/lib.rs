#[cfg(test)]
mod widget;

#[cfg(test)]
#[tokio::test]
async fn generated_toasty_sqlite_crud() -> toasty::Result<()> {
    use widget::Widget;
    {
        let raw = rusqlite::Connection::open("fixture.sqlite").unwrap();
        raw.execute_batch("CREATE TABLE app_widgets (widget_id INTEGER PRIMARY KEY, display_name TEXT NOT NULL, note TEXT)").unwrap();
    }
    let mut db = toasty::Db::builder().models(toasty::models!(Widget))
        .connect("sqlite:fixture.sqlite").await?;
    let id = (1_i64 << 60) + 3;
    toasty::create!(Widget { widget_id: id, display_name: "original" }).exec(&mut db).await?;
    let mut row = Widget::all().first().exec(&mut db).await?.unwrap();
    assert_eq!(row.widget_id, id);
    assert_eq!(row.display_name, "original");
    assert_eq!(row.note, None);
    toasty::update!(row { display_name: "updated", note: Some("mapped".to_owned()) }).exec(&mut db).await?;
    let row = Widget::all().first().exec(&mut db).await?.unwrap();
    assert_eq!(row.display_name, "updated");
    assert_eq!(row.note.as_deref(), Some("mapped"));
    row.delete().exec(&mut db).await?;
    assert!(Widget::all().first().exec(&mut db).await?.is_none());
    Ok(())
}
