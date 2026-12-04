// D-PENDING (the hello in the viewer's language): a message as this client reads it. Words the
// home's code wrote (the hello, the answer to a look, the canThink line) carry a rendering per
// language; this interface's is shown, so the hello is in the person's language whatever language
// the first client to open the home had, and it follows when the interface's language changes.
// The model's own words come back unchanged.
import { shownIn, type Bodies } from "@ducter/protocol";
import { A } from "./app.ts";

export function shownAi(ai: Bodies["ai_msg"]): Bodies["ai_msg"];
export function shownAi(ai: Bodies["ai_msg"] | undefined): Bodies["ai_msg"] | undefined;
export function shownAi(ai: Bodies["ai_msg"] | undefined): Bodies["ai_msg"] | undefined {
  return ai && shownIn(ai, A.L.locale);
}
