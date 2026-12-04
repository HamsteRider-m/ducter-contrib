package views

import (
	"fmt"
	"image"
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
	"github.com/wey-gu/ducter/apps/desktop/internal/theme"
)

func ip(n int) *int { return &n }

// picksFixture is a morning's picks as a routine would bring them (Hacker News threads read on
// 2026-12-04 from its public search; the Reddit and X ones in the same shape).
func picksFixture(lang i18n.Lang, now time.Time) (string, *protocol.PicksView) {
	at := func(h float64) string {
		return now.Add(-time.Duration(h * float64(time.Hour))).UTC().Format(time.RFC3339)
	}
	zh := lang == i18n.ZH
	w := func(z, e string) string {
		if zh {
			return z
		}
		return e
	}
	items := []protocol.Pick{
		{URL: "https://www.reddit.com/r/LocalLLaMA/comments/1h6memory/", Place: "reddit", Asked: "What are you using for long-term memory in your local agents?", Why: w("有人在比较几种本地记忆方案，还没人提到图谱。", "People are comparing local memory setups; nobody has mentioned a graph yet."), Fit: 3, Points: ip(48), Replies: ip(31), At: at(9)},
		{URL: "https://news.ycombinator.com/item?id=50750027", Place: "hn", Asked: "The bitter lesson for agent memory", Why: w("在争论记忆该手写规则还是交给模型，正是你一直在讲的。", "A debate on hand-written memory rules versus leaving it to the model, your own argument."), Fit: 3, Points: ip(3), Replies: ip(0), At: at(14),
			Draft: w("我们做 Nowledge Mem 时也走过这条路：最后留下的是让模型自己决定记什么，规则只管边界。", "We went down this road building Nowledge Mem: what stayed was letting the model decide what to keep, with rules only for the edges.")},
		{URL: "https://x.com/i/status/1864000000000000000", Place: "x", Asked: w("第二大脑工具里，哪个真的帮你记住了东西？", "Which second-brain tool actually helped you remember things?"), Why: w("一个开放的问题，回复还少，正适合讲清楚你的做法。", "An open question with few replies yet, a good place to say how you do it."), Fit: 2, Points: ip(112), Replies: ip(1), At: at(5),
			Draft: w("我自己的做法：不整理，只记下决定和原因，要用时让 AI 去找。", "What works for me: I don't organise anything, I keep decisions and why, and let the AI find them when I need them.")},
		{URL: "https://news.ycombinator.com/item?id=50740951", Place: "hn", Asked: "Ask HN: What does your current platform for AI and AI agents look like?", Why: w("问的是大家怎么搭 agent 平台，记忆是其中一块。", "Asks how people put their agent platform together; memory is one part."), Fit: 2, Points: ip(1), Replies: ip(0), At: at(29)},
		{URL: "https://news.ycombinator.com/item?id=50737612", Place: "hn", Asked: "Show HN: Tierwyn – A meta-harness for your coding agents", Why: w("讲多个 agent 共用上下文，评论里有人问记忆怎么共享。", "About agents sharing context; a comment asks how memory is shared."), Fit: 1, Points: ip(2), Replies: ip(1), At: at(33)},
	}
	text := w("今早的例行看完了 Hacker News、X 和 Reddit，挑了 5 个值得你亲自去的地方，最贴近的在最前面。",
		"This morning's look went through Hacker News, X and Reddit and picked 5 places worth your own visit, the closest fit first.")
	plain := "\n\n1. " + items[0].Asked + " (Reddit) " + items[0].URL
	return text + plain, &protocol.PicksView{TaskID: "t_look", Items: items, Plain: plain}
}

func picksApp(t *testing.T, lang i18n.Lang) *App {
	app, _ := iaApp(t, lang)
	app.Status = client.Connected
	app.LocaleFixed = true
	now := time.Now()
	text, view := picksFixture(lang, now)
	app.Receive(protocol.ServerFrame{T: "events", Events: []protocol.LogEvent{
		protocol.NewEvent(1, now.UTC().Format(time.RFC3339Nano), "default", "channel", protocol.OriginPartner, protocol.KindAIMsg, protocol.AIMsg{Text: text, Picks: view}),
	}})
	return app
}

// D-PENDING: the picks stand under the partner's words: each question, why it fits, its facts;
// the plain form kept for chat apps is not shown twice; a draft is behind 看草稿 and Copy is its
// only act (nothing posts).
func TestPicksUnderWords(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app := picksApp(t, lang)
		_, view := picksFixture(lang, time.Now())
		tt := ui.NewTesterWith(app.View, 1150, 1600, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
		tt.Frame()
		all := strings.Join(tt.Texts(), "\n")
		for _, it := range view.Items {
			if !strings.Contains(squash(all), squash(it.Asked)) {
				t.Errorf("%s: lacks the question %q", lang, it.Asked)
			}
		}
		for _, s := range []string{app.L.T("picks.points.reddit", 48), app.L.T("picks.replies", 31), app.L.T("picks.points.x", 112), "Hacker News", "Reddit", app.L.T("picks.draft"), app.L.T("picks.draft.note")} {
			if !strings.Contains(all, s) {
				t.Errorf("%s: lacks %q", lang, s)
			}
		}
		if strings.Contains(all, view.Items[0].URL) {
			t.Errorf("%s: the plain form shows beside the drawn picks: %q", lang, all)
		}
		if strings.Contains(all, view.Items[1].Draft) {
			t.Errorf("%s: a draft shows before it is opened", lang)
		}
		if strings.Contains(all, "picks.") {
			t.Errorf("%s: a raw key leaked: %q", lang, tt.Texts())
		}
		// Open the first draft: its words and Copy, and no act that sends (the composer's own
		// Send is counted before and after: opening a draft adds none).
		before := all
		app.open["picks:1:1"] = true
		tt.Frame()
		all = strings.Join(tt.Texts(), "\n")
		if !strings.Contains(all, view.Items[1].Draft) || !strings.Contains(all, app.L.T("picks.copy")) {
			t.Errorf("%s: the opened draft lacks its words or Copy: %q", lang, tt.Texts())
		}
		for _, bad := range []string{"发送", "发出去", "Post it", "Send", "Reply for me"} {
			if strings.Count(all, bad) > strings.Count(before, bad) {
				t.Errorf("%s: an act that sends %q is on the picks", lang, bad)
			}
		}
	}
}

