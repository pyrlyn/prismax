package fixture

import (
	"context"
	"database/sql"
	"errors"
	"path/filepath"
	"testing"

	"example.invalid/prismax-bun-fixture/models"
	_ "github.com/mattn/go-sqlite3"
	"github.com/uptrace/bun"
	"github.com/uptrace/bun/dialect/sqlitedialect"
)

func TestGeneratedBunSQLiteCRUD(t *testing.T) {
	ctx := context.Background()
	raw, err := sql.Open("sqlite3", filepath.Join(t.TempDir(), "fixture.sqlite"))
	check := func(err error) {
		t.Helper()
		if err != nil {
			t.Fatal(err)
		}
	}
	check(err)
	db := bun.NewDB(raw, sqlitedialect.New())
	defer db.Close()
	_, err = raw.Exec("CREATE TABLE app_widgets (widget_id INTEGER PRIMARY KEY AUTOINCREMENT, display_name TEXT NOT NULL, note TEXT, is_enabled BOOLEAN NOT NULL, big_total INTEGER NOT NULL, price REAL NOT NULL, payload BLOB)")
	check(err)
	row := models.Widget{Title: "start", Total: 1<<60 + 3, Price: 2.5}
	_, err = db.NewInsert().Model(&row).Exec(ctx)
	check(err)
	if row.Id != 1 {
		t.Fatal(row.Id)
	}
	read := models.Widget{Id: row.Id}
	check(db.NewSelect().Model(&read).WherePK().Scan(ctx))
	if read.Title != "start" || read.Note != nil || read.Enabled || read.Total != row.Total {
		t.Fatal(read)
	}
	note := "updated"
	read.Title, read.Note, read.Enabled = "renamed", &note, true
	_, err = db.NewUpdate().Model(&read).WherePK().Exec(ctx)
	check(err)
	updated := models.Widget{Id: row.Id}
	check(db.NewSelect().Model(&updated).WherePK().Scan(ctx))
	if updated.Title != "renamed" || updated.Note == nil || *updated.Note != note || !updated.Enabled {
		t.Fatal(updated)
	}
	_, err = db.NewDelete().Model(&updated).WherePK().Exec(ctx)
	check(err)
	if err = db.NewSelect().Model(&updated).WherePK().Scan(ctx); !errors.Is(err, sql.ErrNoRows) {
		t.Fatal(err)
	}
}
