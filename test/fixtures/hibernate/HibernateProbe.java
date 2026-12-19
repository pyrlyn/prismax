package prismax.generated;

import org.hibernate.cfg.Configuration;

public final class HibernateProbe {
    public static void main(String[] args) throws Exception {
        var configuration = new Configuration()
                .addAnnotatedClass(Note.class)
                .setProperty("hibernate.connection.driver_class", "org.h2.Driver")
                .setProperty("hibernate.connection.url", "jdbc:h2:mem:prismax_hibernate;DB_CLOSE_DELAY=-1")
                .setProperty("hibernate.hbm2ddl.auto", "create-drop");
        try (var factory = configuration.buildSessionFactory()) {
            var note = new Note();
            note.text = "fixture";
            note.active = true;
            factory.inTransaction(session -> session.persist(note));
            if (note.id == null) throw new AssertionError("Identity was not generated");
            factory.inTransaction(session -> {
                var found = session.find(Note.class, note.id);
                if (found == null || !"fixture".equals(found.text) || found.details != null
                        || !Boolean.TRUE.equals(found.active)) {
                    throw new AssertionError("Generated entity did not round-trip");
                }
                var value = session.createNativeQuery(
                        "select \"note-text\" from \"Note-Table\" where \"note_id\" = :id", String.class)
                        .setParameter("id", note.id).getSingleResult();
                if (!"fixture".equals(value)) throw new AssertionError("Mapped identifiers not used");
            });
        }
        System.out.println("Compiled generated Java (release 17); Hibernate/H2 persisted and reloaded it.");
    }
}
