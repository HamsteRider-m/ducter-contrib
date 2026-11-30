package co.nowledge.ducter.android

/**
 * #302 (D262, D673): the home's active look, as far as the shell needs it: the paper behind the
 * page in light and in dark. The page hands it over on every `themes` frame ("look"); the app keeps
 * it, so the next open's root and web view are the chosen look's paper instead of Pebble's. Null
 * means Pebble (the resources' own @color/bg).
 */
data class Look(val light: Int, val dark: Int) {
    fun bg(night: Boolean) = if (night) dark else light

    /** Kept as "light,dark" in ARGB ints. */
    fun keep() = "$light,$dark"

    companion object {
        /** "#RRGGBB" (or "#RGB") to an opaque ARGB int; null for anything else. */
        fun hex(s: String?): Int? {
            val h = s?.trim()?.removePrefix("#") ?: return null
            val six = when {
                h.length == 6 -> h
                h.length == 3 -> h.map { "$it$it" }.joinToString("")
                else -> return null
            }
            return six.toLongOrNull(16)?.let { (0xFF000000L or it).toInt() }
        }

        /** The page's message: both papers, or null when either doesn't read (the app stays Pebble). */
        fun from(light: String?, dark: String?): Look? {
            val l = hex(light) ?: return null
            val d = hex(dark) ?: return null
            return Look(l, d)
        }

        fun read(kept: String?): Look? {
            val p = kept?.split(",") ?: return null
            if (p.size != 2) return null
            val l = p[0].toIntOrNull() ?: return null
            val d = p[1].toIntOrNull() ?: return null
            return Look(l, d)
        }
    }
}
