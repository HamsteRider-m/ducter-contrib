package co.nowledge.ducter.android

import android.annotation.SuppressLint
import android.content.ActivityNotFoundException
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.view.Gravity
import android.view.HapticFeedbackConstants
import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.ActivityResultLauncher
import androidx.core.content.ContextCompat
import androidx.core.content.pm.ShortcutInfoCompat
import androidx.core.content.pm.ShortcutManagerCompat
import androidx.core.graphics.drawable.IconCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.repeatOnLifecycle
import androidx.webkit.JavaScriptReplyProxy
import androidx.webkit.ScriptHandler
import androidx.webkit.WebMessageCompat
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import androidx.window.layout.FoldingFeature
import androidx.window.layout.WindowInfoTracker
import com.journeyapps.barcodescanner.ScanContract
import com.journeyapps.barcodescanner.ScanOptions
import kotlinx.coroutines.launch
import org.json.JSONObject

/**
 * The Ducter Android app (D178): the phone client the home serves at /app, in a WebView. The page
 * is the product (the same code a browser gets); the app adds what a page can't do: remember which
 * Ducter it talks to, scan the pairing QR code, keep the page clear of the bars and the keyboard,
 * tell the page where a foldable's fold is (D182), and update itself from the release (D181).
 */
class MainActivity : ComponentActivity() {
    private lateinit var store: Store
    private lateinit var root: FrameLayout
    private lateinit var web: WebView
    private var overlay: View? = null
    private lateinit var card: UpdateCard
    /** D200: the home runs an older Ducter than this app (the same card, as one quiet line). */
    private lateinit var homeCard: UpdateCard
    /** The page's device token, from its hello, for the one /api/me this app asks (never stored). */
    private var token: String? = null
    private var homeLine: String? = null // the key of the line shown, else null
    private lateinit var scanner: ActivityResultLauncher<ScanOptions>
    /** D206: the page's 加图片 / Add images and the viewer's Save. */
    private lateinit var pictures: Pictures
    /** D278: the Phone permission's prompt, and the dial waiting for its answer. */
    private lateinit var callAsk: ActivityResultLauncher<String>
    private var callAsked: ((Boolean) -> Unit)? = null

