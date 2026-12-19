package entcheck

import (
	"testing"

	"entgo.io/ent/dialect/sql/schema"
	"entgo.io/ent/schema/field"
	"example.invalid/prismax-ent-check/ent"
	"example.invalid/prismax-ent-check/ent/migrate"
)

var _ func(*ent.PostCreate, int32) *ent.PostCreate = (*ent.PostCreate).SetAuthorID
var _ *string = (&ent.User{}).Name
var _ *int32 = (&ent.Ticket{}).HolderID

func table(t *testing.T, name string) *schema.Table {
	t.Helper()
	for _, candidate := range migrate.Tables {
		if candidate.Name == name {
			return candidate
		}
	}
	t.Fatalf("missing table %q", name)
	return nil
}

func column(t *testing.T, table *schema.Table, name string) *schema.Column {
	t.Helper()
	c, ok := table.Column(name)
	if !ok {
		t.Fatalf("missing column %q on %q", name, table.Name)
	}
	return c
}

func TestGeneratedEntContract(t *testing.T) {
	members := table(t, "members")
	articles := table(t, "articles")
	tickets := table(t, "Ticket")
	if pk := members.PrimaryKey; len(pk) != 1 || pk[0].Name != "user_key" || !pk[0].Increment {
		t.Fatalf("members primary key: %v", pk)
	}
	if pk := articles.PrimaryKey; len(pk) != 1 || pk[0].Name != "post_key" || pk[0].Increment {
		t.Fatalf("articles primary key: %v", pk)
	}
	if pk := tickets.PrimaryKey; len(pk) != 1 || pk[0].Name != "ticket_token" || pk[0].Type != field.TypeString {
		t.Fatalf("tickets primary key: %v", pk)
	}
	name := column(t, members, "full_name")
	if !name.Nullable || name.SchemaType["postgres"] != "varchar(80)" {
		t.Fatalf("full_name=%+v", name)
	}
	if active := column(t, members, "active"); active.Default != true {
		t.Fatalf("active default=%#v", active.Default)
	}
	if title := column(t, articles, "title"); title.Default != `A "quoted" title` {
		t.Fatalf("title default=%#v", title.Default)
	}
	if created := column(t, articles, "created_at"); created.Default != schema.Expr("CURRENT_TIMESTAMP") {
		t.Fatalf("created_at default=%#v", created.Default)
	}
	fks := articles.ForeignKeys
	if len(fks) != 1 || fks[0].Symbol != "post_user_fk" || fks[0].RefTable != members ||
		fks[0].Columns[0].Name != "post_author" || fks[0].RefColumns[0].Name != "user_key" ||
		fks[0].OnDelete != schema.Restrict {
		t.Fatalf("foreign keys: %+v", fks)
	}
	optional := tickets.ForeignKeys
	if len(optional) != 1 || optional[0].Symbol != "ticket_holder_fk" || optional[0].OnDelete != schema.SetNull ||
		optional[0].RefTable != members || !column(t, tickets, "holder_id").Nullable {
		t.Fatalf("optional foreign keys: %+v", optional)
	}
	if c := column(t, tickets, "weight"); c.SchemaType["postgres"] != "double precision" || c.Default != 0.25 {
		t.Fatalf("ticket weight=%+v", c)
	}
	found := map[string]bool{}
	for _, index := range articles.Indexes {
		found[index.Name] = index.Unique
	}
	if unique, ok := found["article_author_idx"]; !ok || unique || !found["article_title_key"] {
		t.Fatalf("articles indexes: %#v", found)
	}
}
