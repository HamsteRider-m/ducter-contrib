//go:build !windows

package update

import (
	"os"
	"os/exec"
	"path/filepath"
	"testing"
)

// The platform pieces moved behind build tags (#270, research/256) keep their behaviour here.
func TestSysUnixPieces(t *testing.T) {
	if !pidAlive(os.Getpid()) {
		t.Fatal("this process isn't alive")
	}
	c := exec.Command("true")
	if err := c.Run(); err != nil {
		t.Fatal(err)
	}
	if pidAlive(c.Process.Pid) {
		t.Fatal("a reaped process is alive")
	}
	dir := t.TempDir()
	sub := filepath.Join(dir, "a")
	if err := os.Mkdir(sub, 0o755); err != nil {
		t.Fatal(err)
	}
	if !sameVolume(dir, sub) {
		t.Fatal("a folder and its child are on one volume")
	}
	if sameVolume(dir, filepath.Join(dir, "missing")) {
		t.Fatal("a missing path is never on the same volume")
	}
	if !writable(sub) {
		t.Fatal("the person's own folder is writable")
	}
	if a := detached(); a == nil || !a.Setpgid {
		t.Fatal("the swap script runs in its own process group")
	}
}
