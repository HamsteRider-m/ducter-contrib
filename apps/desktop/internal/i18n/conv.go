package i18n

// D254: keeping your place in the conversation, and copying from it. The
// web uses the same keys and words (apps/web/src/i18n-conv.ts); a test
// keeps them equal.

var zhConv = Table{
	"conv.new.n":              "%s 条新消息",
	"conv.new.one":            "1 条新消息",
	"conv.new.label":          "回到新消息，%s 条",
	"conv.divider":            "新消息",
	"conv.lens.folded":        "其他 %d 条",
	"conv.lens.folded.one":    "其他 1 条",
	"conv.lens.off":           "看全部",
	"conv.older":              "正在载入更早的消息",
	"conv.copied":             "已拷贝",
	"conv.copy.failed":        "没能拷贝。用「选择文字」自己选一下。",
	"conv.copy.link":          "拷贝链接",
	"conv.select":             "选择文字",
	"conv.select.done":        "完成",
	"conv.select.all":         "全部拷贝",
	"conv.log":                "和 %s 的对话",
	"day.after.task":          "做完了「%s」",
	"day.after.keep":          "开始看守「%s」",
	"day.after.account":       "连上了 %s",
	"day.after.chat":          "接上了 %s",
	"day.after.app":           "做好了「%s」",
	"day.after.yes":           "好，每天早上",
	"day.after.no":            "不用了",
	"picks.label":             "%d 个值得你去看的地方",
	"picks.points.hn":         "%d 分",
	"picks.points.hn.one":     "1 分",
	"picks.points.x":          "%d 赞",
	"picks.points.x.one":      "1 赞",
	"picks.points.reddit":     "%d 赞",
	"picks.points.reddit.one": "1 赞",
	"picks.points.other":      "%d 分",
	"picks.points.other.one":  "1 分",
	"picks.replies":           "%d 条回复",
	"picks.replies.one":       "1 条回复",
	"picks.draft":             "看草稿",
	"picks.draft.hide":        "收起草稿",
	"picks.copy":              "拷贝草稿",
	"picks.copied":            "已拷贝",
	"picks.paste":             "去 %s 贴上，改成你自己的话再发。",
	"picks.draft.note":        "草稿只给你拷贝，Ducter 不会替你发。",
}

var enConv = Table{
	"conv.new.n":              "%s new messages",
	"conv.new.one":            "1 new message",
	"conv.new.label":          "Go to new messages, %s",
	"conv.divider":            "New messages",
	"conv.lens.folded":        "%d others",
	"conv.lens.folded.one":    "1 other",
	"conv.lens.off":           "Show everything",
	"conv.older":              "Loading earlier messages",
	"conv.copied":             "Copied",
	"conv.copy.failed":        "Couldn't copy. Use Select text to pick the words yourself.",
	"conv.copy.link":          "Copy link",
	"conv.select":             "Select text",
	"conv.select.done":        "Done",
	"conv.select.all":         "Copy all",
	"conv.log":                "Conversation with %s",
	"day.after.task":          "Finished “%s”",
	"day.after.keep":          "Started looking after “%s”",
	"day.after.account":       "Connected %s",
	"day.after.chat":          "Connected %s",
	"day.after.app":           "Made “%s”",
	"day.after.yes":           "Yes, each morning",
	"day.after.no":            "No thanks",
	"picks.label":             "%d places worth your visit",
	"picks.points.hn":         "%d points",
	"picks.points.hn.one":     "1 point",
	"picks.points.x":          "%d likes",
	"picks.points.x.one":      "1 like",
	"picks.points.reddit":     "%d upvotes",
	"picks.points.reddit.one": "1 upvote",
	"picks.points.other":      "%d points",
	"picks.points.other.one":  "1 point",
	"picks.replies":           "%d replies",
	"picks.replies.one":       "1 reply",
	"picks.draft":             "Draft",
	"picks.draft.hide":        "Hide draft",
	"picks.copy":              "Copy draft",
	"picks.copied":            "Copied",
	"picks.paste":             "Paste it on %s and make it yours before you post.",
	"picks.draft.note":        "Drafts are yours to copy. Ducter never posts them.",
}

func init() {
	for k, v := range zhConv {
		zh[k] = v
	}
	for k, v := range enConv {
		en[k] = v
	}
}
