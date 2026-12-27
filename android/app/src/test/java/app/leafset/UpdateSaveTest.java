package app.leafset;

import static org.junit.Assert.*;

import org.junit.Test;

public class UpdateSaveTest {
    @Test public void onlyTheCurrentRequestCanFinishOnce() {
        UpdateSave save = new UpdateSave();
        String old = save.begin();
        String current = save.begin();
        assertNotEquals(old, current);
        assertNull(save.finish(old + "ok"));
        assertNull(save.finish("checkUpdates"));
        assertNull(save.finish(null));
        assertEquals(Boolean.TRUE, save.finish(current + "ok"));
        assertNull(save.finish(current + "ok"));
    }

    @Test public void failedTimedOutAndMalformedRepliesNeverAuthorizeTheInstaller() {
        UpdateSave save = new UpdateSave();
        String pending = save.begin();
        save.cancel();
        assertNull(save.finish(pending + "ok"));
        assertEquals(Boolean.FALSE, save.finish(save.begin() + "failed"));
        assertEquals(Boolean.FALSE, save.finish(save.begin() + "ok?"));
    }
}
