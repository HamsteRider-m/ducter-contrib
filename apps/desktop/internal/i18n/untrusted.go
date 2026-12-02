package i18n

// D-PENDING: a task that started from untrusted content asks before its
// branch or PR goes out, and its card says why. The same keys and words as
// the web client (apps/web/src/i18n.ts).

var zhUntrusted = Table{
	"untrusted.line":           "这个任务从%s开始，所以发出去之前都要问你。",
	"untrusted.from.web":       "一个网页",
	"untrusted.from.account":   "你账户里的内容",
	"untrusted.from.forwarded": "一条转发来的消息",
	"untrusted.from.shared":    "从别的应用分享来的内容",
	"untrusted.from.chat":      "聊天里别人的消息",
	"untrusted.from.agent":     "另一个 AI 的消息",
	"untrusted.sep":            "、",
	"untrusted.last":           "和",
}

var enUntrusted = Table{
	"untrusted.line":           "This task started from %s, so it asks you before anything goes out.",
	"untrusted.from.web":       "a web page",
	"untrusted.from.account":   "something read from your accounts",
	"untrusted.from.forwarded": "a forwarded message",
	"untrusted.from.shared":    "something shared from another app",
	"untrusted.from.chat":      "other people's messages in a chat",
	"untrusted.from.agent":     "another agent's message",
	"untrusted.sep":            ", ",
	"untrusted.last":           " and ",
}

func init() {
	for k, v := range zhUntrusted {
		zh[k] = v
	}
	for k, v := range enUntrusted {
		en[k] = v
	}
}
