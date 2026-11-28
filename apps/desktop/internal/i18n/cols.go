package i18n

// D685 (D677 (2), research/249 §root cause 2): two or three tasks side by side. The head's
// reversed chip 「旁边还有 n 个」, the columns' close, 旁边打开 / Open beside, and the two keys.
// The web mirrors this table (apps/web/src/i18n-cols.ts; apps/web/test/words.test.ts keeps them
// equal where it lists a group).

var zhCols = Table{
	"cols.more.one":   "旁边还有 1 个",
	"cols.more":       "旁边还有 %d 个",
	"cols.more.about": "把折起来的任务展开成一排",
	"cols.tabs":       "并排打开的任务",
	"cols.close":      "关掉这一栏",
	"cols.open":       "旁边打开",
	"keys.cols":       "在并排的任务间切换",
	"keys.beside":     "在旁边打开下一个",
}

var enCols = Table{
	"cols.more.one":   "1 more beside",
	"cols.more":       "%d more beside",
	"cols.more.about": "Open the folded tasks as a row",
	"cols.tabs":       "Tasks open side by side",
	"cols.close":      "Close this column",
	"cols.open":       "Open beside",
	"keys.cols":       "Move between side-by-side tasks",
	"keys.beside":     "Open the next one beside",
}

func init() {
	for k, v := range zhCols {
		zh[k] = v
	}
	for k, v := range enCols {
		en[k] = v
	}
}