    private var loaded: String? = null
    private var phase = "loading" // loading · ready · unreachable
    private var bridgeFor: String? = null
    private var docStart: ScriptHandler? = null
    private var fold: Fold? = null
    /** The fold in this window's pixels (start, end across it) when it runs top to bottom: a book. */
    private var bookPx: Pair<Int, Int>? = null
    private var helloed = false
    private val quietBusy = java.util.concurrent.atomic.AtomicBoolean(false)
    private var insets = IntArray(4) // top, right, bottom, left, in CSS px
    private var connect: ConnectView? = null
    // D305: hold to talk and read aloud (Voice.kt).
    private lateinit var voice: Voice
    private lateinit var micAsk: androidx.activity.result.ActivityResultLauncher<String>
    private var micAsked: ((Boolean) -> Unit)? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.auto(Color.TRANSPARENT, Color.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.auto(Color.TRANSPARENT, Color.TRANSPARENT),
        )
        super.onCreate(savedInstanceState)
        store = Store(this)
        scanner = registerForActivityResult(ScanContract()) { r -> r.contents?.let { connect?.take(it) } }
        // D278: Android's one question before the first call a sheet dials; the dial waits for it.
        callAsk = registerForActivityResult(androidx.activity.result.contract.ActivityResultContracts.RequestPermission()) { ok -> callAsked?.invoke(ok); callAsked = null }
        // D305: the microphone, asked the first time the person holds to talk (the page said why).
        micAsk = registerForActivityResult(androidx.activity.result.contract.ActivityResultContracts.RequestPermission()) { ok -> micAsked?.invoke(ok); micAsked = null }
        voice = Voice(this, { e -> js("window.ducterVoice&&window.ducterVoice(${e})") }) { done ->
            micAsked = done
            micAsk.launch(android.Manifest.permission.RECORD_AUDIO)
        }
        pictures = Pictures(this)
        // D246: Android's App info lists what Ducter shows from the first run.
        Notify.channels(this)

        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG)
        web = makeWebView()
        card = UpdateCard(this).apply { visibility = View.GONE }
        homeCard = UpdateCard(this).apply { visibility = View.GONE }
        // #302: the chosen look's paper from the first frame the app draws (Pebble's until a look is kept).
        window.setBackgroundDrawable(android.graphics.drawable.ColorDrawable(paper()))
        root = FrameLayout(this).apply {
            setBackgroundColor(paper())
            addView(web, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
            addView(card, FrameLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT, Gravity.BOTTOM))
            addView(homeCard, FrameLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT, Gravity.BOTTOM))
        }
        setContentView(root)
        applyPaper() // D758: the chosen paper's background and system-bar icons from the first frame
        watchInsets()
        watchFold()
        watchUpdates()
        // D238: the phone's switch, a loan's end, 停下 on the pill: a `ducterhandset` event on the page.
        Handset.listener = { ev -> js("dispatchEvent(new CustomEvent('ducterhandset',{detail:$ev}))") }
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (overlay != null) return leave()
                // D573: the page takes Back first: the sheet, viewer or menu on top closes, else the
                // place goes up a level; at the top ("0") Back leaves, as in any app. A page without
                // ducterBack (an older home) answers "null": its routes are history entries.
                web.evaluateJavascript("window.ducterBack?(window.ducterBack()?1:0):null") { took ->
                    when (took) {
                        "1" -> {}
                        "0" -> leave()
                        else -> if (web.canGoBack()) web.goBack() else leave()
                    }
                }
            }

            private fun leave() {
                isEnabled = false
                onBackPressedDispatcher.onBackPressed()
                isEnabled = true
            }
        })
        ShortcutManagerCompat.setDynamicShortcuts(this, listOf(
            ShortcutInfoCompat.Builder(this, "check-update")
                .setShortLabel(getString(R.string.update_check))
                .setIcon(IconCompat.createWithResource(this, R.mipmap.ic_launcher))
                .setIntent(Intent(ACTION_CHECK_UPDATE).setPackage(packageName))
                .build(),
        ))

        // Recreated (light/dark): the conversation again, never a pairing link already used.
        val start = (if (savedInstanceState == null) debugEntry(intent) else null) ?: store.base?.let { "${it}app" }
        if (start != null) load(start) else showConnect()
        if (intent?.action == ACTION_CHECK_UPDATE) checkNow()
        // The first launch on a version this app installed itself: say so once (D148's words).
        store.installing?.let { v ->
            store.installing = null
            if (Versions.compare(v, Updater.current(this)) == 0) Updater.set(UpdateState.Done(v))
        }
    }

    override fun onConfigurationChanged(newConfig: android.content.res.Configuration) {
        super.onConfigurationChanged(newConfig)
        // D743: the phone's font size changed: the page's words follow it (never a zoom).
        web.settings.textZoom = NativeFeel.textZoom(newConfig.fontScale)
        Notify.channels(this) // the phone's language changed: the channels' names follow
        Glance.channel(this)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        debugEntry(intent)?.let { loaded = null; load(it) }
        if (intent.action == ACTION_CHECK_UPDATE) checkNow()
    }

    override fun onResume() {
        super.onResume()
        // Back from Android's "Install unknown apps" switch: carry on with the update.
        (Updater.state.value as? UpdateState.NeedsPermission)?.let { if (packageManager.canRequestPackageInstalls()) Updater.install(this, it.r, it.apk) }
        if (helloed || store.base == null) quietCheck()
        // D532: the page redials its home now (a WebView's visibilitychange doesn't always come).
        if (phase == "ready") js("dispatchEvent(new Event('ducterresume'))")
        // D238: back from Android's settings (a step of the guide): the page sees where it stands now.
        Handset.changed(this)
        // D246: 用这台手机 is on (just now, or from before): ask once about notifications.
        if (phase == "ready") Notify.askOnce(this, store)
        // Back to the app: the home may have updated meanwhile (or fallen behind a new app).
        if (helloed && phase == "ready") homeCheck()
        // D293: the best of the home's ways, now and every 30 s while open.
        lookForBetterWay(up = true)
        // D537: a share that couldn't go from the share sheet goes now (quietly; the page shows it as it lands).
        ShareSender.drainSoon(this)
        web.removeCallbacks(lookEvery)
        web.postDelayed(lookEvery, 30_000)
    }

    // MARK: the page

    /**
     * #302 (D262): the paper behind the page: the home's active look as the page last handed it over
     * (Store.look), in this phone's light or dark, else Pebble's own @color/bg.
     */
    private fun paper(): Int {
        // D758: the paper the page draws, which is this device's forced light/dark when it has one;
        // the phone's own light/dark only when the page follows it.
        val night = (resources.configuration.uiMode and android.content.res.Configuration.UI_MODE_NIGHT_MASK) == android.content.res.Configuration.UI_MODE_NIGHT_YES
        val dark = when (store.lookPaper) {
            "light" -> false
            "dark" -> true
            else -> night
        }
        return store.look?.bg(dark) ?: pebblePaper(dark)
    }

    /** Pebble's own paper for a paper, forced or not (the resources' night set chosen by `dark`). */
    private fun pebblePaper(dark: Boolean): Int {
        val cfg = android.content.res.Configuration(resources.configuration)
        cfg.uiMode = (cfg.uiMode and android.content.res.Configuration.UI_MODE_NIGHT_MASK.inv()) or
            (if (dark) android.content.res.Configuration.UI_MODE_NIGHT_YES else android.content.res.Configuration.UI_MODE_NIGHT_NO)
        return ContextCompat.getColor(createConfigurationContext(cfg), R.color.bg)
    }

    /**
     * D758: the app's own bars and ground wear the page's paper: the window, the root and the web
     * view's paper, and the status/navigation bar icons dark on a light paper, light on a dark one,
     * never decided by the phone's own light/dark when the page has forced a paper.
     */
    private fun applyPaper() {
        val bg = paper()
        window.setBackgroundDrawable(android.graphics.drawable.ColorDrawable(bg))
        root.setBackgroundColor(bg)
        web.setBackgroundColor(bg)
        val light = NativeFeel.lightPaper(bg)
        WindowCompat.getInsetsController(window, root).apply {
            isAppearanceLightStatusBars = light
            isAppearanceLightNavigationBars = light
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun makeWebView() = WebView(this).apply {
        setBackgroundColor(paper())
        settings.javaScriptEnabled = true
        settings.domStorageEnabled = true
        settings.mediaPlaybackRequiresUserGesture = false
        settings.setSupportMultipleWindows(false)
        settings.javaScriptCanOpenWindowsAutomatically = false
        settings.allowFileAccess = false
        settings.allowContentAccess = false
        // The pairing names this phone "Android phone", platform "android-app" (apps/web/src/conn.ts deviceName; D291).
        settings.userAgentString = "${settings.userAgentString} DucterApp/${BuildConfig.VERSION_NAME}${Foldable.agent(Handset.foldable(this@MainActivity))}"
        overScrollMode = View.OVER_SCROLL_NEVER
        // D743 (native feel): no pinch, no double-tap zoom, no zoom buttons; the phone's own text size.
        NativeFeel.noZoom(settings, resources.configuration.fontScale)
        webViewClient = Client()
        webChromeClient = pictures.chrome
        setDownloadListener { url, _, contentDisposition, mime, _ -> pictures.download(url, contentDisposition, mime) }
        alpha = 0f
    }

    private inner class Client : WebViewClient() {
        override fun shouldOverrideUrlLoading(view: WebView, req: WebResourceRequest): Boolean {
            val u = req.url
            if (isOurs(u) || u.scheme == "about") return false
            // A frame inside the page (the workbench's preview of a task's own site) loads in place.
            if (!req.isForMainFrame && (u.scheme == "http" || u.scheme == "https")) return false
            openOutside(u)
            return true
        }

        override fun onPageCommitVisible(view: WebView, url: String?) {
            pushInsets()
            pushFold()
        }

        override fun onPageFinished(view: WebView, url: String?) {
            view.settings.cacheMode = WebSettings.LOAD_DEFAULT
            if (phase == "unreachable" || url == null || url.startsWith("about:")) return
            // The WebView's own error page finishing: onReceivedError already chose what comes next.
            if (erred) return run { erred = false }
            // D743: only Ducter's own page is ever shown: the WebView's error page or a proxy's
            // page (no #app) goes to the kept page once, then Ducter's can't-reach screen.
            // D209: only a page that names its code by content checks itself against the home, so
            // only such a home's page opens from the cache next time; a cached one that doesn't
            // is loaded again from the network now.
            val fromCache = cacheFirst
            view.evaluateJavascript(NativeFeel.PAGE_CHECK) { r ->
                val (ours, named) = NativeFeel.pageCheck(r)
                if (!ours) return@evaluateJavascript fellOver(offline = true)
                store.pageNamed = named
                if (fromCache && !named) loaded?.let { u -> loaded = null; load(u, fresh = true) }
                else reveal()
            }
        }

        override fun onReceivedHttpError(view: WebView, req: WebResourceRequest, res: WebResourceResponse) {
            // A proxy or tunnel in front of the home answering 502/503 for the page itself.
            if (req.isForMainFrame && NativeFeel.badGateway(res.statusCode)) failing = true
        }

        override fun onReceivedError(view: WebView, req: WebResourceRequest, err: WebResourceError) {
            if (!req.isForMainFrame) return
            android.util.Log.w("ducter", "page failed to load: ${err.errorCode} ${err.description}")
            erred = true
            fellOver(offline = NativeFeel.offline(err.errorCode))
        }

        override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
            // The page's process died (memory): a fresh web view, the same place.
            val at = loaded
            root.removeView(web)
            web.destroy()
            web = makeWebView()
            root.addView(web, 0, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
            bridgeFor = null
            loaded = null
            at?.let { load(it) }
            return true
        }
    }

    /** A main-frame load that answered with a proxy's error page: shown as the network's failure. */
    private var failing = false

    /** The main frame's load failed; its error page's finish is not a page to judge. */
    private var erred = false

    /** This load already fell back to the kept page once. */
    private var keptTried = false

    /** D743: the page failed to load: the last screen the WebView kept, once; else Ducter's own can't-reach screen. */
    private fun fellOver(offline: Boolean) {
        if (phase == "unreachable") return
        val u = loaded
        if (u != null && NativeFeel.next(keptTried, cacheFirst, offline || failing) == NativeFeel.Next.KEPT_PAGE) {
            keptTried = true
            failing = false
            android.util.Log.w("ducter", "loading the kept page")
            web.post {
                web.stopLoading()
                web.settings.cacheMode = WebSettings.LOAD_CACHE_ONLY
                web.loadUrl(u)
            }
            return
        }
        unreachable()
    }

    private fun reveal() {
        if (phase == "unreachable" || phase == "ready") return
        if (failing) return fellOver(offline = true)
        run {
            phase = "ready"
            pushInsets()
            pushFold()
            web.animate().alpha(1f).setDuration(250).start()
            setOverlay(null)
            Notify.askOnce(this@MainActivity, store)
            // The page says hello with its language first; a page from before the Android app
            // never does, so the update check goes ahead without it a moment later.
            root.postDelayed({ quietCheck() }, 3000)
        }
    }

    private fun isOurs(u: Uri): Boolean {
        val b = store.base?.let { Uri.parse(it) } ?: return false
        return u.scheme == b.scheme && u.host == b.host && u.port == b.port
    }

    /**
     * D384: everything that isn't this Ducter opens on the phone, never in a view inside the app:
     * Android hands a verified app link (github.com, a doc) to its own app when the person has it,
     * else to their default browser, both where they are signed in. A PR, a preview, a doc.
     */
    private fun openOutside(u: Uri) {
        try {
            startActivity(Intent(Intent.ACTION_VIEW, u).addCategory(Intent.CATEGORY_BROWSABLE))
        } catch (_: ActivityNotFoundException) {}
    }

    /**
     * D209: the page opens from the WebView's cache when it has one (its code and styles are named
     * by content, so they come from the cache too) and paints the last screen it kept; once caught
     * up it asks the home for the page again and loads a newer one (app.ts checkBuild). The cache
     * goes back to normal once the page has loaded. A home it can't reach says so ("reach").
     */
    private fun load(url: String, fresh: Boolean = false) {
        if (url == loaded) return
        loaded = url
        phase = "loading"
        reached = false
        web.alpha = 0f
        setOverlay(loadingView(this))
        bridge()
        cacheFirst = !fresh && store.pageNamed
        keptTried = false
        failing = false
        erred = false
        web.settings.cacheMode = if (cacheFirst) WebSettings.LOAD_CACHE_ELSE_NETWORK else WebSettings.LOAD_DEFAULT
        web.loadUrl(url)
    }

    /** The page in this load came from the cache first (D209). */
    private var cacheFirst = false

    private fun retry() {
        val u = loaded
        loaded = null
        u?.let { load(it, fresh = true) }
    }

    /** The page has heard from its home since it loaded. */
    private var reached = false

    // MARK: D293, the best of the home's ways

    private var keeper: Keeper? = null
    private var looking = false

    /** Asks base to prove it is the home with the pinned key (off the main thread). */
    private fun proves(base: String, pinned: String): Boolean = try {
        val nonce = Reach.nonce()
        val c = java.net.URL("${base.trimEnd('/')}/.well-known/ducter-home?n=$nonce").openConnection() as java.net.HttpURLConnection
        c.connectTimeout = 4000
        c.readTimeout = 4000
        try {
            if (c.responseCode != 200) false
            else {
                val j = JSONObject(c.inputStream.bufferedReader().readText())
                Reach.check(j.optString("key"), j.optString("sig"), nonce, pinned)
            }
        } finally {
            c.disconnect()
        }
    } catch (_: Exception) {
        false
    }

    /**
     * On coming to the front and when the way in use can't be reached (up: moving to a better way is
     * fine, the page reloads anyway), and every 30 s while open (only leaving a way that stopped
     * answering). Needs Android 13 (Ed25519); before it the app stays on its one address.
     */
    private fun lookForBetterWay(up: Boolean) {
        val pinned = store.fp ?: return
        val base = store.base ?: return
        val ways = store.ways
        if (ways.size < 2 || looking || Build.VERSION.SDK_INT < 33) return
        looking = true
        lifecycleScope.launch {
            val k = keeper ?: Keeper { proves(it, pinned) }.also { keeper = it }
            val next = kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) { k.tick(ways, base.trimEnd('/'), up) }
            looking = false
            if (next != null && !next.trimEnd('/').equals(base.trimEnd('/'), ignoreCase = true)) {
                loaded = null
                load(store.follow(next))
            }
        }
    }

    private val lookEvery = object : Runnable {
        override fun run() {
            lookForBetterWay(up = false)
            web.postDelayed(this, 30_000)
        }
    }

    override fun onPause() {
        super.onPause()
        web.removeCallbacks(lookEvery)
    }

    override fun onDestroy() {
        // D305: the recognizer and the voice go with the window.
        if (::voice.isInitialized) voice.release()
        super.onDestroy()
    }

    private fun unreachable() {
        lookForBetterWay(up = true)
        phase = "unreachable"
        web.alpha = 0f
        val host = store.base?.let { Uri.parse(it).host } ?: ""
        setOverlay(unreachableView(this, host, retry = ::retry, other = ::forget))
    }

    /** Back to the connect screen (another Ducter, or this one was unreachable). */
    private fun forget() {
        store.forget()
        token = null
        showHomeLine(null)
        loaded = null
        web.stopLoading()
        web.loadUrl("about:blank")
        web.clearHistory()
        showConnect()
    }

    private fun showConnect() {
        val v = ConnectView(this, scan = {
            scanner.launch(ScanOptions().setDesiredBarcodeFormats(ScanOptions.QR_CODE).setBeepEnabled(false).setOrientationLocked(false).setPrompt(""))
        }, connect = { t -> connect = null; load(store.connect(t)) })
        connect = v
        setOverlay(v)
    }

    private fun setOverlay(v: View?) {
        overlay?.let { root.removeView(it) }
        overlay = v
        if (v != null) {
            root.addView(v, 1, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
            relayout()
        }
    }

    /** Debug builds: `adb shell am start -n <id>/…MainActivity --es pairLink '<link>'` (and `--es open 'app#onhand'`). */
    private fun debugEntry(i: Intent?): String? {
        if (!BuildConfig.DEBUG || i == null) return null
        i.getStringExtra("pairLink")?.let { PairTarget.parse(it) }?.let { return store.connect(it) }
        val b = store.base ?: return null
        return i.getStringExtra("open")?.let { b + it }
    }

    // MARK: the bridge (window.ducterNative + window.ducterBridge, as on iOS)

    /**
     * Only this Ducter's own page may talk to the app: the listener and the script that defines
     * window.ducterNative are both limited to its origin, and set again when the Ducter changes.
     */
    private fun bridge() {
        val origin = store.base?.let { PairTarget.origin(it) } ?: return
        if (origin == bridgeFor) return
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) return
        if (bridgeFor != null) WebViewCompat.removeWebMessageListener(web, "ducterAndroid")
        docStart?.remove()
        bridgeFor = origin
        WebViewCompat.addWebMessageListener(web, "ducterAndroid", setOf(origin)) { _, msg, _, isMain, reply -> if (isMain) onMessage(msg, reply) }
        if (WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
            docStart = WebViewCompat.addDocumentStartJavaScript(web, shim(), setOf(origin))
        }
    }

    private fun shim(): String {
        val info = JSONObject().put("platform", "android").put("version", Versions.bare(BuildConfig.VERSION_NAME)).put("appId", packageName).put("voice", 1)
        // #395: the main frame only. A frame inside the page (a page the file viewer shows, sandboxed
        // with an opaque origin) matches no origin rule, so neither this nor ducterAndroid reaches it
        // (Chromium's OriginMatcher matches an opaque origin's empty URL to nothing); should one ever
        // match, it gets no bridge here and its messages are dropped (isMain below).
        return """(()=>{if(window.top!==window){try{delete window.ducterAndroid}catch(e){}return;}const b=window.ducterAndroid;if(!b||window.ducterBridge)return;const p=new Map();let n=0;
b.onmessage=(e)=>{try{const d=JSON.parse(e.data);const f=p.get(d.id);if(!f)return;p.delete(d.id);d.error?f[1](new Error(d.error)):f[0](d.r)}catch{}};
window.ducterBridge=Object.freeze({postMessage:(m)=>new Promise((res,rej)=>{const id=++n;p.set(id,[res,rej]);b.postMessage(JSON.stringify({id,m}))})});
window.ducterNative=Object.freeze($info);})();"""
    }

    private fun onMessage(msg: WebMessageCompat, reply: JavaScriptReplyProxy) {
        val o = try { JSONObject(msg.data ?: return) } catch (_: Exception) { return }
        val id = o.optInt("id")
        val m = o.optJSONObject("m") ?: return
        fun answer(r: Any?) = reply.postMessage(JSONObject().put("id", id).put("r", r ?: JSONObject.NULL).toString())
        when (m.optString("t")) {
            "hello" -> {
                m.optString("locale").takeIf { it == "zh" || it == "en" }?.let { store.locale = it }
                m.optString("personaName").takeIf { it.isNotEmpty() }?.let { store.personaName = it }
                token = m.optString("token").takeIf { it.isNotEmpty() }
                // D293: what a page at another of the home's addresses needs to be this same device.
                token?.let { store.deviceToken = it }
                m.optString("deviceId").takeIf { it.isNotEmpty() }?.let { store.deviceId = it }
                m.optString("name").takeIf { it.isNotEmpty() }?.let { store.deviceName = it }
                // D255: the lent phone's own link and its recording uploads speak as this device (memory only).
                token?.let { Handset.token = it }
                // D331: the phone's own link to the home, while Android's switch for Ducter is on (lent or not).
                HandsetLinkService.standby(this)
                helloed = true
                pushInsets()
                pushFold()
                render(Updater.state.value)
                quietCheck()
                homeCheck()
                answer(JSONObject().put("ok", true))
            }
            "haptic" -> {
                web.performHapticFeedback(
                    when (m.optString("kind")) {
                        "success" -> HapticFeedbackConstants.CONFIRM
                        "warning" -> HapticFeedbackConstants.REJECT
                        else -> HapticFeedbackConstants.CLOCK_TICK
                    },
                )
                answer(null)
            }
            // Notifications from the home are not in this version (research/51 §5, D181 (4)): the
            // page says so in its own words ("notify.android.later"). The app's own (D246) is the
            // loan's, in Notify.kt.
            "push.state", "push.enable" -> answer(JSONObject().put("state", "unsupported"))
            "push.disable" -> answer(JSONObject())
            // D306: a followed task or a live call in the notification shade, kept true by the page.
            "glance.shown" -> answer(JSONObject().put("on", true).put("shown", org.json.JSONArray(Glance.shown().map { (k, i) -> JSONObject().put("kind", k).put("id", i) })))
            "glance.start", "glance.update" -> {
                Notify.askOnceForGlance(this, store)
                val ok = Glance.show(this, m.optString("kind"), m.optString("id"), m.optString("title").takeIf { it.isNotEmpty() }, m.optString("phase"), m.optLong("since", System.currentTimeMillis() / 1000))
                answer(JSONObject().put("ok", ok))
            }
            "glance.end" -> { Glance.hide(this, m.optString("kind"), m.optString("id")); answer(null) }
            // #302: the home's active look (both papers), or none for Pebble: kept for the next open, worn now.
            "look" -> {
                store.look = Look.from(m.optString("light").takeIf { it.isNotEmpty() }, m.optString("dark").takeIf { it.isNotEmpty() })
                applyPaper()
                answer(null)
            }
            // D758: the page's paper setting (forced light/dark, or the phone's): the bars and the
            // ground follow it at once, and it is kept for the next open's first frame.
            "paper" -> {
                store.lookPaper = NativeFeel.paperMode(m.optString("paper"))
                applyPaper()
                answer(null)
            }
            "update.check" -> { checkNow(); answer(null) }
            // D293: the home's ways and key; the fingerprint is kept from the first one (or the link).
            "ways" -> {
                val a = m.optJSONArray("ways")
                if (a != null) store.ways = (0 until a.length()).mapNotNull { i -> a.optJSONObject(i)?.let { o -> o.optString("url").takeIf { it.isNotEmpty() }?.let { Way(o.optString("kind"), it, o.optBoolean("primary")) } } }
                if (store.fp == null) m.optString("fp").takeIf { it.isNotEmpty() }?.let { store.fp = it }
                answer(null)
            }
            // D293: the page opened at another of the home's addresses has empty storage.
            "device" -> {
                val tok = store.deviceToken
                val id = store.deviceId
                answer(if (tok != null && id != null) JSONObject().put("token", tok).put("deviceId", id).put("name", store.deviceName ?: "").put("personaName", store.personaName) else JSONObject())
            }
            "log" -> answer(null)
            // #395: a link clicked in a page the file viewer shows (a sandboxed frame with an opaque
            // origin, which this bridge never reaches: the page asked this page, which checked it).
            // On the phone, never inside the app. Web and mail only.
            "open" -> {
                val s = m.optString("url")
                val u = if (s.length in 1..2048) Uri.parse(s) else null
                val ok = u != null && u.scheme?.lowercase() in setOf("http", "https", "mailto") && !isOurs(u)
                if (ok) openOutside(u!!)
                answer(JSONObject().put("ok", ok))
            }
            // D238: 用这台手机 / Use this phone. What the app can do, the guide's settings pages,
            // and one call from the home (relayed by the page), answered when it is done.
            "handset.state" -> answer(Handset.state(this))
            "handset.settings" -> answer(JSONObject().put("ok", Handset.openSettings(this, m.optString("step"))))
            "handset.call" -> Handset.call(this, m.optString("m"), m.optJSONObject("a") ?: JSONObject()) { r ->
                // While a task holds this phone, the page (and its socket) must keep running
                // with Ducter in the background: its renderer stays important (research/74 §4).
                if (Build.VERSION.SDK_INT >= 26) web.setRendererPriorityPolicy(if (Handset.session != null) WebView.RENDERER_PRIORITY_IMPORTANT else WebView.RENDERER_PRIORITY_BOUND, Handset.session == null)
                answer(r)
            }
            // D278: 你来打 / You call: dial a call sheet's number (tapped here, or relayed from another
            // window by the page), and keep the sheet in a notification during the call.
            "phone.dial" -> dial(m) { how, error -> answer(JSONObject().put("ok", how != null).apply { how?.let { put("how", it) }; error?.let { put("error", it) } }) }
            // D209: a page opened from the cache whose home never answered: the can't-reach screen.
            "reach" -> {
                if (m.optBoolean("ok", true)) reached = true
                else if (!reached && phase == "ready") unreachable()
                answer(null)
            }
            "voice.can", "voice.start", "voice.stop", "voice.cancel", "voice.settings", "speak", "speak.stop" -> voice.handle(m) { answer(it) }
            else -> reply.postMessage(JSONObject().put("id", id).put("error", "unknown").toString())
        }
    }

    // MARK: D278, a call sheet's dial

    /**
     * Rings at once with the Phone permission; the first time, Android asks (only while Ducter is in
     * front); refused, the dialer opens with the number filled; behind another screen without it, a
     * notification to tap. Answers how (rang · dialer · note) or why not.
     */
    private fun dial(m: JSONObject, done: (String?, String?) -> Unit) {
        val s = Dial.Sheet.from(m) ?: return done(null, "not a full number")
        val front = lifecycle.currentState.isAtLeast(Lifecycle.State.RESUMED)
        fun go(granted: Boolean) {
            when {
                granted && Dial.place(this, s.to) -> { Dial.show(this, s, false); done("rang", null) }
                front && Dial.dialer(this, s.to) -> { Dial.show(this, s, false); done("dialer", null) }
                Dial.show(this, s, true) -> done("note", null)
                else -> done(null, "Android didn't let Ducter dial or show the sheet")
            }
            Handset.changed(this)
        }
        when (Dial.state(this)) {
            null -> done(null, "this device can't make phone calls")
            "granted" -> go(true)
            "ask" -> if (front) {
                store.dialAsked = true
                callAsked = { ok -> go(ok) }
                callAsk.launch(android.Manifest.permission.CALL_PHONE)
            } else go(false)
            else -> go(false)
        }
    }

    // MARK: insets: the bars, the cutout and the keyboard

    /**
     * The page draws edge to edge and keeps itself clear of the bars with its --safe-* variables;
     * the app sets them, because a WebView's env(safe-area-inset-*) can't be relied on across
     * Android versions (research/51 §6). The keyboard shrinks the web view (the page's viewport
     * says interactive-widget=resizes-content), so the composer stays above it.
     */
    private fun watchInsets() {
        ViewCompat.setOnApplyWindowInsetsListener(root) { _, wi ->
            val bars = wi.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            val ime = wi.getInsets(WindowInsetsCompat.Type.ime())
            val d = resources.displayMetrics.density
            val bottom = if (ime.bottom > 0) 0 else bars.bottom
            insets = intArrayOf((bars.top / d).toInt(), (bars.right / d).toInt(), (bottom / d).toInt(), (bars.left / d).toInt())
            (web.layoutParams as FrameLayout.LayoutParams).bottomMargin = ime.bottom
            web.requestLayout()
            card.setPadding(bars.left + Pebble.dp(this, 12), 0, bars.right + Pebble.dp(this, 12), maxOf(bars.bottom, ime.bottom) + Pebble.dp(this, 12))
            homeCard.setPadding(card.paddingLeft, 0, card.paddingRight, card.paddingBottom)
            applyOverlayInsets(bars.top, bars.bottom, bars.left, bars.right)
            pushInsets()
            web.post { pushFold() }
            wi
        }
    }

    private var lastBars = IntArray(4)
    private fun applyOverlayInsets(top: Int = lastBars[0], bottom: Int = lastBars[1], left: Int = lastBars[2], right: Int = lastBars[3]) {
        lastBars = intArrayOf(top, bottom, left, right)
        // On a book, the app's own screens keep to one side of the fold (D182): connecting and
        // can't-reach in the half before it; the connect screen spreads over both (ConnectView.book).
        val b = bookPx
        val extra = if (b != null && overlay !is ConnectView) root.width - b.first else 0
        overlay?.setPadding(left, top, maxOf(right, extra), bottom)
    }

    /** Places the app's own screens and the update card by the fold (D182). */
    private fun relayout() {
        val b = bookPx
        (overlay as? ConnectView)?.book(b)
        applyOverlayInsets()
        val lp = card.layoutParams as FrameLayout.LayoutParams
        // The update card stands in the half past the fold, where On hand is, never across it.
        if (b != null) {
            lp.width = root.width - b.second
            lp.gravity = Gravity.BOTTOM or Gravity.END
        } else {
            lp.width = MATCH_PARENT
            lp.gravity = Gravity.BOTTOM
        }
        card.layoutParams = lp
        val hl = homeCard.layoutParams as FrameLayout.LayoutParams
        hl.width = lp.width
        hl.gravity = lp.gravity
        homeCard.layoutParams = hl
    }

    private fun pushInsets() {
        val (t, r, b, l) = insets.toList()
        js("(()=>{const e=document.documentElement;if(!e)return;const s=e.style;s.setProperty('--safe-top','${t}px');s.setProperty('--safe-right','${r}px');s.setProperty('--safe-bottom','${b}px');s.setProperty('--safe-left','${l}px')})()")
    }

    // MARK: the fold (D182)

    /** The fold Android reports for this window right now (none folded, or on a screen without one). */
    private var feature: FoldingFeature? = null

    /**
     * The fold is read against the web view as it is laid out *now*, both when Android reports a
     * posture and whenever the web view's size or place changes. Unfolding reports the inner
     * screen's fold before the web view has grown from the cover screen's width; read only then,
     * the fold seemed to lie past the page's right edge, came out as none, and the page stayed one
     * column on an open book until the next posture change (the author's Pixel Fold, 0.0.48).
     */
    private fun watchFold() {
        web.addOnLayoutChangeListener { _, l, t, r, b, ol, ot, or, ob ->
            if (l != ol || t != ot || r != or || b != ob) readFold()
        }
        lifecycleScope.launch {
            repeatOnLifecycle(Lifecycle.State.STARTED) {
                WindowInfoTracker.getOrCreate(this@MainActivity).windowLayoutInfo(this@MainActivity).collect { info ->
                    feature = info.displayFeatures.filterIsInstance<FoldingFeature>().firstOrNull()
                    // D317: a fold seen once makes this a foldable from now on (the page's next hello says so).
                    if (feature != null && !store.sawFold) store.sawFold = true
                    readFold(always = true)
                }
            }
        }
    }

    private fun readFold(always: Boolean = false) {
        val was = fold to bookPx
        val ff = feature
        val d = resources.displayMetrics.density
        if (ff == null || web.width <= 0 || web.height <= 0) {
            fold = null
            bookPx = null
        } else {
            val loc = IntArray(2).also { web.getLocationInWindow(it) }
            val b = ff.bounds
            val vertical = ff.orientation == FoldingFeature.Orientation.VERTICAL
            bookPx = if (vertical && b.left / d >= 320 && (root.width - b.right) / d >= 320) b.left to b.right else null
            fold = Fold.of(
                bounds = intArrayOf(b.left, b.top, b.right, b.bottom),
                vertical = vertical,
                halfOpened = ff.state == FoldingFeature.State.HALF_OPENED,
                separating = Foldable.separating(ff.isSeparating, ff.occlusionType == FoldingFeature.OcclusionType.FULL),
                occluding = ff.occlusionType == FoldingFeature.OcclusionType.FULL,
                web = intArrayOf(loc[0], loc[1], web.width, web.height),
                density = d,
            )
        }
        if (!always && was == (fold to bookPx)) return
        relayout()
        pushFold()
    }

    /** window.ducterFold (null: no fold across the page) and a `ducterfold` event; apps/web/src/fold.ts. */
    private fun pushFold() {
        js("window.ducterFold=${fold?.json() ?: "null"};dispatchEvent(new Event('ducterfold'))")
    }

    private fun js(s: String) {
        if (loaded == null) return
        web.evaluateJavascript(s, null)
    }

    // MARK: the home older than this app (D200)

    /**
     * Asks the home its version (GET /api/me with the page's device token) and shows the line when
     * it is older than this app. Quiet on any failure: a home that can't answer is the can't-reach
     * screen's business, not this line's.
     */
    private var homeBusy = false
    private fun homeCheck() {
        val base = store.base ?: return
        if (homeBusy) return
        homeBusy = true
        val app = Versions.bare(BuildConfig.VERSION_NAME)
        val tok = token
        lifecycleScope.launch {
            try {
                val answer = kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) {
                    try {
                        val c = java.net.URL(java.net.URL(base), "api/me").openConnection() as java.net.HttpURLConnection
                        c.connectTimeout = 10_000
                        c.readTimeout = 10_000
                        if (tok != null) c.setRequestProperty("Authorization", "Bearer $tok")
                        try {
                            if (c.responseCode != 200) null else JSONObject(c.inputStream.bufferedReader().readText())
                        } finally { c.disconnect() }
                    } catch (_: Exception) { null }
                } ?: return@launch
                if (!answer.has("personaName") || store.base != base) return@launch
                val home = answer.optString("version").takeIf { it.isNotEmpty() }
                if (!HomeVersion.shouldShow(app, home, base, store.homeOlderDismissed)) return@launch showHomeLine(null)
                val host = Uri.parse(base).host ?: base
                showHomeLine(HomeVersion.key(base, home, app), if (home != null) str(R.string.home_older, host, home) else str(R.string.home_older_unknown, host))
            } finally {
                homeBusy = false
            }
        }
    }

    private fun showHomeLine(key: String?, text: String = "") {
        val c = homeCard
        if (key == null) {
            homeLine = null
            c.visibility = View.GONE
            return
        }
        c.line(text, str(R.string.home_older_go), str(R.string.home_older_dismiss))
        c.go.setOnClickListener {
            // The page's Settings › Your devices, where the home's own card updates it. A hash the
            // page has understood since Settings was one place (D150), so an older page goes too.
            showHomeLine(null)
            val b = store.base ?: return@setOnClickListener
            js("location.assign(${JSONObject.quote(b + "app#settings=devices")})")
        }
        c.later.setOnClickListener {
            store.homeOlderDismissed = homeLine
            showHomeLine(null)
        }
        val fresh = homeLine != key
        homeLine = key
        // The app's own update speaks first; this line waits behind it.
        if (card.visibility == View.VISIBLE) { c.visibility = View.GONE; return }
        if (c.visibility != View.VISIBLE || fresh) {
            c.visibility = View.VISIBLE
            c.translationY = Pebble.dp(this, 40).toFloat()
            c.alpha = 0f
            c.animate().translationY(0f).alpha(1f).setDuration(220).start()
        }
    }

    // MARK: updates (D181)

    private fun quietCheck() {
        val now = System.currentTimeMillis()
        // D342: a version offered and not yet installed (a download that failed, the app closed
        // mid-way) is asked about again at once on opening, not an hour after the check that found it.
        val waiting = UpdatePace.waiting(store.offered, Updater.current(this), store.laterVersion, store.laterAt, now)
        if (!UpdatePace.due(now, store.lastCheck, !Updater.heardThisRun, waiting)) return
        val s = Updater.state.value
        if (!UpdatePace.free(s, now, Updater.changedAt)) return
        if (!quietBusy.compareAndSet(false, true)) return
        // A step silent for minutes is stuck: start over, so the offer can come back.
        if (UpdatePace.busy(s)) Updater.startOver()
        // Quiet: only a newer version that wasn't put off is shown; nothing else says a word.
        lifecycleScope.launch {
            try {
                Updater.check(this@MainActivity, store, quiet = true)
            } finally {
                quietBusy.set(false)
            }
        }
    }

    private var asked = false
    private fun checkNow() {
        asked = true
        // A download or install still moving: its card is the answer (D342); a stuck one starts over.
        val s = Updater.state.value
        if (UpdatePace.busy(s) && s !is UpdateState.Checking && !UpdatePace.free(s, System.currentTimeMillis(), Updater.changedAt)) return render(s)
        lifecycleScope.launch { Updater.check(this@MainActivity, store) }
    }

    private fun watchUpdates() {
        lifecycleScope.launch {
            repeatOnLifecycle(Lifecycle.State.STARTED) {
                Updater.state.collect { render(it) }
            }
        }
    }

    private fun lines(r: Release): List<String> = r.notes[store.locale] ?: emptyList()

    /** The card speaks the page's language (its hello says which), else the phone's. */
    private var words: Pair<String, android.content.res.Resources>? = null
    private fun str(id: Int, vararg a: Any): String {
        val l = store.locale
        val r = words?.takeIf { it.first == l }?.second ?: createConfigurationContext(
            android.content.res.Configuration(resources.configuration).apply { setLocale(java.util.Locale.forLanguageTag(l)) },
        ).resources.also { words = l to it }
        return r.getString(id, *a)
    }

    private fun render(s: UpdateState) {
        val c = card
        fun hide() {
            c.visibility = View.GONE
            if (homeLine != null && homeCard.visibility != View.VISIBLE) homeCard.visibility = View.VISIBLE
        }
        c.later.setOnClickListener {
            (Updater.state.value as? UpdateState.Available)?.r?.let { store.laterVersion = it.version; store.laterAt = System.currentTimeMillis() }
            asked = false
            Updater.set(UpdateState.Idle)
        }
        when (s) {
            UpdateState.Idle -> hide()
            UpdateState.Checking -> if (asked) c.show(str(R.string.update_checking), emptyList(), null, null, null) else hide()
            UpdateState.Current -> {
                if (!asked) return hide()
                c.show(str(R.string.update_current), emptyList(), Versions.bare(BuildConfig.VERSION_NAME), null, null)
                c.postDelayed({ if (Updater.state.value == UpdateState.Current) { asked = false; Updater.set(UpdateState.Idle) } }, 2500)
            }
            is UpdateState.Available -> {
                c.show(str(R.string.update_available, s.r.version), lines(s.r), null, str(R.string.update_button), str(R.string.update_later))
                c.go.setOnClickListener { lifecycleScope.launch { Updater.download(this@MainActivity, s.r) } }
                // D344: the whole of that version's notes on the website; read here, the partner won't say them today.
                c.whatChanged(str(R.string.update_notes)) {
                    openOutside(Uri.parse(Changelog.url(s.r.version)))
                    js(Changelog.seenJs(s.r.version))
                }
            }
            is UpdateState.Downloading -> c.show(str(R.string.update_available, s.r.version), lines(s.r), str(R.string.update_downloading, s.r.version, s.pct), null, null)
            is UpdateState.Verifying -> c.show(str(R.string.update_available, s.r.version), lines(s.r), str(R.string.update_verifying, s.r.version), null, null)
            is UpdateState.Installing -> c.show(str(R.string.update_available, s.r.version), lines(s.r), str(R.string.update_installing, s.r.version), null, null)
            is UpdateState.NeedsPermission -> {
                c.show(str(R.string.update_available, s.r.version), emptyList(), str(R.string.update_allow), str(R.string.update_allow_go), str(R.string.update_later))
                c.go.setOnClickListener {
                    startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:$packageName")))
                }
            }
            is UpdateState.Done -> {
                c.show(str(R.string.update_done, s.version), emptyList(), null, null, null)
                c.postDelayed({ if (Updater.state.value == s) Updater.set(UpdateState.Idle) }, 3000)
            }
            is UpdateState.Failed -> {
                if (s.r == null && !asked) return hide()
                val why = str(
                    when (s.why) {
                        Why.NETWORK -> R.string.update_why_network
                        Why.CHECKSUM -> R.string.update_why_checksum
                        Why.NO_ASSET -> R.string.update_why_no_asset
                        Why.SIGNATURE -> R.string.update_why_signature
                        Why.INSTALL -> R.string.update_failed
                    },
                )
                // D342: which version it was, why in plain words, 再试一次, and the browser instead.
                val title = if (s.r != null) str(R.string.update_failed_v, s.r.version) else str(R.string.update_failed)
                val reason = if (s.r != null && s.why == Why.NETWORK) str(R.string.update_why_download) else why
                c.show(title, emptyList(), reason, str(R.string.retry), str(R.string.update_later))
                c.alt(if (UpdatePace.browserHelps(s.why)) str(R.string.update_in_browser) else null)
                c.go.setOnClickListener { if (s.r != null) lifecycleScope.launch { Updater.download(this@MainActivity, s.r) } else checkNow() }
                c.altButton.setOnClickListener { openOutside(Uri.parse(UpdatePace.BROWSER_URL)) }
                // Not a "Later" on the version: closing a failure puts nothing off, so it is offered again (D342).
                c.later.setOnClickListener { asked = false; Updater.set(UpdateState.Idle) }
            }
        }
        if (s !is UpdateState.Idle && c.visibility != View.VISIBLE && (s !is UpdateState.Checking || asked)) {
            homeCard.visibility = View.GONE
            c.visibility = View.VISIBLE
            c.translationY = Pebble.dp(this, 40).toFloat()
            c.alpha = 0f
            c.animate().translationY(0f).alpha(1f).setDuration(220).start()
        }
    }

    companion object {
        const val ACTION_CHECK_UPDATE = "co.nowledge.ducter.CHECK_UPDATE"
    }
}
