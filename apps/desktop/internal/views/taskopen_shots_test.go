package views

// #304/#309 shots on the Mac: before, one message carries the four cards and cancelled lines a
// replaced early open left behind; after, one card and one line, and the partner says a refused
// file did not arrive. Run:
//
//	DUCTER_SHOTS_DIR=$PWD/.shots/taskopen go test ./internal/views -run TestTaskOpenShots
import (
	"fmt"
	"image"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

func TestTaskOpenShots(t *testing.T) {
	dir := os.Getenv("DUCTER_SHOTS_DIR")
	if dir == "" {
		t.Skip("DUCTER_SHOTS_DIR not set")
	}
	if err := os.MkdirAll(dir, 0o755); err != nil {
		t.Fatal(err)
	}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, before := range []bool{true, false} {
			app := taskOpenShotApp(t, lang, before)
			for _, dark := range []bool{false, true} {
				tt := ui.NewTesterWith(app.View, 1180, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
				tt.SetScale(2)
				tt.SetDark(dark)
				tt.Frame()
				tt.Frame()
				paper := "light"
				if dark {
					paper = "dark"
				}
				phase := "after"
				if before {
					phase = "before"
				}
				name := fmt.Sprintf("mac-%s-%s-%s.png", langName(lang), paper, phase)
				writeSubjectShot(t, filepath.Join(dir, name), tt.Image())
				// A 2x crop from the person's message down over its cards and lines.
				key := "先修一下下载页，再看看发版说明。"
				if lang == i18n.EN {
					key = "Fix the download page first, then look at the release notes."
				}
				if b, ok := tt.Find(key); ok {
					cropTaskOpen(t, filepath.Join(dir, fmt.Sprintf("mac-%s-%s-%s-crop@2x.png", langName(lang), paper, phase)), tt.Image(), b, 2)
				}
			}
		}
	}
}

// cropTaskOpen cuts a 2x region around the person's message, with enough room below it for the
// subject cards and the cancelled lines. Bounds are clamped to the window.
func cropTaskOpen(t *testing.T, file string, img *image.RGBA, b ui.Rect, scale int) {
	t.Helper()
	// The whole width (the partner's line may start at the left edge), from just above the
	// person's message down over its cards and the words under them.
	x := 0
	y := int(b.Y)*scale - 80*scale
	w := img.Bounds().Dx()
	h := 560 * scale
	if y < 0 {
		y = 0
	}
	if y+h > img.Bounds().Dy() {
		h = img.Bounds().Dy() - y
	}
	if w <= 0 || h <= 0 {
		return
	}
	writeSubjectShot(t, file, img.SubImage(image.Rect(x, y, x+w, y+h)).(*image.RGBA))
}

func taskOpenShotApp(t *testing.T, lang i18n.Lang, before bool) *App {
	t.Helper()
	app, _ := iaApp(t, lang)
	app.LocaleFixed = true
	now := time.Now().UTC()
	at := func(min int) string { return now.Add(time.Duration(min-20) * time.Minute).Format(time.RFC3339) }
	zh := lang == i18n.ZH
	said := func(z, e string) string {
		if zh {
			return z
		}
		return e
	}
	evs := []protocol.LogEvent{
		protocol.NewEvent(1, at(0), "default", "channel", protocol.OriginUser, protocol.KindUserMsg, protocol.UserMsg{Text: said("先修一下下载页，再看看发版说明。", "Fix the download page first, then look at the release notes.")}),
		protocol.NewEvent(2, at(0), "default", "channel", protocol.OriginPartner, protocol.KindAck, protocol.Ack{JobID: "job_304", Text: said("好，我开一个任务去修下载页。", "On it. I'm opening a task for the download page."), ReplyTo: 1}),
		protocol.NewEvent(3, at(0), "default", "task:t_download", protocol.OriginPartner, protocol.KindTaskOpen, protocol.TaskOpen{TaskID: "t_download", Title: said("修下载页", "Fix the download page"), Place: protocol.Place{Kind: "repo", Device: "MacBook", RepoPath: "~/dev/site", Branch: "ducter/download-fix", BaseBranch: "main"}, Harness: "claude-code", Brief: said("修下载页的按钮。", "Fix the download button.")}),
		protocol.NewEvent(4, at(0), "default", "task:t_download", protocol.OriginSystem, protocol.KindTaskState, protocol.TaskState{TaskID: "t_download", Attention: protocol.Working, Residency: "hot"}),
	}
	if before {
		titles := []string{said("修下载页", "Fix the download page"), said("下载页的按钮", "Download button"), said("下载页链接", "Download link")}
		seq := int64(5)
		for i, title := range titles {
			id := fmt.Sprintf("early_%d", i+1)
			evs = append(evs,
				protocol.NewEvent(seq, at(i+1), "default", "channel", protocol.OriginSystem, protocol.KindSubjectCard, protocol.SubjectCardBody{Card: protocol.SubjectCard{Key: "task:" + id, MsgSeq: 1, Title: title, State: protocol.SubjectFailed, Line: "not started", TaskID: id, At: at(i + 1)}}),
				protocol.NewEvent(seq+1, at(i+1), "default", "channel", protocol.OriginPartner, protocol.KindJobStatus, protocol.JobStatus{JobID: fmt.Sprintf("job_early_%d", i+1), Text: title + ": not started", State: "failed", TaskID: id}),
			)
			seq += 2
		}
		evs = append(evs,
			protocol.NewEvent(seq, at(5), "default", "channel", protocol.OriginSystem, protocol.KindSubjectCard, protocol.SubjectCardBody{Card: protocol.SubjectCard{Key: "task:t_download", MsgSeq: 1, Title: said("修下载页", "Fix the download page"), State: protocol.SubjectWorking, Line: said("改了按钮的链接，在跑检查", "Changed the button's link; checks running"), TaskID: "t_download", At: at(5)}}),
			protocol.NewEvent(seq+1, at(5), "default", "channel", protocol.OriginPartner, protocol.KindJobStatus, protocol.JobStatus{JobID: "job_304", Text: said("修下载页", "Fix the download page"), State: "running", TaskID: "t_download"}),
			protocol.NewEvent(seq+2, at(5), "default", "channel", protocol.OriginPartner, protocol.KindAIMsg, protocol.AIMsg{Text: said("两份报告都在下面。", "Both reports are below."), ReplyTo: 1}),
		)
	} else {
		evs = append(evs,
			protocol.NewEvent(5, at(1), "default", "channel", protocol.OriginPartner, protocol.KindJobStatus, protocol.JobStatus{JobID: "job_304", Text: said("修下载页", "Fix the download page"), State: "running", TaskID: "t_download"}),
			protocol.NewEvent(6, at(1), "default", "channel", protocol.OriginSystem, protocol.KindSubjectCard, protocol.SubjectCardBody{Card: protocol.SubjectCard{Key: "task:t_download", MsgSeq: 1, Title: said("修下载页", "Fix the download page"), State: protocol.SubjectWorking, Line: said("改了按钮的链接，在跑检查", "Changed the button's link; checks running"), TaskID: "t_download", At: at(1)}}),
			protocol.NewEvent(7, at(2), "default", "channel", protocol.OriginPartner, protocol.KindAIMsg, protocol.AIMsg{Text: said("notes.md 没能附上，因为它不在任务能发的位置；我让任务把它放到能发的地方再发一次。", "notes.md could not be attached because it is outside where the task may show files; I've asked the task to put it somewhere it can send."), ReplyTo: 1}),
		)
	}
	app.Receive(protocol.ServerFrame{T: "events", Events: evs})
	return app
}
