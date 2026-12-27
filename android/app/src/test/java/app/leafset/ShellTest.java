package app.leafset;

import static org.junit.Assert.*;

import org.junit.Test;

public class ShellTest {
    @Test public void routesResolveOnlyPackagedFiles() {
        for (String route : new String[]{"", "privacy", "terms"}) {
            assertEquals("index.html", LocalContent.assetPath(route));
        }
        for (String route : new String[]{"assets/index-abcd.js", "core/busytex/busytex.wasm",
                "core/busytex/texlive-recommended.data", "THIRD-PARTY-NOTICES.txt"}) {
            assertEquals(route, LocalContent.assetPath(route));
        }
        for (String route : new String[]{"api/storage", "assets/../index.html", "/assets/file",
                "assets/bad\\path", "assets/name\0.js", "core/private/key", "private"}) {
            assertNull(LocalContent.assetPath(route));
        }
    }

    @Test public void scriptModulesAndWasmHaveExecutableMediaTypes() {
        assertEquals("application/wasm", LocalContent.mime("busytex.wasm"));
        assertEquals("text/javascript", LocalContent.mime("busytex_worker.js"));
        assertEquals("text/javascript", LocalContent.mime("pdf.worker.min.mjs"));
        assertEquals("application/octet-stream", LocalContent.mime("texlive-recommended.data"));
    }

    @Test public void exportRequiresAnAppOwnedBlobAndSupportedType() {
        String id = "778d5ba7-7c5c-460f-a766-588db99bd404";
        String url = "blob:https://appassets.androidplatform.net/" + id;
        assertTrue(Exports.validBlob(url));
        assertFalse(Exports.validBlob("blob:https://example.com/" + id));
        assertFalse(Exports.validBlob("https://appassets.androidplatform.net/" + id));
        assertFalse(Exports.validBlob(url + "?t=1"));
        assertFalse(Exports.validBlob("content://app.leafset.updates/updates/test.apk"));
        assertTrue(Exports.validType("application/zip"));
        assertTrue(Exports.validType("application/pdf"));
        assertTrue(Exports.validType("application/octet-stream"));
        assertFalse(Exports.validType("text/html"));
    }

    @Test public void suggestedNamesDoNotContainPathsControlCharactersOrDuplicateExtensions() {
        assertEquals("Test.pdf", Exports.filename("Test.pdf", "application/pdf"));
        assertEquals("Leafset.zip", Exports.filename("...", "application/zip"));
        assertEquals("-dir-test.pdf", Exports.filename("../dir/test", "application/pdf"));
        assertEquals("a-b-c.tex", Exports.filename("a\nb\u202ec.tex", "application/octet-stream"));
    }
}
