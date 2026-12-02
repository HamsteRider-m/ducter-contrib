import { expect, test } from "bun:test";

// A device can come back while Switch who does it is open. The group header reads the new
// devices frame; ask for candidates again so their waits do not remain from the old one.
test("an open switch refreshes its candidates when devices change", async () => {
  const { A } = await import("../src/app.ts");
  const sent: any[] = [];
  A.send = (f) => void sent.push(f);
  A.switchFor = "";
  A.candidates.delete("t_switch");
  const devices = (state: string) =>
    ({
      t: "devices",
      devices: [{ id: "dev_mac", name: "MacBook", kind: "laptop", state, harnesses: [], abilities: [] }],
      reach: { clients: [] },
    }) as any;
  const requests = () => sent.filter((f) => f.t === "candidates" && f.taskId === "t_switch").length;

  A.receive(devices("unreachable"));
  A.openSwitch("t_switch");
  expect(requests()).toBe(1);
  A.receive({
    t: "candidates",
    taskId: "t_switch",
    candidates: [{ harness: "codex", device: "dev_mac", deviceName: "MacBook", waits: "unreachable", reason: { kind: "fit" } }],
  } as any);
  expect(A.candidates.get("t_switch")?.[0]?.waits).toBe("unreachable");

  sent.length = 0;
  A.receive(devices("awake"));
  expect(requests()).toBe(1);
  A.receive({
    t: "candidates",
    taskId: "t_switch",
    candidates: [{ harness: "codex", device: "dev_mac", deviceName: "MacBook", reason: { kind: "fit" } }],
  } as any);
  expect(A.candidates.get("t_switch")?.[0]?.waits).toBeUndefined();
  expect(A.devices?.[0]?.state).toBe("awake");

  A.openSwitch("t_switch"); // close
  sent.length = 0;
  A.receive(devices("unreachable"));
  expect(requests()).toBe(0);
  A.candidates.delete("t_switch");
});
