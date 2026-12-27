package app.leafset;

import static org.junit.Assert.*;

import org.junit.Test;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.Arrays;

public class SyncStreamTest {
    private static final String ID = "6f4c914e-5759-482e-ad3d-566a05803303";
    private static final String ZIP = "ls2-" + ID
            + "-00000000000000000000000000000000-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.zip";
    private static final String DISPLAY = "ls2-display-0000000007-" + ID + ".json";

    private static final class MockStage implements SyncStream.Stage {
        final ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        boolean published;
        boolean discarded;
        boolean corrupt;
        boolean unsupported;

        public OutputStream open() { return bytes; }
        public InputStream reopen() {
            byte[] data = bytes.toByteArray();
            if (corrupt) data[0] ^= 1;
            return new ByteArrayInputStream(data);
        }
        public void publish() throws IOException {
            if (unsupported) throw new IOException();
            published = true;
        }
        public void discard() { discarded = true; }
    }

    @Test public void onlyVersionAndDisplayFilesAreAccepted() throws IOException {
        assertEquals(48 * 1024 * 1024, SyncStream.limit(ZIP));
        assertEquals(65536, SyncStream.checkedSize(DISPLAY, 65536));
        for (String invalid : new String[]{"../" + ZIP, "sub/" + ZIP, ZIP + ".part", "ls2-settings.json",
                DISPLAY.replace("7-", "-"), DISPLAY.replace(ID, "not-an-id"), ZIP + "\n", "Leafset"}) {
            assertEquals(0, SyncStream.limit(invalid));
        }
        assertThrows(IOException.class, () -> SyncStream.checkedSize(DISPLAY, 65537));
        assertThrows(IOException.class, () -> SyncStream.checkedSize(ZIP, -1));
        assertThrows(IOException.class, () -> SyncStream.checkedSize(ZIP, 0));
        assertThrows(IOException.class, () -> SyncStream.checkedSize(ZIP, Long.MAX_VALUE));
    }

    @Test public void publishesOnlyAfterRoundTripAndReturnsBoundedSlices() throws IOException {
        MockStage stage = new MockStage();
        byte[] first = new byte[SyncStream.CHUNK];
        Arrays.fill(first, (byte) 7);
        byte[] last = {4, 12};
        try (SyncStream stream = new SyncStream()) {
            stream.start(stage, first.length + last.length);
            stream.write(first);
            stream.write(last);
            assertFalse(stage.published);
            stream.commit();
            assertTrue(stage.published);
            stream.read(stage.reopen(), stage.bytes.size());
            assertArrayEquals(first, stream.next());
            assertArrayEquals(last, stream.next());
            assertThrows(IOException.class, stream::next);
        }
        assertFalse(stage.discarded);
    }

    @Test public void interruptedModifiedAndUnsupportedWritesDoNotPublish() throws IOException {
        for (String failure : new String[]{"partial", "modified", "rename", "cancel"}) {
            MockStage stage = new MockStage();
            stage.corrupt = failure.equals("modified");
            stage.unsupported = failure.equals("rename");
            try (SyncStream stream = new SyncStream()) {
                stream.start(stage, 3);
                stream.write(failure.equals("partial") ? new byte[1] : new byte[3]);
                if (!failure.equals("cancel")) assertThrows(IOException.class, stream::commit);
            }
            assertTrue(stage.discarded);
            assertFalse(stage.published);
        }
    }

    @Test public void refusesTruncationExcessBytesAndOversizedMessages() throws IOException {
        for (int length : new int[]{1, 3}) {
            try (SyncStream stream = new SyncStream()) {
                stream.read(new ByteArrayInputStream(new byte[length]), 2);
                assertThrows(IOException.class, stream::next);
            }
        }
        try (SyncStream stream = new SyncStream()) {
            stream.start(new MockStage(), SyncStream.CHUNK + 10);
            assertThrows(IOException.class, () -> stream.write(new byte[SyncStream.CHUNK + 1]));
            assertThrows(IOException.class, () -> stream.write(new byte[0]));
        }
    }
}
