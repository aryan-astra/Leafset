package app.leafset;

import java.util.UUID;

/** Correlate exactly one committed-project flush with a user-confirmed install. */
final class UpdateSave {
    static final String PREFIX = "leafset-update-save:";
    private String pending;

    String begin() {
        pending = PREFIX + UUID.randomUUID() + ":";
        return pending;
    }

    Boolean finish(String reply) {
        if (pending == null || reply == null || !reply.startsWith(pending)) return null;
        boolean saved = reply.equals(pending + "ok");
        pending = null;
        return saved;
    }

    void cancel() {
        pending = null;
    }
}
