package i18n

import (
	"embed"
	"io/fs"

	mygoi18n "github.com/egoist/mygo/i18n"
	// MyGo's own words (its menus' roles, text fields' and Markdown's
	// menus, dialogs, the code and diff viewers) in Chinese; English is
	// always linked.
	_ "github.com/egoist/mygo/locales/zh-Hans"

	"github.com/wey-gu/ducter/apps/desktop/internal/lang"
)

// mygoFiles changes some of MyGo's own words to Ducter's (#377): keys
// "mygo.<key>", read before MyGo's own catalog. Only where the glossary
// (design/product-model.md) says otherwise than MyGo's zh-Hans: the
// conversation's menu says 拷贝 / 已拷贝 (D254), as macOS's Edit menu does,
// where MyGo says 复制.
//
//go:embed mygo/*.json
var mygoFiles embed.FS

func init() {
	sub, err := fs.Sub(mygoFiles, "mygo")
	if err != nil {
		panic(err)
	}
	c, err := mygoi18n.NewCatalog(sub, "en")
	if err != nil {
		panic(err)
	}
	mygoi18n.Register(c)
}

// MyGoLocale is the MyGo language tag for a Ducter language: what
// mygo.App.SetLocale and a ui.Tester's SetLocale take, so MyGo's own words
// follow Ducter's language.
func MyGoLocale(l Lang) string {
	return lang.Words(map[string]string{"zh": "zh-Hans", "en": "en"}, string(l))
}
