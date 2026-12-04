package views

// D-PENDING: the conversation's summaries in the person's Nowledge Mem,
// opt-in. Settings › 记忆 has the switch (让你别的 AI 也能找到我们聊过的 / Let
// your other AI tools find what we talk about), off by default, its line
// saying what goes and what stays; the partner's word after a change says
// what happens to what is already there. Its one offer is a quiet line under
// the first 想起了 from another AI tool: 打开 / Turn on and 不用了 / No
// thanks, never a dialog, and never again after a no (the home keeps the
// answer). The web's: memory.tsx MemTalkRow and recall.tsx MemTalkOffer.

import (
	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
	"github.com/wey-gu/ducter/apps/desktop/internal/store"
)

// memTalkRow is the switch in the Nowledge Mem group, after the files' rows.
func (a *App) memTalkRow(c *ui.Context) {
	st := a.S.Settings
	if st == nil {
		return
	}
	v, ch := st.MemTalk, false
	a.tileRow(c, "memtalk", nil, a.L.T("memtalk.row"), a.L.T("memtalk.row.line"), func() {
		ch = a.switchControl(c, "memtalk", a.L.T("memtalk.row"), &v)
	})
	if ch {
		a.setMemTalk(v)
		if v {
			a.say("memtalk", a.L.T("said.memtalk.on"))
		} else {
			a.say("memtalk", a.L.T("said.memtalk.off"))
		}
	}
}

// setMemTalk turns the switch on or off here at once (the home's answer
// follows); either answer settles the one offer.
func (a *App) setMemTalk(v bool) {
	if st := a.S.Settings; st != nil {
		st.MemTalk = v
		st.MemTalkOffer = 0
	}
	a.SetSettings(protocol.SettingsPatch{MemTalk: &v})
}

// memTalkOffer is the one offer under a 想起了 line, when it waits there;
// after 打开 here, one line saying where to turn it off.
func (a *App) memTalkOffer(c *ui.Context, r *store.Recalled) {
	t := a.T
	st := a.S.Settings
	if st == nil || r == nil {
		return
	}
	if st.MemTalk && a.memTalkJustOn == r.Seq {
		uiText(c, a.L.T("memtalk.offer.done")).FontSize(t.SM).LineHeight(a.leading(1.5)).TextColor(t.InkMuted)
		return
	}
	if st.MemTalk || st.MemTalkOffer == 0 || st.MemTalkOffer != r.Seq {
		return
	}
	// The words on the 想起了 line's text edge, the two actions under them.
	ui.Column(c.Key("memtalk-offer")).Gap(0).Children(func() {
		uiText(c, a.L.T("memtalk.offer")).FontSize(t.SM).LineHeight(a.leading(1.5)).TextColor(t.InkMuted)
		ui.Row(c).Gap(t.S4).AlignItems(ui.Center).Children(func() {
			if a.quietButton(c, "memtalk-go", a.L.T("memtalk.offer.go"), a.L.T("memtalk.row"), true, 0) {
				a.memTalkJustOn = r.Seq
				a.setMemTalk(true)
			}
			if a.quietButton(c, "memtalk-no", a.L.T("memtalk.offer.no"), a.L.T("memtalk.row"), false, 0) {
				st.MemTalkOffer = 0
				a.SetSettings(protocol.SettingsPatch{MemTalkDecline: true})
			}
		})
	})
}
