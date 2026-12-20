package fixture

import (
	"errors"
	"example.invalid/prismax-upper-fixture/models"
	db "github.com/upper/db/v4"
	"github.com/upper/db/v4/adapter/sqlite"
	"path/filepath"
	"testing"
)

func TestUpperSQLiteCRUD(t *testing.T) {
	s, err := sqlite.Open(sqlite.ConnectionURL{Database: filepath.Join(t.TempDir(), "test.sqlite")})
	check := func(err error) {
		t.Helper()
		if err != nil {
			t.Fatal(err)
		}
	}
	check(err)
	defer s.Close()
	_, err = s.SQL().Exec("CREATE TABLE app_widgets (widget_id INTEGER PRIMARY KEY AUTOINCREMENT, display_name TEXT NOT NULL, note TEXT, is_enabled BOOLEAN NOT NULL, big_total INTEGER NOT NULL, price REAL NOT NULL, payload BLOB)")
	check(err)
	row := models.Widget{Title: "first", Total: 1<<60 + 3, Price: 2.5}
	c := s.Collection(row.TableName())
	_, err = c.Insert(row)
	check(err)
	var read models.Widget
	by := c.Find(db.Cond{"widget_id": 1})
	check(by.One(&read))
	if read.Id != 1 || read.Title != "first" || read.Note != nil || read.Enabled || read.Total != row.Total {
		t.Fatal(read)
	}
	check(by.Update(map[string]interface{}{"display_name": "updated", "note": "value", "is_enabled": true}))
	var updated models.Widget
	check(by.One(&updated))
	if updated.Title != "updated" || updated.Note == nil || *updated.Note != "value" || !updated.Enabled {
		t.Fatal(updated)
	}
	check(by.Delete())
	if err = by.One(&updated); !errors.Is(err, db.ErrNoMoreRows) {
		t.Fatal(err)
	}
}
