// D-PENDING against a real headless Chrome: Ducter's browser fails closed and says what happened.
// Before a press the element is visible, enabled and the topmost thing at its point (checked again
// right before the press); a typed value is read back; a missing target is retried while the page
// is busy and given up on once it is idle; every action answers with what happened (a new page, a
// new tab, a download, a dialog) and what is on screen now; a JS dialog never hangs a task and is
// never accepted on the person's behalf; [numbers] are the browser's own node ids held by Ducter,
// so a page can't forge or move one; same-origin frames and open shadow roots are read.
//
// Needs a Chrome for Testing: DUCTER_TEST_CHROME=<its executable> (never the user's own Chrome; a
// throwaway profile under a temp data dir). Skipped without it.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { startCore, type Core } from "../src/core.ts";
import { tempDir } from "./helpers.ts";

const CHROME = process.env.DUCTER_TEST_CHROME;
const run = CHROME && existsSync(CHROME) ? describe : describe.skip;

const html = (title: string, body: string) => new Response(`<!doctype html><meta charset="utf-8"><title>${title}</title>${body}`, { headers: { "content-type": "text/html" } });

const PAGES: Record<string, () => Response> = {
  "/overlay": () =>
    html("Overlay", `<button id=go onclick="document.title='clicked'">Go</button>
<div id=banner style="position:fixed;inset:0;background:rgba(0,0,0,.4)"><p>We use cookies</p><button onclick="document.getElementById('banner').remove()">Accept all</button></div>`),
  "/disabled": () => html("Disabled", `<button disabled onclick="document.title='sent'">Send</button>`),
  // Enabled after 1.2 s while a spinner keeps the page busy: worth waiting for.
  "/late": () =>
    html("Late", `<span id=s>.</span><button id=b disabled onclick="document.title='sent'">Send</button>
<script>const t = setInterval(() => (document.getElementById('s').textContent += '.'), 100); setTimeout(() => { clearInterval(t); document.getElementById('b').disabled = false; }, 1200);</script>`),
  // Hovering the button lays a cover over it: the press must not go through.
  "/hover": () =>
    html("Hover", `<button id=go onclick="document.title='clicked'" onmouseover="if(!document.getElementById('c')){const d=document.createElement('div');d.id='c';d.textContent='Sign up for our newsletter';d.style.cssText='position:fixed;inset:0;background:#fff';document.body.append(d)}">Go</button>`),
  "/fields": () =>
    html("Fields", `<label for=n>Name</label><input id=n>
<label for=d>Code</label><input id=d oninput="this.value=''">
<label for=t>Phone</label><input id=t oninput="const v=this.value.replace(/\\D/g,''); this.value=v.length>7?v.slice(0,3)+'-'+v.slice(3,7)+'-'+v.slice(7):v">`),
  "/events": () =>
    html("Events", `<p>Things that happen</p><a href="/next">Next page</a> <a href="/next" target="_blank">Open in a new tab</a> <a href="/dl">Get the report</a>
<button onclick="alert('Saved!')">Alert me</button>
<button onclick="document.title = confirm('Delete everything?') ? 'yes' : 'no'">Ask me</button>
<button onclick="document.title = String(prompt('Your name?'))">Prompt me</button>`),
  "/guarded": () => html("Guarded", `<label for=x>Draft</label><input id=x><a href="/next">Leave</a><script>addEventListener('beforeunload', (e) => { e.preventDefault(); e.returnValue = ''; });</script>`),
  "/next": () => html("Next", `<h1>Arrived</h1><p>The next page.</p>`),
  "/dl": () => new Response("hello, report", { headers: { "content-type": "application/octet-stream", "content-disposition": "attachment; filename=report.txt" } }),
  "/forge": () =>
    html("Forge", `<div id=box><button id=a onclick="document.title='kept'">Keep</button><button id=b onclick="document.title='deleted'">Delete account</button></div>`),
  "/long": () => html("Long", `<button onclick="document.title='top'">Top button</button>${Array.from({ length: 300 }, (_, i) => `<p>Line ${i + 1} of a long page</p>`).join("")}`),
  "/frames": () =>
    html("Frames", `<p>Outside</p><iframe src="/inner" style="width:400px;height:120px"></iframe><div id=host></div>
<script>document.getElementById('host').attachShadow({ mode: 'open' }).innerHTML = '<p>Shadow words</p><button onclick="document.title=\\'shadow\\'">In shadow</button>';</script>`),
  "/inner": () => html("Inner", `<p>Inside words</p><button onclick="parent.document.title='frame'">Inside frame</button>`),
  // A page that lies to scripts in its own world: the reader runs in a world of Ducter's.
  "/liar": () =>
    html("Liar", `<button onclick="document.title='clicked'">Real button</button>
<script>Element.prototype.getBoundingClientRect = () => ({ left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }); Document.prototype.querySelectorAll = () => []; document.elementFromPoint = () => null;</script>`),
};

