package co.nowledge.ducter.android

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

// #302: the look the page hands over, kept and read back for the next open's first frame.
class LookTest {
    @Test fun readsThePagesHex() {
        assertEquals(0xFF0E1420.toInt(), Look.hex("#0E1420"))
        assertEquals(0xFFFFFFFF.toInt(), Look.hex("#fff"))
        assertNull(Look.hex("rgb(1,2,3)"))
        assertNull(Look.hex("#12345"))
        assertNull(Look.hex(null))
    }

    @Test fun bothPapersOrPebble() {
        assertEquals(Look(0xFFF4F1EA.toInt(), 0xFF0E1420.toInt()), Look.from("#F4F1EA", "#0E1420"))
        assertNull(Look.from("#F4F1EA", ""))
        assertNull(Look.from(null, "#0E1420"))
    }

    @Test fun keptAndReadBack() {
        val l = Look(0xFFF4F1EA.toInt(), 0xFF0E1420.toInt())
        assertEquals(l, Look.read(l.keep()))
        assertEquals(0xFF0E1420.toInt(), l.bg(night = true))
        assertEquals(0xFFF4F1EA.toInt(), l.bg(night = false))
        assertNull(Look.read("garbage"))
        assertNull(Look.read(null))
    }
}
