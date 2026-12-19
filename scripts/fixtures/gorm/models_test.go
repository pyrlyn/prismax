package fixture

import (
	"bytes"
	"testing"
	"time"

	"example.invalid/prismax-gorm-fixture/models"
	"gorm.io/driver/sqlite"
	"gorm.io/gorm"
)

func TestGeneratedSQLiteModels(t *testing.T) {
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{})
	if err != nil {
		t.Fatal(err)
	}
	conn, err := db.DB()
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = conn.Close() })
	conn.SetMaxOpenConns(1)
	check := func(err error) {
		t.Helper()
		if err != nil {
			t.Fatal(err)
		}
	}
	// Existing SQLite tables are Prisma-owned. Avoid treating GORM migration as Prisma parity.
	check(db.Exec("CREATE TABLE app_account (slug_key TEXT NOT NULL PRIMARY KEY, id INTEGER NOT NULL, created_at DATETIME, updated_at DATETIME, is_enabled BOOLEAN NOT NULL, payload BLOB, weight REAL, large INTEGER)").Error)
	check(db.Exec("CREATE TABLE Counter (counter_no INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT, value INTEGER NOT NULL)").Error)
	check(db.Exec("CREATE TABLE Manual (id INTEGER NOT NULL PRIMARY KEY)").Error)

	stmt := &gorm.Statement{DB: db}
	check(stmt.Parse(&models.Account{}))
	if stmt.Schema.Table != "app_account" || len(stmt.Schema.PrimaryFields) != 1 ||
		stmt.Schema.PrioritizedPrimaryField.DBName != "slug_key" ||
		stmt.Schema.LookUpField("id").PrimaryKey ||
		stmt.Schema.LookUpField("CreatedAt").AutoCreateTime != 0 ||
		stmt.Schema.LookUpField("UpdatedAt").AutoUpdateTime != 0 ||
		!stmt.Schema.LookUpField("Enabled").NotNull ||
		stmt.Schema.LookUpField("Payload").NotNull {
		t.Fatalf("unexpected GORM model metadata: %+v", stmt.Schema)
	}
	check(stmt.Parse(&models.Counter{}))
	if stmt.Schema.PrioritizedPrimaryField.DBName != "counter_no" || !stmt.Schema.PrioritizedPrimaryField.AutoIncrement {
		t.Fatalf("expected mapped autoincrement: %+v", stmt.Schema)
	}
	check(stmt.Parse(&models.Manual{}))
	if stmt.Schema.PrioritizedPrimaryField.AutoIncrement || stmt.Schema.PrioritizedPrimaryField.HasDefaultValue {
		t.Fatal("GORM enabled implicit defaults on explicit integer primary key")
	}

	check(db.Create(&models.Account{Slug: "a", Id: 7}).Error)
	account := models.Account{Slug: "a"}
	check(db.First(&account).Error)
	if account.Id != 7 || account.Enabled || account.CreatedAt != nil || account.UpdatedAt != nil ||
		account.Payload != nil || account.Weight != nil || account.Large != nil {
		t.Fatalf("NULL/zero values changed: %+v", account)
	}
	at := time.Date(2030, 1, 2, 3, 4, 5, 0, time.UTC)
	large := int64(1<<60 + 1)
	weight := 3.5
	payload := []byte{0, 1, 2, 255}
	check(db.Model(&account).Updates(models.Account{
		Enabled: true, CreatedAt: &at, Payload: &payload, Weight: &weight, Large: &large,
	}).Error)
	check(db.First(&account).Error)
	if !account.Enabled || account.CreatedAt == nil || !account.CreatedAt.Equal(at) || account.UpdatedAt != nil ||
		account.Payload == nil || !bytes.Equal(*account.Payload, payload) ||
		account.Weight == nil || *account.Weight != weight || account.Large == nil || *account.Large != large {
		t.Fatalf("update did not round-trip: %+v", account)
	}
	check(db.Delete(&account).Error)
	var count int64
	check(db.Model(&models.Account{}).Count(&count).Error)
	if count != 0 {
		t.Fatal("delete did not remove the row")
	}
	counter := models.Counter{Value: 8}
	check(db.Create(&counter).Error)
	if counter.Seq != 1 {
		t.Fatalf("expected database-allocated primary key, got %d", counter.Seq)
	}
	check(db.Create(&models.Manual{Id: 0}).Error)
	check(db.Model(&models.Manual{}).Where("id = 0").Count(&count).Error)
	if count != 1 {
		t.Fatal("explicit zero key was not stored")
	}
}
