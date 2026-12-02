package co.nowledge.ducter.android

import android.webkit.WebSettings
import android.webkit.WebViewClient
import kotlin.math.roundToInt

/**
 * D743 (native feel): what keeps the page feeling like an app and never like a web page.
 *
 * - **No zoom, ever.** The WebView neither pinches nor double-taps into a zoom, and shows no zoom
 *   buttons; the page's viewport caps the scale too (index.html). The person's text size still
 *   works: the text zoom is the phone's own font scale (Settings › Display › Font size), set at
 *   start and again when it changes.
 * - **Never the WebView's error page.** A load that fails for want of a network opens the kept page
 *   once (the last screen, D209/D543); only with nothing kept does Ducter's own can't-reach screen
 *   show. A page that isn't Ducter's (a proxy's 502, a café's sign-in page) is never revealed.
 */
object NativeFeel {
    /** The phone's font scale as the WebView's text zoom: 1.0 is 100, 1.3 is 130 (never under 50). */
    fun textZoom(fontScale: Float): Int = (fontScale.coerceAtLeast(0.5f) * 100).roundToInt()

    /**
     * D758: the page's paper setting, as the app's own bars read it: a forced "light" or "dark",
     * else null (the phone's own light/dark). An older page sends nothing.
     */
    fun paperMode(s: String?): String? = if (s == "light" || s == "dark") s else null

    /** D758: a light paper gets dark system-bar icons, a dark paper light ones (never the phone's own). */
    fun lightPaper(paper: Int): Boolean {
        val r = (paper shr 16) and 0xFF
        val g = (paper shr 8) and 0xFF
        val b = paper and 0xFF
        return 0.2126 * r + 0.7152 * g + 0.0722 * b >= 128
    }

    fun noZoom(s: WebSettings, fontScale: Float) {
        s.setSupportZoom(false)
        s.builtInZoomControls = false
        s.displayZoomControls = false
        s.textZoom = textZoom(fontScale)
    }

    /** The WebView's errors that mean the network or the home's address, not the page. */
    private val OFFLINE = setOf(
        WebViewClient.ERROR_HOST_LOOKUP,
        WebViewClient.ERROR_CONNECT,
        WebViewClient.ERROR_TIMEOUT,
        WebViewClient.ERROR_IO,
        WebViewClient.ERROR_PROXY_AUTHENTICATION,
        WebViewClient.ERROR_UNKNOWN,
        WebViewClient.ERROR_FAILED_SSL_HANDSHAKE,
    )

    fun offline(errorCode: Int): Boolean = errorCode in OFFLINE

    enum class Next { KEPT_PAGE, CANT_REACH }

    /**
     * After the page failed to load: the kept page once, when this load didn't already come from
     * the cache and the failure is the network's (or the home answered with an error page of its
     * own: 5xx, or a page that isn't Ducter's); else Ducter's can't-reach screen.
     */
    fun next(keptTried: Boolean, cacheFirst: Boolean, offline: Boolean): Next =
        if (!keptTried && !cacheFirst && offline) Next.KEPT_PAGE else Next.CANT_REACH

    /** A main frame's HTTP status that is the network's or a proxy's, not the home's page. */
    fun badGateway(status: Int): Boolean = status >= 500

    /** The script that says whether the page in the WebView is Ducter's, and names its code by content (D209). */
    const val PAGE_CHECK = "JSON.stringify([!!document.getElementById('app'), !!document.querySelector('script[src*=\"app.js?v=\"]')])"

    /** [ours, named] from PAGE_CHECK's answer (a JSON string inside a JSON string). */
    fun pageCheck(answer: String?): Pair<Boolean, Boolean> {
        val s = answer?.trim()?.removeSurrounding("\"")?.replace("\\\"", "\"") ?: return false to false
        val m = Regex("""^\[(true|false),(true|false)]$""").find(s) ?: return false to false
        return (m.groupValues[1] == "true") to (m.groupValues[2] == "true")
    }
}