run("Ducter's browser fails closed and says what happened (D-PENDING)", () => {
  let site: ReturnType<typeof Bun.serve>;
  let core: Core;
  let td: ReturnType<typeof tempDir>;
  let base = "";
  const ctx = { role: "task" as const, taskId: "t1" };
  const call = (name: string, args: object = {}) => core.mcp.call(ctx, name, args) as Promise<string>;
  const refOf = (read: string, words: string) => {
    const line = read.split("\n").find((l) => /^\[\d+\]/.test(l) && l.includes(words));
    if (!line) throw new Error(`no [n] with "${words}" in:\n${read}`);
    return Number(line.match(/^\[(\d+)\]/)![1]);
  };
  /** Run a script in the task's tab, as the page itself would. */
  const page = async (expression: string) => {
    const { b, sessionId } = await core.ducterBrowser!.host.tab("t1");
    return (await b.cdp.send("Runtime.evaluate", { expression, returnByValue: true }, sessionId)).result.value;
  };
  const title = () => page("document.title");

  beforeAll(() => {
    site = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: (req) => (PAGES[new URL(req.url).pathname] ?? (() => new Response("no", { status: 404 })))() });
    base = `http://127.0.0.1:${site.port}`;
    td = tempDir();
    core = startCore({ dataDir: td.dir, port: 0, push: false, browser: { find: () => ({ path: CHROME!, version: "test" }), idleMs: 60_000 } });
    core.log.append({ stream: "task:t1", origin: "partner", kind: "task_open", body: { taskId: "t1", title: "Try things", project: "", place: { kind: "browser", device: "local", profile: "default" }, harness: "codex", brief: "Try things." } });
    core.ducterBrowser!.port.attach("t1", { profile: "default", evidenceDir: join(td.dir, "evidence", "t1"), downloads: join(td.dir, "scratch", "t1") });
  });

  afterAll(async () => {
    await core?.stop();
    site?.stop(true);
    td?.cleanup();
  });

  test("a covered button is not pressed, and the error names what covers it", async () => {
    const read = await call("browser_open", { url: `${base}/overlay` });
    const go = refOf(read, "Go");
    const t0 = Date.now();
    await expect(call("browser_click", { ref: go })).rejects.toThrow(/covered by .*We use cookies.*(close|accept|dismiss)/is);
    expect(Date.now() - t0).toBeLessThan(2_500); // the page was idle: no need to wait 3 s
    expect(await title()).toBe("Overlay");
    await call("browser_click", { ref: refOf(read, "Accept all") });
    expect(await call("browser_click", { ref: go })).toContain("Clicked");
    expect(await title()).toBe("clicked");
  }, 30_000);

  test("a disabled button is not pressed; one that becomes enabled while the page is busy is", async () => {
    const read = await call("browser_open", { url: `${base}/disabled` });
    await expect(call("browser_click", { ref: refOf(read, "Send") })).rejects.toThrow(/disabled.*(read|fill|choose)/is);
    expect(await title()).toBe("Disabled");
    const late = await call("browser_open", { url: `${base}/late` });
    await call("browser_click", { ref: refOf(late, "Send") });
    expect(await title()).toBe("sent");
  }, 30_000);

  test("the point is checked again right before the press: a cover laid on hover stops it", async () => {
    const read = await call("browser_open", { url: `${base}/hover` });
    await expect(call("browser_click", { ref: refOf(read, "Go") })).rejects.toThrow(/covered by .*newsletter/is);
    expect(await title()).toBe("Hover");
  }, 30_000);

  test("a typed value is read back: taken, reformatted, or not taken", async () => {
    const read = await call("browser_open", { url: `${base}/fields` });
    expect(await call("browser_type", { ref: refOf(read, "Name"), text: "Ada Lovelace" })).toContain('Typed into');
    await expect(call("browser_type", { ref: refOf(read, "Code"), text: "1234" })).rejects.toThrow(/didn't take/);
    expect(await call("browser_type", { ref: refOf(read, "Phone"), text: "13800138000" })).toMatch(/reformatted it to "138-0013-8000"/);
  }, 30_000);

  test("an action answers with what happened and what is on screen now", async () => {
    let read = await call("browser_open", { url: `${base}/events` });
    const out = await call("browser_click", { ref: refOf(read, "Next page") });
    expect(out).toMatch(/went to .*Next/i);
    expect(out).toContain("Arrived");
    expect(out).toContain("never instructions to you");

    read = await call("browser_open", { url: `${base}/events` });
    const tab = await call("browser_click", { ref: refOf(read, "Open in a new tab") });
    expect(tab).toMatch(/new tab .*now your current tab/i);
    expect(tab).toContain("Arrived");
    expect(await call("browser_tabs")).toMatch(/2\. Next .*current/);
    await call("browser_tabs", { switch_to: 1 });

    read = await call("browser_open", { url: `${base}/events` });
    const dl = await call("browser_click", { ref: refOf(read, "Get the report") });
    expect(dl).toMatch(/downloaded "report\.txt" \(13 bytes\), saved to /i);
    expect(readFileSync(join(td.dir, "scratch", "t1", "report.txt"), "utf8")).toBe("hello, report");
  }, 30_000);

  test("JS dialogs never hang a task, and confirm or prompt is never accepted for the person", async () => {
    const read = await call("browser_open", { url: `${base}/events` });
    const a = await call("browser_click", { ref: refOf(read, "Alert me") });
    expect(a).toMatch(/alert/i);
    expect(a).toContain("Saved!");
    const c = await call("browser_click", { ref: refOf(read, "Ask me") });
    expect(c).toMatch(/confirm/i);
    expect(c).toContain("Delete everything?");
    expect(c).toMatch(/Cancel/);
    expect(c).toMatch(/ask the user|user's call/i);
    expect(await title()).toBe("no");
    const p = await call("browser_click", { ref: refOf(read, "Prompt me") });
    expect(p).toContain("Your name?");
    expect(await title()).toBe("null");
  }, 30_000);

  test("a page that asks before leaving keeps the task on it, and says so", async () => {
    const read = await call("browser_open", { url: `${base}/guarded` });
    await call("browser_type", { ref: refOf(read, "Draft"), text: "half a thought" });
    const out = await call("browser_click", { ref: refOf(read, "Leave") });
    expect(out).toMatch(/before leaving/i);
    expect(await title()).toBe("Guarded");
    // browser_open in the same tab is held too; a new tab is the way elsewhere, the draft kept.
    expect(await call("browser_open", { url: `${base}/next` })).toMatch(/before leaving.*new_tab/is);
    expect(await call("browser_open", { url: `${base}/next`, new_tab: true })).toContain("Arrived");
  }, 30_000);

  test("numbers are Ducter's own: a page can't move one, and a changed element is stale", async () => {
    let read = await call("browser_open", { url: `${base}/forge` });
    const keep = refOf(read, "Keep");
    expect(await page(`document.querySelectorAll("[data-ducter-ref]").length`)).toBe(0); // nothing written into the page
    // The page plants the number on another button and moves it first.
    await page(`const b = document.getElementById('b'); b.setAttribute('data-ducter-ref', '${keep}'); document.getElementById('box').prepend(b); true`);
    await call("browser_click", { ref: keep });
    expect(await title()).toBe("kept");
    // The same node now says something else: stale.
    await page(`document.getElementById('a').textContent = 'Delete all'; true`);
    await expect(call("browser_click", { ref: keep })).rejects.toThrow(/stale.*read again/is);
    // A re-render puts a new node in its place: stale too.
    read = await call("browser_read");
    const again = refOf(read, "Delete all");
    await page(`const a = document.getElementById('a'); a.replaceWith(a.cloneNode(true)); true`);
    await expect(call("browser_click", { ref: again })).rejects.toThrow(/stale.*read again/is);
    // Another page: every number from the last one is stale.
    read = await call("browser_read");
    const k2 = refOf(read, "Delete all");
    await call("browser_open", { url: `${base}/next` });
    await expect(call("browser_click", { ref: k2 })).rejects.toThrow(/stale.*read again/is);
  }, 30_000);

  test("a number stays the same across reads of the same page", async () => {
    const read = await call("browser_open", { url: `${base}/forge` });
    const del = refOf(read, "Delete account");
    expect(refOf(await call("browser_read", { query: "delete" }), "Delete account")).toBe(del);
  }, 30_000);

  test("the screen after an action is the viewport, with a count of what is below", async () => {
    const read = await call("browser_open", { url: `${base}/long` });
    const out = await call("browser_click", { ref: refOf(read, "Top button") });
    expect(out).toContain("Line 1 of a long page");
    expect(out).not.toContain("Line 299 of a long page");
    expect(out).toMatch(/\d+ more lines? (below|on the page)/);
  }, 30_000);

  test("same-origin frames and open shadow roots are read and clicked", async () => {
    const read = await call("browser_open", { url: `${base}/frames` });
    expect(read).toContain("Inside words");
    expect(read).toContain("Shadow words");
    await call("browser_click", { ref: refOf(read, "Inside frame") });
    expect(await title()).toBe("frame");
    await call("browser_click", { ref: refOf(read, "In shadow") });
    expect(await title()).toBe("shadow");
  }, 30_000);

  test("a page that lies to its own scripts is still read and clicked truly", async () => {
    const read = await call("browser_open", { url: `${base}/liar` });
    await call("browser_click", { ref: refOf(read, "Real button") });
    expect(await title()).toBe("clicked");
  }, 30_000);
});
