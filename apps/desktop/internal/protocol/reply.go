package protocol

// ReplyRef (D236): what the user picked to answer when they replied to one
// message (回复 / Reply). The client names only the message; core fills the
// rest from the Log when it logs the reply. Mirrors packages/protocol ReplyRef.
type ReplyRef struct {
	Seq        int64      `json:"seq"`  // the channel event replied to
	From       string     `json:"from"` // "you" | "partner"
	Kind       string     `json:"kind"` // "message" | "question" | "find" | "task"
	Quote      string     `json:"quote"`
	Part       bool       `json:"part,omitempty"`    // a part the user picked
	Clipped    bool       `json:"clipped,omitempty"` // its words go on past the quote
	TS         string     `json:"ts"`
	TaskIDs    []string   `json:"taskIds,omitempty"`
	DecisionID string     `json:"decisionId,omitempty"`
	Answers    bool       `json:"answers,omitempty"` // it answered that open question
	FindID     string     `json:"findId,omitempty"`
	Media      []MediaRef `json:"media,omitempty"`
	Ask        *int       `json:"ask,omitempty"` // D430: one line under the person's message
	// Subject (#329) is one task's card under the message (D653): its key,
	// the state and the line it said; TaskIDs is its task.
	Subject string `json:"subject,omitempty"`
	State   string `json:"state,omitempty"`
	Line    string `json:"line,omitempty"`
}

// ReplyWant (D236): a client's half of a reply: the message, and a find or a
// part of its words in it.
type ReplyWant struct {
	Seq    int64  `json:"seq"`
	FindID string `json:"findId,omitempty"`
	Part   string `json:"part,omitempty"`
	// Ask (D430): 回复这一条 / Reply to this one: a line under the person's
	// message, by its index.
	Ask *int `json:"ask,omitempty"`
	// Subject (#329): one task's card under the message (D653), by its key.
	Subject string `json:"subject,omitempty"`
}

// ReplyQuote is how many characters of a message a reply carries.
const ReplyQuote = 200
