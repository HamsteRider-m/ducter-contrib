package i18n

// D298: the partner's first words (what they were read from, and 别再看了 /
// Stop looking) and a pasted API key, in the first run and in the
// conversation. The partner's own words for a key's result come from the
// home (packages/protocol/src/api-keys.ts keyWords). Glossary:
// design/product-model.md, "API key" and "First words".

var zhFirstWords = Table{
	"first.from":               "只看了每段对话的名字、文件夹、时间，和你在里面说的第一句与最后一句；不看代码和文件，密钥一律遮住。只在 %s 上读，除了你和你用的 AI，谁也看不到。",
	"first.from.and":           " 和 ",
	"first.here":               "这台电脑",
	"first.stop":               "不再读取",
	"first.stopped":            "好，以后不再看这些记录，看到的也忘了。",
	"first.again":              "还是看吧",
	"first.how":                "怎么知道的",
	"first.how.close":          "收起",
	"first.how.from":           "%s 的记录",
	"first.how.on":             "在 %s 上",
	"first.how.leave":          "这个文件夹别看了",
	"first.how.left":           "好，%s 以后不看了，这个也忘了。",
	"key.paste.title":          "贴一个 API 密钥，我就能开始",
	"key.paste.body":           "DeepSeek、Kimi、智谱 GLM、OpenAI、Anthropic、OpenRouter 的密钥都行。它只存在这台电脑上的 Ducter 里，不进聊天记录。",
	"key.paste.field":          "API 密钥",
	"key.paste.eg":             "sk-…",
	"key.paste.check":          "检查",
	"key.paste.checking":       "在检查…",
	"key.paste.install":        "在终端里装上 pi",
	"key.paste.instead":        "或者，贴一个 API 密钥",
	"key.paste.instead.note":   "不用订阅：按用量付费的密钥也行。",
	"key.paste.back":           "收起",
	"setup.ready.sep":          "、",
	"key.paste.check.open":     "贴密钥",
	"key.paste.failed":         "没检查成：%s",
	"key.paste.preparing":      "正在装上…",
	"key.paste.preparing.line": "密钥能用。我在这台 Mac 上装好用它要的东西，一两分钟就好。",
	"key.route.none":           "还没有密钥？",
	"key.route.go":             "去 %s 拿一个",
	"key.route.other":          "或者用 %s",
	"key.agent.line":           "或者装上 Claude Code 或 Codex，用你自己的订阅。",
	"key.agent.go":             "添一个 AI agent",
}

var enFirstWords = Table{
	"first.from":               "I read only each conversation's name, folder and time, and your first and last words in it: no code, no files, and keys stay hidden. Read only on %s; no one but you and the AI you use sees it.",
	"first.from.and":           " and ",
	"first.here":               "this computer",
	"first.stop":               "Stop looking",
	"first.stopped":            "Fine: I won't look at those records again, and I've forgotten what I saw.",
	"first.again":              "Look again",
	"first.how":                "How I know",
	"first.how.close":          "Hide",
	"first.how.from":           "%s's records",
	"first.how.on":             "on %s",
	"first.how.leave":          "Leave this folder out",
	"first.how.left":           "Fine: I'll leave %s out, and I've forgotten this one.",
	"key.paste.title":          "Paste an API key and I can start",
	"key.paste.body":           "A key from DeepSeek, Kimi, Zhipu GLM, OpenAI, Anthropic or OpenRouter works. It stays in Ducter on this computer, never in the conversation.",
	"key.paste.field":          "API key",
	"key.paste.eg":             "sk-…",
	"key.paste.check":          "Check",
	"key.paste.checking":       "Checking…",
	"key.paste.install":        "Install pi in Terminal",
	"key.paste.instead":        "Or paste an API key",
	"key.paste.instead.note":   "No subscription needed: a key you pay for by use works too.",
	"key.paste.back":           "Hide",
	"setup.ready.sep":          ", ",
	"key.paste.check.open":     "Paste a key",
	"key.paste.failed":         "The check didn't go through: %s",
	"key.paste.preparing":      "Setting up…",
	"key.paste.preparing.line": "The key works. I'm setting up what I need to use it on this Mac, a minute or two.",
	"key.route.none":           "No key yet?",
	"key.route.go":             "Get one on %s",
	"key.route.other":          "Or use %s",
	"key.agent.line":           "Or install Claude Code or Codex, on your own plan.",
	"key.agent.go":             "Add an AI agent",
}

func init() {
	for k, v := range zhFirstWords {
		zh[k] = v
	}
	for k, v := range enFirstWords {
		en[k] = v
	}
}
