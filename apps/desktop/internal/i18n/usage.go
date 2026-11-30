package i18n

// D591: where the week's allowance went: Settings › 伙伴 / Partner's quiet section (under
// 想事情用, since D-PENDING) and the limit card's line naming what used most of it. Each share is
// said in words (占 / took), never a bare % that could read as quota left. The same keys and words
// as the web client (apps/web/src/i18n-usage.ts). The partner speaks (我, I). No " · " joins (D291).

var zhUsage = Table{
	"usage.head":     "这周的额度用在了哪儿",
	"usage.agent":    "%s 占 %s",
	"usage.more":     "更多",
	"usage.models":   "按模型",
	"usage.talk":     "我回你的消息",
	"usage.looks":    "我做的检查",
	"usage.you":      "你开的任务",
	"usage.mine":     "我开的任务",
	"usage.note":     "只算用量，不算钱；缓存的输入便宜得多，按十分之一算。",
	"usage.open":     "打开「%s」",
	"usage.why":      "这周 %s 用得最多的是「%s」（%s）",
	"usage.why.this": "这周 %s 用得最多的就是这个任务（%s）",
}

var enUsage = Table{
	"usage.head":     "Where this week's allowance went",
	"usage.agent":    "%s took %s",
	"usage.more":     "More",
	"usage.models":   "By model",
	"usage.talk":     "My replies to you",
	"usage.looks":    "Checks I ran",
	"usage.you":      "Tasks you started",
	"usage.mine":     "Tasks I started",
	"usage.note":     "Use only, not money. Cached input costs far less, so it counts at a tenth.",
	"usage.open":     "Open “%s”",
	"usage.why":      "Most of %s this week went to “%s” (%s)",
	"usage.why.this": "This task used the most of %s this week (%s)",
}

func init() {
	for k, v := range zhUsage {
		zh[k] = v
	}
	for k, v := range enUsage {
		en[k] = v
	}
}
