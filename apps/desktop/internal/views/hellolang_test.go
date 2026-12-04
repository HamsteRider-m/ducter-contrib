package views

import (
	"image"
	"image/draw"
	"image/png"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
	"github.com/wey-gu/ducter/apps/desktop/internal/store"
	"github.com/wey-gu/ducter/apps/desktop/internal/theme"
)

// D-PENDING (the hello in the viewer's language): the home writes its own words once, with a
// rendering per language; the Mac shows its interface's, whatever language the app that opened
// the home first had, and the D824 moment strips that language's blind sentence.
func TestShownAIByInterface(t *testing.T) {
	msg := &protocol.AIMsg{
		Text:  "Good evening, I'm Ducter. One thing first: I have nothing to think with yet.",
		First: &protocol.FirstWords{Starts: []protocol.FirstStart{{ID: "everyday:0", From: "everyday", Words: "Check the weather"}}, BlindLine: "One thing first: I have nothing to think with yet."},
		InLang: map[string]protocol.SaidIn{
			"en": {Text: "Good evening, I'm Ducter. One thing first: I have nothing to think with yet.", Starts: []protocol.FirstStart{{ID: "everyday:0", From: "everyday", Words: "Check the weather"}}, BlindLine: "One thing first: I have nothing to think with yet."},
			"zh": {Text: "晚上好，我是 Ducter。不过我现在还没有能用来思考的 AI。", Starts: []protocol.FirstStart{{ID: "everyday:0", From: "everyday", Words: "查天气"}}, BlindLine: "不过我现在还没有能用来思考的 AI。"},
		},
	}
	zh := New(&store.Store{}, theme.Pebble(), i18n.New(i18n.ZH))
	en := New(&store.Store{}, theme.Pebble(), i18n.New(i18n.EN))
	if got := zh.shownAI(msg); !strings.HasPrefix(got.Text, "晚上好") || got.First.Starts[0].Words != "查天气" {
		t.Fatalf("zh: %q %q", got.Text, got.First.Starts[0].Words)
	}
	if got := en.shownAI(msg); !strings.HasPrefix(got.Text, "Good evening") {
		t.Fatalf("en: %q", got.Text)
	}
	if msg.Text != "Good evening, I'm Ducter. One thing first: I have nothing to think with yet." || msg.First.Starts[0].Words != "Check the weather" {
		t.Fatal("the message itself changed")
	}
	// The D824 moment: once the home can think, the zh hello drops the zh blind sentence.
	zh.S.First = &protocol.FirstScreen{}
	got := zh.shownAI(msg)
	if w := zh.helloText(got.Text, got.First); w != "晚上好，我是 Ducter。" {
		t.Fatalf("zh able: %q", w)
	}
	// A message the model wrote has no renderings: unchanged.
	said := &protocol.AIMsg{Text: "好的"}
	if zh.shownAI(said) != said {
		t.Fatal("the model's words were touched")
	}
	// A language without a table reads English; zh-TW reads zh.
	if got := msg.ShownIn("ko"); !strings.HasPrefix(got.Text, "Good evening") {
		t.Fatalf("ko: %q", got.Text)
	}
	if got := msg.ShownIn("zh-TW"); !strings.HasPrefix(got.Text, "晚上好") {
		t.Fatalf("zh-TW: %q", got.Text)
	}
}

// The Mac on a real scratch home whose hello an app of the other language said first
// (apps/web/shot-hello-lang.ts runs it at each step):
//
//	DUCTER_SHOTS=1 DUCTER_HELLO_LANG_URL=ws://127.0.0.1:7961/ws DUCTER_HELLO_LANG_STEP=01-hello \
//	  DUCTER_HELLO_LANG_DIR=<dir> go test ./internal/views -run HelloLangMacLive -v
func TestHelloLangMacLive(t *testing.T) {
	url := os.Getenv("DUCTER_HELLO_LANG_URL")
	if url == "" || os.Getenv("DUCTER_SHOTS") == "" {
		t.Skip("DUCTER_HELLO_LANG_URL / DUCTER_SHOTS not set")
	}
	dir := os.Getenv("DUCTER_HELLO_LANG_DIR")
	if dir == "" {
		dir = filepath.Join("..", "..", "..", "..", ".shots", "hello-lang", "mac")
	}
	if err := os.MkdirAll(dir, 0o755); err != nil {
		t.Fatal(err)
	}
	step := os.Getenv("DUCTER_HELLO_LANG_STEP")
	if step == "" {
		step = "01-hello"
	}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		h := newLive(t, url, lang)
		h.wait = 30 * time.Second
		h.until("the first screen and the hello", func() bool {
			if h.app.S.First == nil {
				return false
			}
			for _, e := range h.app.S.Channel {
				if e.AI != nil && e.AI.First != nil {
					return true
				}
			}
			return false
		})
		var hello *protocol.AIMsg
		var canThink *protocol.AIMsg
		for _, e := range h.app.S.Channel {
			if e.AI != nil && e.AI.First != nil && hello == nil {
				hello = h.app.shownAI(e.AI)
			}
			if e.AI != nil && e.AI.CanThink {
				canThink = h.app.shownAI(e.AI)
			}
		}
		zh := lang == i18n.ZH
		if strings.HasPrefix(hello.Text, "Good") || strings.HasPrefix(hello.Text, "Hi") || strings.HasPrefix(hello.Text, "Up late") {
			if zh {
				t.Errorf("zh app shows an English hello: %q", hello.Text)
			}
		} else if !zh {
			t.Errorf("en app shows a non-English hello: %q", hello.Text)
		}
		if canThink != nil && strings.Contains(canThink.Text, "I can think now") == zh {
			t.Errorf("%s app's canThink line: %q", lang, canThink.Text)
		}
		for _, w := range []int{1180, 390} {
			h.tt.SetSize(w, 820)
			h.tt.SetScale(2)
			h.settle(1500 * time.Millisecond)
			h.tt.Advance(time.Second)
			h.tt.Frame()
			name := step + "-" + string(lang) + "-" + itoa(int64(w))
			img := h.tt.Image()
			saveHelloPNG(t, filepath.Join(dir, name+".png"), img)
			// Tight crops: the hello, and the canThink line when it was said.
			for tag, m := range map[string]*protocol.AIMsg{"hello": hello, "canthink": canThink} {
				if m == nil {
					continue
				}
				head := []rune(strings.TrimSpace(m.Text))
				if len(head) > 6 {
					head = head[:6]
				}
				for _, s := range h.tt.Texts() {
					if !strings.HasPrefix(s, string(head)) {
						continue
					}
					if r, ok := h.tt.Find(s); ok {
						saveHelloPNG(t, filepath.Join(dir, "crop-"+tag+"-"+name+".png"), cropLabel(img, r, 2))
					}
					break
				}
			}
		}
	}
}

func saveHelloPNG(t *testing.T, path string, img image.Image) {
	t.Helper()
	f, err := os.Create(path)
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	if err := png.Encode(f, img); err != nil {
		t.Fatal(err)
	}
}

// cropLabel is the label's rectangle with a margin, in the image's pixels.
func cropLabel(img *image.RGBA, r ui.Rect, scale float32) image.Image {
	pad := float32(24)
	b := image.Rect(int((r.X-pad)*scale), int((r.Y-pad)*scale), int((r.X+r.W+pad)*scale), int((r.Y+r.H+pad)*scale)).Intersect(img.Bounds())
	out := image.NewRGBA(image.Rect(0, 0, b.Dx(), b.Dy()))
	draw.Draw(out, out.Bounds(), img, b.Min, draw.Src)
	return out
}
