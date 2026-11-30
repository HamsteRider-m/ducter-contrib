// #307 (D-PENDING): 引用 / Quote, parts of messages quoted into the composer with a note each
// (quotes.tsx, design/remarks.md). The Mac's phase 1b mirrors these when it draws them.
export const quoteWords: { zh: Record<string, string>; en: Record<string, string> } = {
  zh: {
    "quote.action": "引用",
    "quote.note.place": "说说这段（可以不写）",
    "quote.chips": "引用的几段",
    "quote.remove": "去掉这段引用",
    "quote.clear": "清空",
    "quote.clear.about": "清空全部引用",
    "quote.max": "一次最多引用 8 段",
  },
  en: {
    "quote.action": "Quote",
    "quote.note.place": "About this part (optional)",
    "quote.chips": "Quoted parts",
    "quote.remove": "Remove this quote",
    "quote.clear": "Clear",
    "quote.clear.about": "Clear all quotes",
    "quote.max": "Up to 8 quotes at a time",
  },
};
