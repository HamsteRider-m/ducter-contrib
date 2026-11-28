package hints

import "time"

// SeenSince is when this Mac started keeping track of new results (D244),
// set the first time it is asked: a finish before it is never new.
func (l *Local) SeenSince(now time.Time) string {
	if l == nil {
		return ""
	}
	if l.st.SeenSince == "" {
		l.st.SeenSince = now.UTC().Format(time.RFC3339Nano)
		l.save()
	}
	return l.st.SeenSince
}

// SeenAt is the task's card time when it was last open on this Mac.
func (l *Local) SeenAt(taskID string) string {
	if l == nil {
		return ""
	}
	return l.st.Seen[taskID]
}

// MarkSeen remembers the task's card time as seen; keep says which tasks
// are still around, so the rest are forgotten once there are many.
func (l *Local) MarkSeen(taskID, at string, keep func(string) bool) {
	if l == nil || at == "" || l.st.Seen[taskID] == at {
		return
	}
	if l.st.Seen == nil {
		l.st.Seen = map[string]string{}
	}
	l.st.Seen[taskID] = at
	if keep != nil && len(l.st.Seen) > 300 {
		for id := range l.st.Seen {
			if !keep(id) {
				delete(l.st.Seen, id)
			}
		}
	}
	l.save()
}

// Folded says whether the By project group is folded on this Mac.
func (l *Local) Folded(group string) bool {
	if l == nil {
		return false
	}
	for _, g := range l.st.Folded {
		if g == group {
			return true
		}
	}
	return false
}

// SetFolded folds or unfolds a By project group.
func (l *Local) SetFolded(group string, on bool) {
	if l == nil {
		return
	}
	var out []string
	for _, g := range l.st.Folded {
		if g != group {
			out = append(out, g)
		}
	}
	if on {
		out = append(out, group)
	}
	l.st.Folded = out
	l.save()
}

// BenchWidth is the workbench's dragged width, or 0.
func (l *Local) BenchWidth() float32 {
	if l == nil {
		return 0
	}
	return l.st.BenchWidth
}

// Beside are the opened tasks standing side by side (D685, D677 (2)), in order.
func (l *Local) Beside() []string {
	if l == nil {
		return nil
	}
	return append([]string(nil), l.st.Beside...)
}

// SetBeside keeps the opened tasks standing side by side; at most three, in order.
func (l *Local) SetBeside(ids []string) {
	if l == nil {
		return
	}
	if len(ids) > 3 {
		ids = ids[len(ids)-3:]
	}
	if len(ids) == len(l.st.Beside) {
		same := true
		for i := range ids {
			if ids[i] != l.st.Beside[i] {
				same = false
				break
			}
		}
		if same {
			return
		}
	}
	l.st.Beside = append([]string(nil), ids...)
	l.save()
}

// SetBenchWidth keeps the workbench's width.
func (l *Local) SetBenchWidth(w float32) {
	if l == nil {
		return
	}
	l.st.BenchWidth = w
	l.save()
}

// BoardList says whether this Mac looks at Tasks as 列表 / List (D662); never by itself.
func (l *Local) BoardList() bool { return l != nil && l.st.BoardMode == "list" }

// SetBoardList keeps the way of looking on this Mac.
func (l *Local) SetBoardList(on bool) {
	if l == nil {
		return
	}
	l.st.BoardMode = ""
	if on {
		l.st.BoardMode = "list"
	}
	l.save()
}

// BgTrayShut says whether the opened task's background tray is folded (D521).
func (l *Local) BgTrayShut() bool { return l != nil && l.st.BgTray == "shut" }

// SetBgTrayShut keeps whether the background tray is folded.
func (l *Local) SetBgTrayShut(shut bool) {
	if l == nil {
		return
	}
	l.st.BgTray = ""
	if shut {
		l.st.BgTray = "shut"
	}
	l.save()
}

// ScreensBoth says whether the Phone page shows its screens side by side.
func (l *Local) ScreensBoth() bool { return l != nil && l.st.Screens == "both" }

// SetScreensBoth keeps the Phone page's choice.
func (l *Local) SetScreensBoth(on bool) {
	if l == nil {
		return
	}
	l.st.Screens = ""
	if on {
		l.st.Screens = "both"
	}
	l.save()
}
