package views

import (
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D711: consecutive skipped rounds with one reason are one row (跳过了 n 次：reason),
// never one an hour — hel 0.1.117's Keep page showed a whole day of "上一轮还在跑，这次没跑" —
// and the run waiting for the person says 等你 once, with what it asks. The web's skippedRound
// and foldRounds (packages/protocol/src/keeps.ts) say the same.
func keepSkipShapes() ([]protocol.KeepRound, func(int) string) {
	now := time.Now()
	at := func(i int) string { return now.Add(time.Duration(-i) * time.Hour).UTC().Format(time.RFC3339Nano) }
	skip := func(i int, did string) protocol.KeepRound {
		return protocol.KeepRound{At: at(i), Woke: "time", Spoke: "silent", State: "skipped", Did: did, TaskID: "t_run"}
	}
	waiting := protocol.KeepRound{At: at(3), Woke: "time", Spoke: "asked", State: "done", Did: "审了 5 个请求", Waiting: &protocol.KeepWaiting{DecisionID: "d_ask", Question: "2 个 PR 的评审写好了，发到 GitHub？"}, TaskID: "t_run"}
	return []protocol.KeepRound{skip(0, "上一轮还在跑，这次没跑"), skip(1, "上一轮还在跑，这次没跑"), skip(2, "上一轮还在跑，这次没跑"), waiting}, at
}

func TestKeepSkipsFold(t *testing.T) {
	rs, at := keepSkipShapes()
	fs := foldKeepRounds(rs)
	if got := shapeOf(fs); got != "F3r" {
		t.Fatalf("three skips and a waiting run drew %s, want F3r", got)
	}
	if fs[0].kind != "skipped" || fs[0].from != at(2) || fs[0].to != at(0) {
		t.Fatalf("the skipped fold: kind %q, span %s..%s", fs[0].kind, fs[0].from, fs[0].to)
	}
	// A different reason splits the run; a lone skip stands as itself.
	other := rs[0]
	other.Did = "这个月的用量到了上限，这次没跑"
	if got := shapeOf(foldKeepRounds([]protocol.KeepRound{rs[0], other})); got != "rr" {
		t.Fatalf("two reasons drew %s, want rr", got)
	}
	// The waiting run is a round, never a skipped row.
	if fs[1].round == nil || fs[1].round.Waiting == nil {
		t.Fatalf("the waiting run is not drawn as its own round: %+v", fs[1])
	}
}

// D711 on the page: the skipped hours are one row with their reason, the waiting run
// says 等你 once with its question, and a click opens the skips in place.
func TestKeepSkipsAndWaitingOnPage(t *testing.T) {
	rs, at := keepSkipShapes()
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app := loopApp(t, lang, 0)
		page := app.S.KeepPages["kp_review"]
		page.Rounds = rs
		app.Route = RouteOnHand
		app.openKeep("kp_review")
		tt := ui.NewTesterWith(app.View, 1150, 1400, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
		tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
		for i := 0; i < 4; i++ {
			tt.Frame()
		}
		from, to := keepSpan(lang, at(2), at(0), app.Now())
		skipped := app.L.T("keep.fold.skipped", 3, "上一轮还在跑，这次没跑", from, to)
		if !hasText(tt, skipped) {
			t.Fatalf("%s: no skipped fold row %q in %q", lang, skipped, tt.Texts())
		}
		waiting := app.L.T("keep.round.waiting", "2 个 PR 的评审写好了，发到 GitHub？")
		said := 0
		for _, s := range tt.Texts() {
			if s == waiting {
				said++
			}
		}
		if said != 1 {
			t.Errorf("%s: 等你 drawn %d times, want once (%q)", lang, said, tt.Texts())
		}
		// The three skipped rows are folded: the skipped word only appears on open.
		count := func() int {
			n := 0
			for _, s := range tt.Texts() {
				if s == app.L.T("keep.round.skipped") {
					n++
				}
			}
			return n
		}
		if n := count(); n != 0 {
			t.Errorf("%s: %d skipped rows drawn before opening", lang, n)
		}
		if err := tt.Click(skipped); err != nil {
			t.Fatalf("%s: the skipped fold: %v (%q)", lang, err, tt.Texts())
		}
		tt.Frame()
		tt.Frame()
		if n := count(); n != 3 {
			t.Errorf("%s: opened, %d skipped rows drawn, want 3", lang, n)
		}
	}
}

// D711: the ask said once. An ask this page already shows in 待你处理 is said there; the
// round says only 问了你 and its 详情 finds that card (the door's scroll and deepen). An ask not on
// the page — answered, or another round's — keeps 等你 and the words.
func TestKeepAskSaidOnce(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app := loopApp(t, lang, 0)
		page := app.S.KeepPages["kp_review"]
		rs, _ := keepSkipShapes()
		page.Rounds = []protocol.KeepRound{rs[3]}
		page.Decisions = []string{"d_ask"}
		app.Route = RouteOnHand
		app.openKeep("kp_review")
		tt := ui.NewTesterWith(app.View, 1150, 1400, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
		tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
		for i := 0; i < 4; i++ {
			tt.Frame()
		}
		words := app.L.T("keep.round.waiting", "2 个 PR 的评审写好了，发到 GitHub？")
		for _, s := range tt.Texts() {
			if s == words {
				t.Fatalf("%s: the ask shown in 待你处理 said again in its round: %q", lang, tt.Texts())
			}
		}
		if !hasText(tt, app.L.T("keep.round.asked")) {
			t.Fatalf("%s: the round does not say 问了你: %q", lang, tt.Texts())
		}
		if err := tt.Click(app.L.T("keep.round.details")); err != nil {
			t.Fatalf("%s: 详情: %v (%q)", lang, err, tt.Texts())
		}
		tt.Frame()
		if app.door.target != "t:t_run" {
			t.Errorf("%s: 详情 does not go to the ask card: %q", lang, app.door.target)
		}
		// The ask not on the page (answered, or another round's): the round keeps 等你 and the words.
		page.Decisions = nil
		for i := 0; i < 4; i++ {
			tt.Frame()
		}
		if !hasText(tt, words) {
			t.Fatalf("%s: an ask not on the page lost 等你: %q", lang, tt.Texts())
		}
	}
}
