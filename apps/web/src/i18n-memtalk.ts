// D-PENDING: the conversation's summaries in the person's Nowledge Mem, opt-in (glossary:
// design/product-model.md). The same keys and words as the Mac (apps/desktop/internal/i18n/memtalk.go).
export const memTalkWords: { zh: Record<string, string>; en: Record<string, string> } = {
  zh: {
    // Settings › 记忆 › Nowledge Mem
    "memtalk.row": "让你别的 AI 也能找到我们聊过的",
    "memtalk.row.line": "每聊完一段，把这段的摘要存进你的 Nowledge Mem，聊天记录本身不存。有别人说的话、或者像有密钥的那段，留在这儿。",
    "said.memtalk.on": "好，从现在起每聊完一段，我把摘要存进你的 Nowledge Mem，你别的 AI 搜得到。之前聊的不放进去。",
    "said.memtalk.off": "好，不再存了。已经存进去的还在 Nowledge Mem 里；要删，就在 Nowledge Mem 里删掉来自 Ducter 的那些对话。",
    // The one offer, under the first 想起了 line from another AI tool.
    "memtalk.offer": "反过来也行：让你别的 AI 也能找到我们聊过的。只存摘要，不存聊天记录。",
    "memtalk.offer.go": "打开",
    "memtalk.offer.no": "不用了",
    "memtalk.offer.done": "打开了。在 设置 › 记忆 里随时能关。",
  },
  en: {
    "memtalk.row": "Let your other AI tools find what we talk about",
    "memtalk.row.line": "After each part of our conversation, its summary goes to your Nowledge Mem; the chat itself never does. A part with someone else's words, or anything like a key, stays here.",
    "said.memtalk.on": "Got it: from now on, after each part of our talk I'll put its summary in your Nowledge Mem, where your other AI tools can find it. What we said before stays here.",
    "said.memtalk.off": "Got it: nothing more goes. What's already there stays in Nowledge Mem; to remove it, delete the conversations from Ducter there.",
    "memtalk.offer": "It works the other way too: let your other AI tools find what we talk about. Only summaries go, never the chat itself.",
    "memtalk.offer.go": "Turn on",
    "memtalk.offer.no": "No thanks",
    "memtalk.offer.done": "Turned on. Turn it off any time in Settings › Memory.",
  },
};
