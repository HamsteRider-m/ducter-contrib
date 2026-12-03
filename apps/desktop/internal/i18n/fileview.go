package i18n

// D239: the file viewer, a file a task showed read inside Ducter. The same
// keys and words as the web client (apps/web/src/i18n-fileview.ts); the
// Mac adds 在 Mac 上打开 / Open on this Mac for a kind it can't show.

var zhFile = Table{
	"media.file":     "文件",
	"file.save":      "存一份",
	"file.savePdf":   "存 PDF", // D439
	"doc.lead":       "看过每一页",
	"file.source":    "看原文",
	"file.formatted": "看排版",
	"file.lines":     "%d 行",
	"file.cut":       "这里只显示了前 %s。存一份就能看到全部。",
	"file.rowsCut":   "这里只显示了前 %d 行。存一份就能看到全部。",
	"file.none.mac":  "这种文件在 Ducter 里还打不开。可以用这台 Mac 上的应用看，或者存一份。",
	"file.none.kept": "这种文件在 Ducter 里不会打开，只原样存着。存一份，用你自己的应用看。",
	"file.openMac":   "在 Mac 上打开",
	"file.loading":   "正在打开…",
	"file.failed":    "没能打开这个文件。",
	// D356: a link to a file on the home or a worker, and why it didn't open.
	"file.link.missing":     "这个文件已经不在了。",
	"file.link.outside":     "这个文件不在任何一个任务自己的文件夹里，Ducter 不会打开它。",
	"file.link.too_big":     "这个文件超过 25 MB，在这里打不开。",
	"file.link.offline":     "这个文件所在的电脑现在连不上。",
	"file.link.unsupported": "这个 Ducter 还打不开链接里的文件。更新以后再试。",
	// D242
	"file.pages":            "%d 页",
	"file.pages.one":        "1 页",
	"file.page.outside":     "这个页面有些部分在网上或别的文件里，这里不加载。",
	"file.page":             "第 %d 页",
	"file.pdfFailed.mac":    "这个 PDF 在这里画不出来。可以用这台 Mac 上的应用看，或者存一份。",
	"file.find":             "查找",
	"file.find.key":         "查找（%s）",
	"file.find.placeholder": "在这个文件里找",
	"file.find.count":       "%d / %d",
	"file.find.none":        "没找到",
	"file.find.prev":        "上一个",
	"file.find.next":        "下一个",
	"code.block":            "代码",
	// D567: the viewer takes the whole window, and gives it back.
	"file.fill":       "铺满",
	"file.fill.key":   "铺满（%s）",
	"file.unfill":     "还原大小",
	"file.unfill.key": "还原大小（%s）",
}

var enFile = Table{
	"media.file":            "File",
	"file.save":             "Save a copy",
	"file.savePdf":          "Save the PDF", // D439
	"doc.lead":              "Every page checked",
	"file.source":           "Show source",
	"file.formatted":        "Show formatted",
	"file.lines":            "%d lines",
	"file.cut":              "Showing the first %s here. Save a copy to see all of it.",
	"file.rowsCut":          "Showing the first %d rows here. Save a copy to see all of it.",
	"file.none.mac":         "Ducter can't open this kind of file yet. Open it in an app on this Mac, or save a copy.",
	"file.none.kept":        "Ducter never opens this kind of file; it keeps it as it is. Save a copy and open it in your own app.",
	"file.openMac":          "Open on this Mac",
	"file.loading":          "Opening…",
	"file.failed":           "Couldn't open this file.",
	"file.link.missing":     "This file isn't there any more.",
	"file.link.outside":     "This file isn't in any task's own folders, so Ducter won't open it.",
	"file.link.too_big":     "This file is over 25 MB, too big to open here.",
	"file.link.offline":     "The computer this file is on can't be reached right now.",
	"file.link.unsupported": "This Ducter can't open linked files yet. Update it and try again.",
	// D242
	"file.pages":            "%d pages",
	"file.pages.one":        "1 page",
	"file.page.outside":     "Some parts of this page are on the web or in other files and don't load here.",
	"file.page":             "Page %d",
	"file.pdfFailed.mac":    "This PDF can't be drawn here. Open it in an app on this Mac, or save a copy.",
	"file.find":             "Find",
	"file.find.key":         "Find (%s)",
	"file.find.placeholder": "Find in this file",
	"file.find.count":       "%d of %d",
	"file.find.none":        "No matches",
	"file.find.prev":        "Previous",
	"file.find.next":        "Next",
	"code.block":            "Code",
	"file.fill":             "Fill the window",
	"file.fill.key":         "Fill the window (%s)",
	"file.unfill":           "Restore size",
	"file.unfill.key":       "Restore size (%s)",
}

func init() {
	for k, v := range zhFile {
		zh[k] = v
	}
	for k, v := range enFile {
		en[k] = v
	}
}
