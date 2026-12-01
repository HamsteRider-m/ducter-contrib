package co.nowledge.ducter.android

import android.webkit.WebViewClient
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

// D743 (native feel): no zoom but the person's own text size; never the WebView's error page.
class NativeFeelTest {
    @Test fun textZoomIsThePhonesFontScale() {
        assertEquals(100, NativeFeel.textZoom(1.0f))
        assertEquals(85, NativeFeel.textZoom(0.85f))
        assertEquals(130, NativeFeel.textZoom(1.3f))
        assertEquals(200, NativeFeel.textZoom(2.0f))
        assertEquals(50, NativeFeel.textZoom(0f))
    }

    @Test fun aNetworkFailureOpensTheKeptPageOnce() {
        val off = NativeFeel.offline(WebViewClient.ERROR_HOST_LOOKUP)
        assertTrue(off)
        assertEquals(NativeFeel.Next.KEPT_PAGE, NativeFeel.next(keptTried = false, cacheFirst = false, offline = off))
        // Already tried the kept page, or this load came from the cache: nothing kept, so Ducter's own screen.
        assertEquals(NativeFeel.Next.CANT_REACH, NativeFeel.next(keptTried = true, cacheFirst = false, offline = off))
        assertEquals(NativeFeel.Next.CANT_REACH, NativeFeel.next(keptTried = false, cacheFirst = true, offline = off))
        for (e in listOf(WebViewClient.ERROR_CONNECT, WebViewClient.ERROR_TIMEOUT, WebViewClient.ERROR_IO, WebViewClient.ERROR_UNKNOWN))
            assertTrue("$e", NativeFeel.offline(e))
        // A page the WebView refused for a reason of its own is not the network: Ducter's screen at once.
        assertFalse(NativeFeel.offline(WebViewClient.ERROR_UNSUPPORTED_SCHEME))
        assertFalse(NativeFeel.offline(WebViewClient.ERROR_BAD_URL))
        assertEquals(NativeFeel.Next.CANT_REACH, NativeFeel.next(false, false, NativeFeel.offline(WebViewClient.ERROR_BAD_URL)))
    }

    @Test fun aProxysErrorPageIsNotTheHomes() {
        assertTrue(NativeFeel.badGateway(502))
        assertTrue(NativeFeel.badGateway(503))
        assertFalse(NativeFeel.badGateway(200))
        assertFalse(NativeFeel.badGateway(404))
    }

    @Test fun theBarIconsFollowThePaper() {
        // D758: a light paper gets dark icons, a dark paper light ones (the status and navigation bars).
        assertTrue(NativeFeel.lightPaper(0xFFF4F1EA.toInt()))
        assertTrue(NativeFeel.lightPaper(0xFFFFFFFF.toInt()))
        assertFalse(NativeFeel.lightPaper(0xFF0E1420.toInt()))
        assertFalse(NativeFeel.lightPaper(0xFF000000.toInt()))
    }

    @Test fun thePaperSettingIsOnlyLightOrDark() {
        // D758: a forced paper, or null for the phone's own (an older page sends nothing).
        assertEquals("dark", NativeFeel.paperMode("dark"))
        assertEquals("light", NativeFeel.paperMode("light"))
        assertNull(NativeFeel.paperMode("system"))
        assertNull(NativeFeel.paperMode(null))
    }

    @Test fun onlyDuctersOwnPageIsShown() {
        assertEquals(true to true, NativeFeel.pageCheck("\"[true,true]\""))
        assertEquals(true to false, NativeFeel.pageCheck("\"[true,false]\""))
        // The WebView's own error page, a proxy's page, or no answer: never revealed.
        assertEquals(false to false, NativeFeel.pageCheck("\"[false,false]\""))
        assertEquals(false to false, NativeFeel.pageCheck(null))
        assertEquals(false to false, NativeFeel.pageCheck("null"))
    }
}
