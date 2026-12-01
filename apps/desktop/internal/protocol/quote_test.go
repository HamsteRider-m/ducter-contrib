package protocol

import (
	"encoding/json"
	"strings"
	"testing"
)

// D737 (#307): the Mac sends quotes in the web's shape, and cuts and labels
// them by quote.ts's rules.
func TestSendQuotesShape(t *testing.T) {
	b, _ := json.Marshal(Send{T: "send", Text: "", ClientID: "c1", Quotes: []QuoteWant{{ID: "q1", Seq: 812, Part: "migrate all endpoints in week 1", Note: "split into two phases"}, {ID: "q2", Seq: 815, FindID: "f1", Part: "keep the cache"}}})
	want := `{"t":"send","text":"","clientId":"c1","quotes":[{"id":"q1","seq":812,"part":"migrate all endpoints in week 1","note":"split into two phases"},{"id":"q2","seq":815,"findId":"f1","part":"keep the cache"}]}`
	if string(b) != want {
		t.Fatalf("send:\n got %s\nwant %s", b, want)
	}
	var m UserMsg
	if err := json.Unmarshal([]byte(`{"text":"x","quotes":[{"n":1,"id":"q1","seq":812,"from":"partner","kind":"message","quote":"a\n  b","ts":"t","found":false,"code":true,"note":"n"}]}`), &m); err != nil {
		t.Fatal(err)
	}
	if len(m.Quotes) != 1 || m.Quotes[0].Found || !m.Quotes[0].Code || m.Quotes[0].Quote != "a\n  b" || m.Quotes[0].Note != "n" {
		t.Fatalf("user_msg quotes: %+v", m.Quotes)
	}
}

func TestClipPartAndLabel(t *testing.T) {
	long := strings.Repeat("word ", 200)
	got, cut := ClipPart(long, QuoteMax, false)
	if !cut || !strings.HasSuffix(got, "…") || len([]rune(got)) > QuoteMax {
		t.Fatalf("long prose: %d %v %q", len([]rune(got)), cut, got[len(got)-12:])
	}
	if strings.Contains(got, "wor…") {
		t.Errorf("cut mid-word: %q", got[len(got)-12:])
	}
	zh := strings.Repeat("中文没有空格", 120)
	if got, cut := ClipPart(zh, 50, false); !cut || len([]rune(got)) != 50 {
		t.Errorf("cjk cut: %d %q", len([]rune(got)), got)
	}
	code := "\n  if x {\n    y()\n  }\n\n"
	if got, cut := ClipPart(code, QuoteMax, true); cut || got != "  if x {\n    y()\n  }" {
		t.Errorf("code kept lines: %q", got)
	}
	if got, _ := ClipPart("a\n  b", QuoteMax, false); got != "a b" {
		t.Errorf("prose flattened: %q", got)
	}
	if got := QuoteLabel("迁移全部接口", "zh"); got != "「迁移全部接口」" {
		t.Errorf("zh label %q", got)
	}
	if got := QuoteLabel("keep the cache", "en"); got != "“keep the cache”" {
		t.Errorf("en label %q", got)
	}
	if got := QuoteLabel(long, "en"); len([]rune(got)) > QuoteLabelMax {
		t.Errorf("label too long: %d", len([]rune(got)))
	}
}

// #294 Phase 3: the home's live_point answer is read with its pin and box.
func TestLivePointFrame(t *testing.T) {
	f, err := DecodeServerFrame([]byte(`{"t":"live_point","id":"lv1","pin":"b1","point":{"id":"b1","selector":"button.buy","role":"button","name":"Add to cart","attrs":{},"text":"Add to cart","html":"<button>","note":"","page":{"url":"https://shop.example.com/p/1","route":"/p/1","viewport":"1280×800","in":"browser"}},"box":{"x":0.1,"y":0.2,"w":0.3,"h":0.05}}`))
	if err != nil {
		t.Fatal(err)
	}
	if f.LivePoint == nil || f.LivePoint.Point == nil || f.LivePoint.Point.Page == nil || f.LivePoint.Point.Page.In != "browser" || f.LivePoint.Box == nil || f.LivePoint.Box.W != 0.3 {
		t.Fatalf("live_point: %+v", f.LivePoint)
	}
	// The pin goes back out whole (its page too) with the task's words.
	b, _ := json.Marshal(TaskSend{T: "task_send", TaskID: "t1", Text: "", Points: []AppPoint{*f.LivePoint.Point}})
	if !strings.Contains(string(b), `"points":[{"id":"b1"`) || !strings.Contains(string(b), `"in":"browser"`) {
		t.Fatalf("task_send: %s", b)
	}
}
