//go:build darwin

package zhbreak

// The Mac's word segmenter: Core Foundation's string tokenizer (word boundaries, Chinese), reached
// through purego as the rest of the app reaches the system without cgo. It stands where the web
// uses Intl.Segmenter; both lean on ICU's dictionary.

import (
	"sync"
	"unicode/utf16"

	"github.com/ebitengine/purego"
)

type cfRange struct{ Loc, Len int }

const cfTokenizerUnitWordBoundary = 4

var (
	cfOnce sync.Once
	cfOK   bool
	cfMu   sync.Mutex
	locale uintptr

	cfStringCreateWithCharacters func(alloc uintptr, chars *uint16, n int) uintptr
	cfLocaleCreate               func(alloc uintptr, id uintptr) uintptr
	cfRelease                    func(uintptr)
	cfTokenizerCreate            func(alloc, str uintptr, r cfRange, options uint, locale uintptr) uintptr
	cfTokenizerNext              func(tok uintptr) uint
	cfTokenizerRange             func(tok uintptr) cfRange
)

func loadCF() bool {
	cfOnce.Do(func() {
		cf, err := purego.Dlopen("/System/Library/Frameworks/CoreFoundation.framework/CoreFoundation", purego.RTLD_LAZY|purego.RTLD_GLOBAL)
		if err != nil {
			return
		}
		purego.RegisterLibFunc(&cfStringCreateWithCharacters, cf, "CFStringCreateWithCharacters")
		purego.RegisterLibFunc(&cfLocaleCreate, cf, "CFLocaleCreate")
		purego.RegisterLibFunc(&cfRelease, cf, "CFRelease")
		purego.RegisterLibFunc(&cfTokenizerCreate, cf, "CFStringTokenizerCreate")
		purego.RegisterLibFunc(&cfTokenizerNext, cf, "CFStringTokenizerAdvanceToNextToken")
		purego.RegisterLibFunc(&cfTokenizerRange, cf, "CFStringTokenizerGetCurrentTokenRange")
		id := utf16.Encode([]rune("zh_Hans"))
		ids := cfStringCreateWithCharacters(0, &id[0], len(id))
		if ids == 0 {
			return
		}
		locale = cfLocaleCreate(0, ids)
		cfRelease(ids)
		cfOK = locale != 0
	})
	return cfOK
}

func init() {
	wordStarts = func(rs []rune) []int {
		if len(rs) == 0 || !loadCF() {
			return nil
		}
		units := utf16.Encode(rs)
		// The rune of each UTF-16 unit.
		runeAt := make([]int, len(units)+1)
		u := 0
		for k, r := range rs {
			runeAt[u] = k
			u++
			if r >= 0x10000 {
				runeAt[u] = k
				u++
			}
		}
		runeAt[len(units)] = len(rs)
		cfMu.Lock()
		defer cfMu.Unlock()
		str := cfStringCreateWithCharacters(0, &units[0], len(units))
		if str == 0 {
			return nil
		}
		defer cfRelease(str)
		tok := cfTokenizerCreate(0, str, cfRange{0, len(units)}, cfTokenizerUnitWordBoundary, locale)
		if tok == 0 {
			return nil
		}
		defer cfRelease(tok)
		out := []int{}
		for cfTokenizerNext(tok) != 0 {
			r := cfTokenizerRange(tok)
			if r.Loc > 0 && r.Loc < len(units) {
				out = append(out, runeAt[r.Loc])
			}
		}
		return out
	}
}