func sitesFrame(installed bool) protocol.ServerFrame {
	return protocol.ServerFrame{T: "source_plugins", SourcePlugins: &protocol.SourcePluginsFrame{Rows: []protocol.SourcePluginRow{
		{ID: "hackernews", Name: protocol.ThemeName{En: "Hacker News"}, Host: "hn.algolia.com", Installed: installed, BuiltIn: true},
	}}}
}

// D-PENDING: Plugins › Sites: Hacker News's row says it only reads, and Install sends the
// install frame; installed, it says so.
func TestSitesShelf(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, _ := iaApp(t, lang)
		app.Status = client.Connected
		app.LocaleFixed = true
		app.Receive(settingsFrame())
		app.Receive(protocol.ServerFrame{T: "themes", Themes: &protocol.ThemesFrame{Active: "pebble"}})
		app.Receive(sitesFrame(false))
		app.openTab(TabPlugins)
		tt := ui.NewTesterWith(app.View, 1150, 2400, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
		tt.Frame()
		all := strings.Join(tt.Texts(), "\n")
		for _, s := range []string{app.L.T("plugins.shelf.sites"), app.L.T("plugins.site.line", "Hacker News")} {
			if !strings.Contains(squash(all), squash(s)) {
				t.Errorf("%s: lacks %q in %q", lang, s, tt.Texts())
			}
		}
		app.Receive(sitesFrame(true))
		tt.Frame()
		all = strings.Join(tt.Texts(), "\n")
		if !strings.Contains(all, app.L.T("plugins.installed")) {
			t.Errorf("%s: an installed site lacks %q", lang, app.L.T("plugins.installed"))
		}
	}
}

func picksCrop(t *testing.T, tt *ui.Tester, name string, top, bottom float64) {
	img := tt.Image()
	b := img.Bounds()
	sub := img.SubImage(image.Rect(0, int(float64(b.Dy())*top), b.Dx(), int(float64(b.Dy())*bottom)))
	f, err := os.Create(filepath.Join(shotsDir(t), "crop-2x-"+name+".png"))
	if err != nil {
		t.Fatal(err)
	}
	_ = png.Encode(f, sub)
	f.Close()
}

//	DUCTER_SHOTS=1 DUCTER_SHOTS_DIR=$PWD/../../../../.shots/marketing/mac \
//	  go test ./internal/views -run MarketingShots
func TestMarketingShots(t *testing.T) {
	if os.Getenv("DUCTER_SHOTS") == "" {
		t.Skip("DUCTER_SHOTS not set")
	}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, dark := range []bool{false, true} {
			mode := map[bool]string{false: "light", true: "dark"}[dark]
			frame := func(app *App, h int) *ui.Tester {
				tt := ui.NewTesterWith(app.View, 1150, h, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
				tt.SetScale(2)
				tt.SetDark(dark)
				tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
				for i := 0; i < 5; i++ {
					tt.Frame()
					tt.Advance(120 * time.Millisecond)
				}
				return tt
			}
			// The digest in the conversation, then with the first draft open.
			app := picksApp(t, lang)
			if dark {
				app.T = theme.PebbleDark()
			}
			tt := frame(app, 1300)
			name := fmt.Sprintf("mac-digest-%s-%s-1150", lang, mode)
			shotTester(t, tt, name)
			picksCrop(t, tt, name, 0.05, 0.75)
			app.open["picks:1:1"] = true
			tt = frame(app, 1300)
			name = fmt.Sprintf("mac-digest-draft-%s-%s-1150", lang, mode)
			shotTester(t, tt, name)
			picksCrop(t, tt, name, 0.05, 0.75)
			// Plugins › Sites, before and after the install.
			for _, inst := range []bool{false, true} {
				app, _ := iaApp(t, lang)
				app.Status = client.Connected
				app.LocaleFixed = true
				if dark {
					app.T = theme.PebbleDark()
				}
				app.Receive(settingsFrame())
				app.Receive(protocol.ServerFrame{T: "themes", Themes: &protocol.ThemesFrame{Active: "pebble"}})
				app.Receive(sitesFrame(inst))
				app.openTab(TabPlugins)
				tt := frame(app, 1100)
				state := map[bool]string{false: "offer", true: "installed"}[inst]
				name := fmt.Sprintf("mac-sites-%s-%s-%s-1150", state, lang, mode)
				shotTester(t, tt, name)
				picksCrop(t, tt, name, 0.0, 0.7)
			}
			// The X row, titled X.
			app2, _ := iaApp(t, lang)
			app2.Status = client.Connected
			app2.LocaleFixed = true
			if dark {
				app2.T = theme.PebbleDark()
			}
			app2.Receive(settingsFrame())
			app2.Receive(issue422Frame())
			app2.openTab(TabAccounts)
			tt = frame(app2, 1300)
			name = fmt.Sprintf("mac-x-row-%s-%s-1150", lang, mode)
			shotTester(t, tt, name)
			picksCrop(t, tt, name, 0.0, 0.6)
		}
	}
}
