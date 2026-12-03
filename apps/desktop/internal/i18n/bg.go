package i18n

// D521: 后台 / In the background, the opened task's tray over its composer
// (its agent's background shells, subagents, watches and jobs) and On hand's
// quiet count. The same keys and words as the web client's
// (apps/web/src/i18n-bg.ts).

var zhBg = Table{
	"bg.head":           "后台 %d 个在跑",
	"bg.head.done":      "后台 %d 个做完了",
	"bg.done":           "%d 个做完了",
	"bg.show":           "展开",
	"bg.hide":           "收起",
	"bg.stop":           "停止",
	"bg.stop.about":     "停止「%s」",
	"bg.stopping":       "在停…",
	"bg.stop.failed":    "它没能停下这个，还在跑。",
	"bg.kind.shell":     "命令",
	"bg.kind.agent":     "子 agent",
	"bg.kind.watch":     "盯着输出",
	"bg.kind.other":     "后台的事",
	"bg.untitled.shell": "一条命令",
	"bg.untitled.agent": "一个子 agent",
	"bg.untitled.watch": "盯着一个输出",
	"bg.untitled.other": "后台的事",
	"bg.st.done":        "做完了",
	"bg.st.exit":        "退出码 %d",
	"bg.st.failed":      "没成",
	"bg.st.stopped":     "已停止",
	"bg.st.unknown":     "不知道结果",
	"bg.tail":           "最后的输出",
	"bg.tail.none":      "没留下输出",
	"bg.s":              "%d 秒",
	"bg.m":              "%d 分",
	"bg.h":              "%d 小时 %d 分",
	"bg.h0":             "%d 小时",
	"bg.onhand":         "后台 %d 个在跑",
	// D-PENDING: a subagent's own conversation, opened from the tray.
	"agent.open":     "打开它的对话",
	"agent.back":     "回到「%s」",
	"agent.asked":    "%s 交给它的事",
	"agent.running":  "在做，%s",
	"agent.done":     "做完了，用了 %s",
	"agent.ended":    "%s，用了 %s",
	"agent.loading":  "正在读它的记录…",
	"agent.missing":  "%s 没留下它的记录。",
	"agent.cut":      "太长了，中间有 %s 没显示。",
	"agent.empty":    "它还没开始说。",
	"agent.readonly": "这是它自己的对话，只能看。要它改什么，回到任务里说。",
}

var enBg = Table{
	"bg.head":           "%d running in the background",
	"bg.head.done":      "%d done in the background",
	"bg.done":           "%d done",
	"bg.show":           "Show",
	"bg.hide":           "Hide",
	"bg.stop":           "Stop",
	"bg.stop.about":     "Stop “%s”",
	"bg.stopping":       "Stopping…",
	"bg.stop.failed":    "It couldn't stop that one; it's still running.",
	"bg.kind.shell":     "Command",
	"bg.kind.agent":     "Subagent",
	"bg.kind.watch":     "Watching output",
	"bg.kind.other":     "Background work",
	"bg.untitled.shell": "A command",
	"bg.untitled.agent": "A subagent",
	"bg.untitled.watch": "Watching an output",
	"bg.untitled.other": "Background work",
	"bg.st.done":        "Done",
	"bg.st.exit":        "Exit %d",
	"bg.st.failed":      "Failed",
	"bg.st.stopped":     "Stopped",
	"bg.st.unknown":     "Result unknown",
	"bg.tail":           "Last output",
	"bg.tail.none":      "No output left",
	"bg.s":              "%ds",
	"bg.m":              "%dm",
	"bg.h":              "%dh %dm",
	"bg.h0":             "%dh",
	"bg.onhand":         "%d running in the background",
	"agent.open":        "Open its conversation",
	"agent.back":        "Back to “%s”",
	"agent.asked":       "What %s asked it",
	"agent.running":     "Working, %s",
	"agent.done":        "Done in %s",
	"agent.ended":       "%s after %s",
	"agent.loading":     "Reading its record…",
	"agent.missing":     "%s kept no record of it.",
	"agent.cut":         "Too long: %s in the middle isn't shown.",
	"agent.empty":       "Nothing from it yet.",
	"agent.readonly":    "Its own conversation, to read. To change what it does, say so in the task.",
}

func init() {
	for k, v := range zhBg {
		zh[k] = v
	}
	for k, v := range enBg {
		en[k] = v
	}
}
