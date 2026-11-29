// D534/#295: a leading `/command` the person typed stays the message's first word. A note that
// would otherwise sit before their words (what the user changed in the workbench, what waits for
// the next turn: the save ask, the brief and progress after a compaction, a fresh session's seed)
// goes after them instead — the same rule direct.ts's withDirectNote keeps for its own footer.
// design/mentions.md "What it is not": no command is offered that would reach the agent as plain
// words when the person meant a command; a / that was typed must arrive as a /.
//
// Returns the note alone for empty words (nothing of the person's to keep first).
export function slashKeepsFirst(words: string, note: string, sep = "\n\n"): string {
  if (!words.trim()) return note;
  return words.trimStart().startsWith("/") ? `${words}${sep}${note}` : `${note}${sep}${words}`;
}