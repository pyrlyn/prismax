package fixture

import (
	"bytes"
	"errors"
	"path/filepath"
	"testing"

	"example.invalid/prismax-gorm-fixture/models"
	"gorm.io/driver/sqlite"
	"gorm.io/gorm"
)

func TestPrisma8GeneratedGormCRUD(t *testing.T) {
	db, err := gorm.Open(sqlite.Open(filepath.Join(t.TempDir(), "test.sqlite")), &gorm.Config{})
	if err != nil {
		t.Fatal(err)
	}
	conn, err := db.DB()
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = conn.Close() })
	check := func(err error) {
		t.Helper()
		if err != nil {
			t.Fatal(err)
		}
	}
	// This independent SQLite DDL stands in for an existing Prisma-owned schema.
	_, err = conn.Exec(`CREATE TABLE app_widgets (
		widget_id INTEGER PRIMARY KEY AUTOINCREMENT,
		display_name TEXT NOT NULL,
		note TEXT,
		is_enabled BOOLEAN NOT NULL,
		big_total INTEGER NOT NULL,
		price REAL NOT NULL,
		payload BLOB
	)`)
	check(err)

	total := int64(1<<60 + 3)
	created := models.Widget{Title: "initial", Total: total, Price: 2.5}
	if res := db.Create(&created); res.Error != nil || res.RowsAffected != 1 || created.Id != 1 {
		t.Fatalf("create mapped auto-increment ID: record=%+v affected=%d err=%v", created, res.RowsAffected, res.Error)
	}
	var read models.Widget
	check(db.First(&read, created.Id).Error)
	if read.Id != created.Id || read.Title != "initial" || read.Note != nil || read.Enabled ||
		read.Total != total || read.Price != 2.5 || read.Payload != nil {
		t.Fatalf("unexpected stored row: %+v", read)
	}

	note := "updated"
	payload := []byte{0, 13, 255}
	if res := db.Model(&created).Updates(models.Widget{Title: "renamed", Note: &note, Enabled: true, Payload: &payload}); res.Error != nil || res.RowsAffected != 1 {
		t.Fatalf("update mapped columns: affected=%d err=%v", res.RowsAffected, res.Error)
	}
	var updated models.Widget
	check(db.First(&updated, created.Id).Error)
	if updated.Title != "renamed" || updated.Note == nil || *updated.Note != note || !updated.Enabled ||
		updated.Total != total || updated.Payload == nil || !bytes.Equal(*updated.Payload, payload) {
		t.Fatalf("updated row did not round-trip: %+v", updated)
	}

	var physicalTitle string
	var physicalTotal int64
	var physicalBlob []byte
	check(conn.QueryRow("SELECT display_name, big_total, payload FROM app_widgets WHERE widget_id = ?", created.Id).Scan(&physicalTitle, &physicalTotal, &physicalBlob))
	if physicalTitle != updated.Title || physicalTotal != total || !bytes.Equal(physicalBlob, payload) {
		t.Fatal("generated GORM writes did not reach the expected physical columns")
	}
	if res := db.Delete(&updated); res.Error != nil || res.RowsAffected != 1 {
		t.Fatalf("delete: affected=%d err=%v", res.RowsAffected, res.Error)
	}
	var absent models.Widget
	if err := db.First(&absent, created.Id).Error; !errors.Is(err, gorm.ErrRecordNotFound) {
		t.Fatalf("expected no row after delete; got %v", err)
	}
}
