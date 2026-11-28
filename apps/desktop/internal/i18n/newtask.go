package i18n

// 开一个任务 / New task (D128, design/new-task.md): the card, On hand's
// grouping by project, and the opened task's Changes header. Its own
// table, folded into zh and en by init. The phone (apps/web/src/i18n.ts)
// uses the same keys for the same words.

var zhNewTask = Table{
	"newtask.button":         "新建",
	"task.brief.you":         "你交给它的",
	"newtask.menu":           "新建…",
	"newtask.title":          "新建",
	"newtask.where":          "在哪儿做",
	"newtask.who":            "谁来做",
	"newtask.what":           "做什么",
	"newtask.nowhere":        "不用文件夹",
	"newtask.placeholder":    "想让它做什么？",
	"newtask.verbatim":       "你写的话会原样交给它",
	"newtask.suggested":      "推荐",
	"newtask.picked":         "%s，是你选的",
	"newtask.loading":        "稍等…",
	"newtask.nobody":         "现在没有 AI agent 能接这个任务。",
	"newtask.branch.title":   "从哪个分支开始",
	"newtask.branch.default": "默认",
	// D202: under the chosen agent, its model and its reasoning effort.
	"newtask.pickwho":        "选谁来做",
	"newtask.model":          "模型",
	"newtask.effort":         "思考深度",
	"newtask.effort.default": "默认",
	"effort.none":            "不思考",
	"effort.minimal":         "最少",
	"effort.low":             "低",
	"effort.medium":          "中",
	"effort.high":            "高",
	"effort.xhigh":           "很高",
	"effort.max":             "最高",
	"effort.ultra":           "极限",
	"newtask.cancel":         "取消",
	"newtask.start":          "开始",
	"newtask.starting":       "在交给它…",
	"newtask.err.empty":      "先写一句要它做什么。",
	"newtask.err.conn":       "还没连上 Ducter，连上了再新建。",
	"newtask.err.no_agent":   "现在没有 AI agent 能接这个任务。",
	"newtask.err.not_repo":   "这个文件夹不是 git 仓库。",

	"newtask.err.ducter_data": "这是 Ducter 自己放数据的文件夹，任务不在这里做。换一个文件夹，或者选「不用文件夹」。", // D207

	"newtask.err.offline":        "那台设备现在连不上。",
	"newtask.err.failed":         "没能开始：%s",
	"newtask.err.failed.bare":    "没能开始",
	"newtask.err.unknown":        "没能开始，再试一次？",
	"onhand.by.state":            "按状态",
	"onhand.by.project":          "按项目",
	"onhand.by":                  "怎么排",
	"onhand.other":               "不在项目里",
	"onhand.computers":           "电脑上的事",
	"onhand.more":                "更多",
	"onhand.project.menu":        "%s 的项目选项",
	"onhand.project.new":         "在 %s 开一个任务",
	"onhand.project.rename":      "改名",
	"onhand.project.rename.undo": "恢复原名",
	"onhand.project.rename.ph":   "项目名字",
	"onhand.project.merge":       "合并到…",
	"onhand.project.merge.into":  "合并到 %s",
	"onhand.project.unmerge":     "取消合并",
	"onhand.project.hide":        "隐藏",
	"onhand.project.show":        "显示",
	"onhand.project.pin":         "置顶",
	"onhand.project.unpin":       "取消置顶",
	"onhand.newhere":             "在这儿新建",
}

var enNewTask = Table{
	"newtask.button":         "New task",
	"task.brief.you":         "What you asked for",
	"newtask.menu":           "New Task…",
	"newtask.title":          "New task",
	"newtask.where":          "Where",
	"newtask.who":            "Who does it",
	"newtask.what":           "What",
	"newtask.nowhere":        "No folder",
	"newtask.placeholder":    "What should it do?",
	"newtask.verbatim":       "It gets your words as you wrote them",
	"newtask.suggested":      "Suggested",
	"newtask.picked":         "%s; you picked it",
	"newtask.loading":        "One moment…",
	"newtask.nobody":         "No AI agent can take this right now.",
	"newtask.branch.title":   "Start from which branch",
	"newtask.branch.default": "default",
	"newtask.pickwho":        "Pick who",
	"newtask.model":          "Model",
	"newtask.effort":         "Effort",
	"newtask.effort.default": "Default",
	"effort.none":            "None",
	"effort.minimal":         "Minimal",
	"effort.low":             "Low",
	"effort.medium":          "Medium",
	"effort.high":            "High",
	"effort.xhigh":           "Extra high",
	"effort.max":             "Max",
	"effort.ultra":           "Ultra",
	"newtask.cancel":         "Cancel",
	"newtask.start":          "Start",
	"newtask.starting":       "Starting…",
	"newtask.err.empty":      "Say what it should do first.",
	"newtask.err.conn":       "Not connected to Ducter yet. Try again once it is.",
	"newtask.err.no_agent":   "No AI agent can take this right now.",
	"newtask.err.not_repo":   "That folder isn't a git repository.",

	"newtask.err.ducter_data": "That is where Ducter keeps its own data, so no task works there. Pick another folder, or No folder.", // D207

	"newtask.err.offline":        "That device can't be reached right now.",
	"newtask.err.failed":         "It didn't start: %s",
	"newtask.err.failed.bare":    "It didn't start",
	"newtask.err.unknown":        "It didn't start. Try again?",
	"onhand.by.state":            "By state",
	"onhand.by.project":          "By project",
	"onhand.by":                  "Group by",
	"onhand.other":               "Not in a project",
	"onhand.computers":           "On your computers",
	"onhand.more":                "More",
	"onhand.project.menu":        "Project options for %s",
	"onhand.project.new":         "New task in %s",
	"onhand.project.rename":      "Rename",
	"onhand.project.rename.undo": "Undo rename",
	"onhand.project.rename.ph":   "Project name",
	"onhand.project.merge":       "Merge into…",
	"onhand.project.merge.into":  "Merge into %s",
	"onhand.project.unmerge":     "Undo merge",
	"onhand.project.hide":        "Hide",
	"onhand.project.show":        "Show",
	"onhand.project.pin":         "Pin",
	"onhand.project.unpin":       "Unpin",
	"onhand.newhere":             "New task here",
}

func init() {
	for k, v := range zhNewTask {
		zh[k] = v
	}
	for k, v := range enNewTask {
		en[k] = v
	}
}
