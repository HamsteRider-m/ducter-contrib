package views

import (
	"testing"

	"github.com/wey-gu/ducter/apps/desktop/internal/client"
	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// #382: a welcome answers its hello by order. A switch's own welcome ends
// the switch even when it names another partner (the one asked for was
// removed: the home shows the default's); one that answers an earlier
// hello never does, whichever partner it names.

func hasChannelText(app *App, text string) bool {
	for _, e := range app.S.Channel {
		if e.User != nil && e.User.Text == text {
			return true
		}
		if e.AI != nil && e.AI.Text == text {
			return true
		}
	}
	return false
}

func TestD541GoneMidSwitchIsAnswered(t *testing.T) {
	app, _, _ := d541App(t)
	app.SwitchPartner("p2")
	// p2 was removed on another device before this hello landed.
	app.Receive(protocol.ServerFrame{T: "welcome", Persona: "default", PersonaName: "Ducter", HeadSeq: 3000})
	var ps []protocol.PartnerInfo
	for _, p := range d513Partners(i18n.ZH) {
		if p.ID != "p2" {
			ps = append(ps, p)
		}
	}
	app.Receive(protocol.ServerFrame{T: "partners", Shown: "default", Partners: ps})
	app.Receive(protocol.ServerFrame{T: "events", Events: d541Talk("回来", 2900, 1)})
	if app.sw.to != "" {
		t.Fatalf("the switch waits past its own welcome: sw.to=%q", app.sw.to)
	}
	if !hasChannelText(app, "回来 问 0") {
		t.Fatalf("what the home sent after the switch's welcome was dropped")
	}
}

func TestD541QuickSwitchesWaitForTheLastWelcome(t *testing.T) {
	app, _, _ := d541App(t)
	app.SwitchPartner("p2")
	app.Receive(protocol.ServerFrame{T: "welcome", Persona: "p2", PersonaName: "小家", HeadSeq: 2000})
	app.Receive(protocol.ServerFrame{T: "events", Events: d541Talk("家里", 2100, 2)})
	app.pending = append(app.pending, pendingMsg{clientID: "c-p2-wait", text: "还在吗"})

	// p2, default, p2, default, p2 over a slow link: four hellos out.
	app.SwitchPartner("default")
	app.SwitchPartner("p2")
	app.SwitchPartner("default")
	app.SwitchPartner("p2")
	app.Receive(protocol.ServerFrame{T: "welcome", Persona: "default", PersonaName: "Ducter", HeadSeq: 2200})
	app.Receive(protocol.ServerFrame{T: "welcome", Persona: "p2", PersonaName: "小家", HeadSeq: 2200})
	app.Receive(protocol.ServerFrame{T: "welcome", Persona: "default", PersonaName: "Ducter", HeadSeq: 2200})
	app.Receive(protocol.ServerFrame{T: "events", Events: d541Talk("串台", 2201, 1)})
	if app.sw.to != "p2" {
		t.Fatalf("an earlier hello's welcome ended the switch: sw.to=%q", app.sw.to)
	}
	if hasChannelText(app, "串台 问 0") {
		t.Fatalf("the default's late events leaked into p2's conversation")
	}
	app.Receive(protocol.ServerFrame{T: "welcome", Persona: "p2", PersonaName: "小家", HeadSeq: 2200})
	if app.sw.to != "" {
		t.Fatalf("the last welcome did not end the switch: %q", app.sw.to)
	}
	if app.S.Persona != "p2" || len(app.pending) != 1 || app.pending[0].clientID != "c-p2-wait" {
		t.Fatalf("p2's conversation or its unsent message was lost: persona=%q pending=%v", app.S.Persona, app.pending)
	}
	if !hasChannelText(app, "家里 问 0") {
		t.Fatalf("p2's held conversation was dropped")
	}
}

func TestD541NewSocketCountsItsHello(t *testing.T) {
	app, _, _ := d541App(t)
	app.SwitchPartner("p2")
	app.Receive(protocol.ServerFrame{T: "welcome", Persona: "p2", PersonaName: "小家", HeadSeq: 2000})
	// The link drops and comes back: the client said p2's hello on the new socket.
	app.Linked(client.Connecting, nil)
	app.Linked(client.Connected, nil)
	if app.sw.owed != 1 {
		t.Fatalf("a new socket owes its own hello's welcome: owed=%d", app.sw.owed)
	}
	app.SwitchPartner("default")
	app.Receive(protocol.ServerFrame{T: "welcome", Persona: "p2", PersonaName: "小家", HeadSeq: 2100})
	if app.sw.to != "default" {
		t.Fatalf("the reconnect's welcome ended the switch: sw.to=%q", app.sw.to)
	}
	app.Receive(protocol.ServerFrame{T: "welcome", Persona: "default", PersonaName: "Ducter", HeadSeq: 2100})
	if app.sw.to != "" || app.sw.owed != 0 {
		t.Fatalf("the switch's own welcome: sw.to=%q owed=%d", app.sw.to, app.sw.owed)
	}
}

func TestD541StagedPicturesStayWithTheirPartner(t *testing.T) {
	app, _, _ := d541App(t)
	m := app.med()
	m.trays["conv"] = []*attach{{key: "k1", name: "a.jpg"}}
	app.SwitchPartner("p2")
	if n := len(app.med().trays["conv"]); n != 0 {
		t.Fatalf("the default's staged picture followed into p2's composer: %d", n)
	}
	app.SwitchPartner("default")
	if got := app.med().trays["conv"]; len(got) != 1 || got[0].key != "k1" {
		t.Fatalf("the default's staged picture did not come back: %v", got)
	}
}
