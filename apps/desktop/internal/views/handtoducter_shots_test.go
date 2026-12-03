package views

import (
	"fmt"
	"image/png"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D-PENDING: 交给 Ducter / Hand it to Ducter on the Mac, against the demo core
// (apps/web/demo-hand-to-ducter.ts): the partner's card for a conversation still open (ask), the
// wait on Tasks after Go (card), the one line once it goes on (taken), and Past tasks' card
// offering 等你在那边退出就接上 then saying it waits (past). Light and dark, 1280 and 1000:
//
//	DUCTER_HAND_URL=ws://127.0.0.1:7931/ws DUCTER_HAND_LANG=zh DUCTER_HAND_STAGE=card DUCTER_SHOTS_DIR=… \
//	  go test ./internal/views -run HandToDucterShots -v
func TestHandToDucterShots(t *testing.T) {
	url := os.Getenv("DUCTER_HAND_URL")
	if url == "" {
		t.Skip("DUCTER_HAND_URL not set")
	}
	lang := i18n.ZH
	if os.Getenv("DUCTER_HAND_LANG") == "en" {
		lang = i18n.EN
	}
	stage := os.Getenv("DUCTER_HAND_STAGE")
	dir := shotsDir(t)
	h := newLive(t, url, lang)
	h.app.LocaleFixed = true
	h.tt.SetScale(2)
	s := h.app.S
	h.until("the conversation", func() bool { return len(s.Channel) > 0 || stage == "past" })
	settle := func() {
		for i := 0; i < 12; i++ {
			h.until("frames", func() bool { return true })
			h.tt.Advance(150 * time.Millisecond)
		}
	}
	write := func(name string) {
		f, err := os.Create(filepath.Join(dir, name))
		if err != nil {
			t.Fatal(err)
		}
		defer f.Close()
		if err := png.Encode(f, h.tt.Image()); err != nil {
			t.Fatal(err)
		}
	}
	routes := []Route{RouteConversation, RouteOnHand}
	var lead *protocol.OutsideItem
	if stage == "past" {
		h.app.OpenPast("")
		h.until("the outside sessions", func() bool {
			if r := s.Past.Result; r != nil {
				for i := range r.Outside {
					if strings.HasPrefix(r.Outside[i].ID, "7c1b2e44") {
						lead = &r.Outside[i]
						return true
					}
				}
			}
			return false
		})
		routes = []Route{RoutePast}
	}
	for _, step := range []string{"", "-wait"} {
		if stage != "past" && step != "" {
			continue
		}
		if stage == "past" {
			if step == "" {
				h.app.outsideContinue(lead, "")
				h.until("still open", func() bool { return h.app.past.stillOpen[lead.Agent+":"+lead.ID] })
			} else {
				h.app.outsideWait(lead)
				h.until("waiting", func() bool { return h.app.past.waiting[lead.Agent+":"+lead.ID] })
			}
			h.app.past.focusField = false
			h.app.past.focus = outsideKey(lead)
		}
		for _, dark := range []bool{false, true} {
			h.tt.SetDark(dark)
			theme := "light"
			if dark {
				theme = "dark"
			}
			for _, w := range []int{1280, 1000} {
				for _, route := range routes {
					if route != RoutePast {
						h.app.Route = route
					}
					h.tt.SetSize(w, 900)
					settle()
					name := map[Route]string{RouteConversation: "conversation", RouteOnHand: "tasks", RoutePast: "past"}[route]
					write(fmt.Sprintf("mac-%s%s-%s-%d-%s-%s.png", stage, step, name, w, theme, lang))
				}
			}
		}
	}
}
