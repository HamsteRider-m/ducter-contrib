package views

import (
	"fmt"
	"image/png"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/client"
	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// #364: a task's question drawn inside a living message (its own row is not
// drawn) is a reply and quote target like any of the partner's words: the
// hover pebble beside it, right-click Quote / Reply / Copy whatever its kind
// mark or pieces, and a jump to it finds the living message. The living
// message's own sentence is one too. DUCTER_364_SHOTS=<dir> writes the shots.

type living364Words struct{ ask, said, old, oldSaid, answer, done string }

var living364 = map[i18n.Lang]living364Words{
	i18n.ZH: {
		ask:     "Release notes for 0.1.144 are in RELEASE.md. Publish them as the GitHub release v0.1.144?",
		said:    "0.1.144 的发布说明写好了，在 RELEASE.md 里。要我把它发成 GitHub 上的 v0.1.144 吗？",
		old:     "Merge PR #581 (`fix-ttl`) now?",
		oldSaid: "PR #581 的 CI 全绿了，`fix-ttl` 分支要我现在合并吗？",
		answer:  "合吧",
		done:    "把 TTL 测试改成假时钟",
	},
	i18n.EN: {
		ask:     "Release notes for 0.1.144 are in RELEASE.md. Publish them as the GitHub release v0.1.144?",
		said:    "The 0.1.144 release notes are written, in RELEASE.md. Shall I publish them as the GitHub release v0.1.144?",
		old:     "Merge PR #581 (`fix-ttl`) now?",
		oldSaid: "PR #581 is green on CI. Shall I merge `fix-ttl` now?",
		answer:  "Merge it",
		done:    "Move the TTL test to a fake clock",
	},
}

func living364App(t *testing.T, lang i18n.Lang) (*App, *ui.Tester) {
	t.Helper()
	noRelayWait(t)
	w := living364[lang]
	app, _ := iaApp(t, lang)
	app.Status = client.Connected
	app.LocaleFixed = true
	now := time.Now()
	at := func(seq int64, ago time.Duration, origin protocol.Origin, kind string, body any) protocol.LogEvent {
		return protocol.NewEvent(seq, now.Add(-ago).UTC().Format(time.RFC3339Nano), "default", "channel", origin, kind, body)
	}
	notes := protocol.MediaRef{ID: "m364", Type: "text/markdown", Bytes: 2380, Name: "RELEASE.md", K: "k364"}
	later := now.Add(40 * time.Minute).UTC().Format(time.RFC3339)
	app.Receive(protocol.ServerFrame{T: "events", Events: []protocol.LogEvent{
		at(1, 30*time.Minute, protocol.OriginUser, protocol.KindUserMsg, protocol.UserMsg{Text: pick(lang, "把 TTL 的 PR 合了，再把 0.1.144 的发布说明写好发出去", "Merge the TTL PR, then write up the 0.1.144 release notes and publish them")}),
		at(2, 20*time.Minute, protocol.OriginPartner, protocol.KindDecision, protocol.Decision{DecisionID: "d_old", TaskID: "t_ttl", Question: w.old, GoLabel: pick(lang, "合并", "Merge"), DefaultOption: "hold"}),
		at(3, 20*time.Minute, protocol.OriginPartner, protocol.KindAIMsg, protocol.AIMsg{Text: w.oldSaid, DecisionID: "d_old"}),
		at(4, 18*time.Minute, protocol.OriginUser, protocol.KindDecisionResolved, protocol.DecisionResolved{DecisionID: "d_old", Option: "go", By: "user"}),
		at(5, 3*time.Minute, protocol.OriginPartner, protocol.KindDecision, protocol.Decision{DecisionID: "d_pub", TaskID: "t_rel", Question: w.ask, GoLabel: pick(lang, "发布", "Publish"), DefaultOption: "hold", DefaultAt: later, Media: []protocol.MediaRef{notes}}),
		at(6, 3*time.Minute, protocol.OriginPartner, protocol.KindAIMsg, protocol.AIMsg{Text: w.said, DecisionID: "d_pub"}),
		at(7, 2*time.Minute, protocol.OriginPartner, protocol.KindLivingMsg, protocol.LivingMsg{Items: []protocol.LivingItem{
			{TaskID: "t_ttl", Kind: "done", Title: w.done, Text: ""},
			{TaskID: "t_ttl", Kind: "decision", Title: w.done, Text: w.old, DecisionID: "d_old"},
			{TaskID: "t_rel", Kind: "decision", Title: "0.1.144", Text: w.ask, DecisionID: "d_pub"},
		}}),
	}})
	tt := ui.NewTesterWith(app.View, 1100, 1000, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
	tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
	tt.Frame()
	tt.Frame()
	return app, tt
}

func shot364(t *testing.T, tt *ui.Tester, name string) {
	t.Helper()
	dir := os.Getenv("DUCTER_364_SHOTS")
	if dir == "" {
		return
	}
	if err := os.MkdirAll(dir, 0o755); err != nil {
		t.Fatal(err)
	}
	f, err := os.Create(filepath.Join(dir, name+".png"))
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	if err := png.Encode(f, tt.Image()); err != nil {
		t.Fatal(err)
	}
}

func TestLivingAskIsAReplyTarget364(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, dark := range []bool{false, true} {
			th := map[bool]string{false: "light", true: "dark"}[dark]
			w := living364[lang]
			app, tt := living364App(t, lang)
			if os.Getenv("DUCTER_364_SHOTS") != "" {
				tt.SetScale(2)
			}
			tt.SetDark(dark)
			for i := 0; i < 4; i++ {
				tt.Advance(150 * time.Millisecond)
				tt.Frame()
			}
			// Its own row is not drawn: the living message draws it, once.
			if !app.S.DecisionShownInLiving("d_pub") {
				t.Fatalf("%s: d_pub isn't in the living message", lang)
			}
			said := autospace(w.said)
			r, ok := tt.Find(said)
			if !ok {
				t.Fatalf("%s: the question in the partner's words isn't drawn: %q", lang, texts(tt))
			}
			// Hover: the pebble beside it; its click replies to the decision event, in the words shown.
			if count(tt, app.L.T("reply.action")) != 0 {
				t.Fatalf("%s: a pebble before any hover", lang)
			}
			tt.Move(r.X+r.W/2, r.Y+r.H/2)
			tt.Frame()
			tt.Frame()
			if count(tt, app.L.T("reply.action")) != 1 {
				t.Fatalf("%s: hovering the living ask shows no Reply: %q", lang, texts(tt))
			}
			shot364(t, tt, fmt.Sprintf("mac-%s-%s-1100-hover", lang, th))
			if err := tt.Click(app.L.T("reply.action")); err != nil {
				t.Fatal(err)
			}
			tt.Frame()
			tt.Frame()
			rp := app.rp.replying
			if rp == nil || rp.seq != 5 || rp.from != "partner" || rp.quote != plainWords(w.said) || rp.pics != 1 {
				t.Fatalf("%s: replying %+v", lang, rp)
			}
			app.CancelReply()
			tt.Move(4, 4)
			tt.Frame()

			// Right-click (its kind mark leads it, D642): Reply and Copy, which it lacked before.
			if askKind(app.S.Decisions["d_pub"]) == "" {
				t.Fatalf("the fixture's ask has no kind mark")
			}
			if err := tt.RightClick(said); err != nil {
				t.Fatal(err)
			}
			menu := strings.Join(tt.Menu(), "|")
			if !strings.Contains(menu, app.L.T("reply.action")) || !strings.Contains(menu, app.L.T("reply.copy")) {
				t.Fatalf("%s: the living ask's menu: %q", lang, menu)
			}
			if err := tt.ChooseMenuItem(app.L.T("reply.action")); err != nil {
				t.Fatal(err)
			}
			tt.Frame()
			if app.rp.replying == nil || app.rp.replying.seq != 5 {
				t.Fatalf("%s: right-click Reply: %+v", lang, app.rp.replying)
			}
			app.CancelReply()
			tt.Frame()

			// The answered one, with a code in its words (askHasPieces, drawn as Markdown): words
			// selected in it and right-click: Quote first, naming its decision event.
			old := app.S.Decisions["d_old"]
			if old == nil || old.Said != w.oldSaid || !askHasPieces(w.oldSaid) {
				t.Fatalf("%s: d_old %+v", lang, old)
			}
			var ro ui.Rect
			ok = false
			for _, x := range tt.Texts() {
				if strings.Contains(x, "#581") {
					ro, ok = tt.Find(x)
					break
				}
			}
			if !ok {
				t.Fatalf("%s: the answered ask isn't drawn: %q", lang, texts(tt))
			}
			dragSelect(tt, ro)
			tt.RightClickAt(ro.X+ro.W/2, ro.Y+ro.H/2)
			tt.Frame()
			if m := tt.Menu(); len(m) < 2 || m[0] != app.L.T("quote.action") || m[1] != app.L.T("reply.action") {
				t.Fatalf("%s: Quote and Reply aren't on the selected ask: %q", lang, m)
			}
			shot364(t, tt, fmt.Sprintf("mac-%s-%s-1100-quote-menu", lang, th))
			if err := tt.ChooseMenuItem(app.L.T("quote.action")); err != nil {
				t.Fatal(err)
			}
			tt.Frame()
			if len(app.qs.list) != 1 || app.qs.list[0].seq != 2 || app.qs.list[0].part == "" {
				t.Fatalf("%s: quote %+v", lang, app.qs.list)
			}
			app.qs.list = nil
			app.qs.open = ""
			tt.Frame()

			// A reply to it, sent: its imprint's click finds the living message that draws it.
			app.Receive(protocol.ServerFrame{T: "events", Events: []protocol.LogEvent{protocol.NewEvent(8, time.Now().UTC().Format(time.RFC3339Nano), "default", "channel", protocol.OriginUser, protocol.KindUserMsg,
				protocol.UserMsg{Text: pick(lang, "先发成草稿", "Publish it as a draft first"), Reply: &protocol.ReplyRef{Seq: 5, From: "partner", Kind: "question", Quote: plainWords(w.said), DecisionID: "d_pub", TS: time.Now().UTC().Format(time.RFC3339Nano)}})}})
			tt.Frame()
			tt.Frame()
			app.rp.found.seq = 0
			if err := tt.Click(app.L.T("reply.jump", "Ducter")); err != nil {
				t.Fatalf("%s: no imprint: %v", lang, err)
			}
			tt.Frame()
			if app.rp.found.seq != 5 {
				t.Fatalf("%s: the jump to the living ask: %+v", lang, app.rp.found)
			}
		}
	}
}

// The living message's own sentence (a task came back) is a reply target too (#329's, on the Mac).
func TestLivingNewsIsAReplyTarget364(t *testing.T) {
	app, tt := living364App(t, i18n.EN)
	line := app.livingWords(protocol.LivingItem{TaskID: "t_ttl", Kind: "done", Title: living364[i18n.EN].done})
	r, ok := tt.Find(autospace(line))
	if !ok {
		t.Fatalf("no news sentence %q: %q", line, texts(tt))
	}
	tt.Move(r.X+r.W/2, r.Y+r.H/2)
	tt.Frame()
	tt.Frame()
	if err := tt.Click(app.L.T("reply.action")); err != nil {
		t.Fatalf("no pebble on the news sentence: %v %q", err, texts(tt))
	}
	tt.Frame()
	if app.rp.replying == nil || app.rp.replying.seq != 7 {
		t.Fatalf("replying %+v", app.rp.replying)
	}
}
