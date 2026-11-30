// D704 (#294, HamsteRider-m): the real point bridge, run in headless
// Chrome. appDocument's script runs in the page; this test drives it exactly as
// the host would: turns 点选 on, hovers, taps three spots (one with a generated
// id, one with a long text), presses Esc (and once while "composing"), and reads
// back the pins the page posted — the compact selector with generated ids
// skipped, the role and accessible name, the allowlisted attributes, the text
// and html excerpts at their caps, the note. The hover outline and pins live in
// a closed shadow root on the page's own tokens (checked by the host's presence
// and position here; the look is the shots' business).
import { expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { APP_POINT_HTML_MAX, APP_POINT_TEXT_MAX, appDocument } from "@ducter/protocol";

const CHROME = [
  process.env.CHROME_PATH,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  `${homedir()}/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`,
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
].find((p): p is string => !!p && existsSync(p));

const DRIVER = `
var wins=[],out=null;
window.addEventListener("message",function(e){if(e.data&&e.data.ducterApp&&(e.data.t==="point"||e.data.t==="pointEnd"))wins.push(e.data);});
var at=function(id,dx,dy){var r=document.getElementById(id).getBoundingClientRect();return[r.left+r.width*(dx||0.5),r.top+r.height*(dy||0.5)];};
var move=function(x,y){document.dispatchEvent(new PointerEvent("pointermove",{clientX:x,clientY:y,bubbles:true}));};
var tap=function(x,y){document.dispatchEvent(new PointerEvent("pointerdown",{clientX:x,clientY:y,bubbles:true,button:0}));
document.dispatchEvent(new PointerEvent("pointerup",{clientX:x,clientY:y,bubbles:true,button:0}));};
var key=function(k,o){o=o||{};document.dispatchEvent(new KeyboardEvent("keydown",{key:k,bubbles:true,cancelable:true,isComposing:!!o.isComposing,keyCode:o.keyCode||0}));};
var step=function(fn){return new Promise(function(res){setTimeout(function(){fn();res();},30);});};
var fail=function(e){out.textContent="ERR: "+(e&&e.stack||e)+" BODY:"+document.body.innerHTML.slice(0,200)+" TOTAL:"+String(!!document.getElementById("total"))+" EMBER:"+String(!!document.getElementById("ember123"))+" LONG:"+String(!!document.querySelector(".long"))+" WINS:"+JSON.stringify(wins.map(function(m){return m.t;}))};
out=document.createElement("pre");out.id="out";document.body.appendChild(out);
function waitFor(fn,ms){return new Promise(function(res,rej){var t=Date.now();var iv=setInterval(function(){var v;try{v=fn();}catch(e){v=null;}if(v){clearInterval(iv);return res(v);}if(Date.now()-t>(ms||5000)){clearInterval(iv);rej(new Error("waitFor timeout"));}},20);});}
// Turn 点选 on once, the way the host would (the bridge accepts only its own app's messages).
window.postMessage({ducterApp:"a1",t:"pointing",on:true},"*");
waitFor(function(){return document.querySelector("#__ducter_point");})
.then(function(){var h=at("total");move(h[0],h[1]);return step(function(){});})
.then(function(){var host=document.querySelector("#__ducter_point");window.__hostFixed=host&&getComputedStyle(host).position==="fixed";
window.__padOn=document.body.style.paddingBottom;
var p=at("total",0.5,0.05);tap(p[0],p[1]);return step(function(){});})
.then(function(){var p=at("ember123",0.08,0.15);tap(p[0],p[1]);return step(function(){});})
.then(function(){var p=at("long");tap(p[0],p[1]);return step(function(){});})
.then(function(){key("Escape",{isComposing:true,keyCode:229});return step(function(){});})
.then(function(){var afterIME=wins.filter(function(m){return m.t==="pointEnd";}).length;
key("Escape");return step(function(){}).then(function(){
var points=wins.filter(function(m){return m.t==="point";}).map(function(m){return m.point;});
var ended=wins.filter(function(m){return m.t==="pointEnd";}).length;
out.textContent=JSON.stringify({hostFixed:window.__hostFixed,padOn:window.__padOn,padOff:document.body.style.paddingBottom,points:points,ended:ended,afterIME:afterIME});});})
.catch(fail);
`;

test("the bridge: point on, hover, three pins, Esc (never mid-IME), the payload's caps", () => {
  if (!CHROME) return; // no Chrome here: this is CI's and the shot runner's; the rules are unit-tested
  const doc = appDocument(
    { id: "a1", name: "北京出差花销", html: `<main class="k-app">
  <section class="k-sum" id="total" aria-label="这个月的花销">
    <span class="k-sum-value">¥1,698</span>
  </section>
  <div id="ember123" class="k-card">
    <button class="k-chip" type="button">记一笔</button>
  </div>
  <p id="long" class="long">${"长".repeat(300)}</p>
</main>`, data: {} },
    { transport: "message", dark: false, lang: "zh-CN" },
  );
  const dir = mkdtempSync(join(tmpdir(), "point294-"));
  const file = join(dir, "index.html");
  writeFileSync(file, doc.replace("</body></html>", `<script>${DRIVER}</script></body></html>`));
  const prof = mkdtempSync(join(tmpdir(), "point294p-"));
  const run = spawnSync(CHROME, ["--headless=new", "--disable-gpu", "--no-sandbox", "--disable-crash-reporter", "--no-first-run", "--no-default-browser-check", "--hide-scrollbars", `--user-data-dir=${join(prof, "profile")}`, "--virtual-time-budget=8000", "--dump-dom", `file://${file}`], { encoding: "utf8", timeout: 60000, maxBuffer: 64 * 1024 * 1024 });
  rmSync(dir, { recursive: true, force: true });
  rmSync(prof, { recursive: true, force: true });
  if (run.status !== 0) throw new Error(`chrome: ${run.stderr.slice(0, 800)}`);
  const m = /<pre id="out">([\s\S]*?)<\/pre>/.exec(run.stdout);
  if (!m?.[1] || m[1].startsWith("ERR")) throw new Error(`no result: ${m?.[1] ?? run.stdout.slice(0, 600)}`);
  const r = JSON.parse(m[1]);
  expect(r.hostFixed).toBe(true);
  expect(r.afterIME).toBe(0); // the composing Esc never left
  expect(r.ended).toBe(1); // the real Esc left, once
  // The hint bar reserves its own room while pointing, and gives it back (D704 #294).
  expect(r.padOn).not.toBe("");
  expect(r.padOff).toBe("");
  expect(r.points.length).toBe(3);
  expect(r.points[0]).toMatchObject({ selector: "#total", role: "region", name: "这个月的花销" });
  expect(r.points[0]!.note).toBe("");
  expect(r.points[0]!.attrs).toEqual({ "aria-label": "这个月的花销" });
  // The generated id is not the anchor: the k-card's own chain is.
  expect(r.points[1]!.selector).toMatch(/^div\.k-card/);
  expect(r.points[1]!.selector).not.toContain("ember123");
  expect([...r.points[2]!.text]).toHaveLength(APP_POINT_TEXT_MAX); // cut + …
  expect([...r.points[2]!.html].length).toBeLessThanOrEqual(APP_POINT_HTML_MAX);
  for (const p of r.points) expect(p.id).toMatch(/^p\d+$/);
});

const DRIVER_UX = `
var wins=[],out=null;
var origAttach=Element.prototype.attachShadow;
Element.prototype.attachShadow=function(o){var r=origAttach.call(this,o);if(this.id==="__ducter_point")window.__ptRoot=r;return r;};
window.addEventListener("message",function(e){if(e.data&&e.data.ducterApp==="a1")wins.push(e.data);});
var move=function(x,y){document.dispatchEvent(new PointerEvent("pointermove",{clientX:x,clientY:y,bubbles:true}));};
var down=function(x,y){document.dispatchEvent(new PointerEvent("pointerdown",{clientX:x,clientY:y,bubbles:true,button:0,pointerType:"mouse"}));};
var up=function(x,y){document.dispatchEvent(new PointerEvent("pointerup",{clientX:x,clientY:y,bubbles:true,button:0,pointerType:"mouse"}));};
var step=function(fn,ms){return new Promise(function(res){setTimeout(function(){fn();res();},ms||45);});};
out=document.createElement("pre");out.id="out";document.body.appendChild(out);
function waitFor(fn,ms){return new Promise(function(res,rej){var t=Date.now();var iv=setInterval(function(){var v;try{v=fn();}catch(e){v=null;}if(v){clearInterval(iv);return res(v);}if(Date.now()-t>(ms||5000)){clearInterval(iv);rej(new Error("waitFor timeout"));}},20);});}
window.postMessage({ducterApp:"a1",t:"pointing",on:true},"*");
waitFor(function(){return window.__ptRoot;})
.then(function(){
  var r1=document.getElementById("b1").getBoundingClientRect(),r2=document.getElementById("b2").getBoundingClientRect();
  window.__x0=r1.left-4;window.__y0=r1.top-4;window.__x1=r2.right+4;window.__y1=r2.bottom+4;
  down(window.__x0,window.__y0);move(window.__x1,window.__y1);
  return step(function(){});
})
.then(function(){
  up(window.__x1,window.__y1);
  return step(function(){
    var pins=window.__ptRoot.querySelectorAll(".dup-pin");
    window.__afterMarquee={count:pins.length,beads:[].map.call(window.__ptRoot.querySelectorAll(".dup-bead"),function(b){return b.textContent;})};
    // Re-click #b1: must not create a duplicate pin.
    var r1=document.getElementById("b1").getBoundingClientRect();
    down(r1.left+r1.width/2,r1.top+r1.height/2);up(r1.left+r1.width/2,r1.top+r1.height/2);
  });
})
.then(function(){
  return step(function(){
    window.__afterDupClick=window.__ptRoot.querySelectorAll(".dup-pin").length;
    window.__editingAfterSwitch=(window.__ptRoot.querySelector(".dup-pin.editing .dup-bead")||{}).textContent||"";
    // Delete pin #1 via .dup-del
    window.__ptRoot.querySelector(".dup-del").click();
  });
})
.then(function(){
  return step(function(){
    window.__afterDel={count:window.__ptRoot.querySelectorAll(".dup-pin").length,beads:[].map.call(window.__ptRoot.querySelectorAll(".dup-bead"),function(b){return b.textContent;})};
    // Clear remaining pin via .dup-clear
    window.__ptRoot.querySelector(".dup-clear").click();
  });
})
.then(function(){
  return step(function(){
    window.__afterClear=window.__ptRoot.querySelectorAll(".dup-pin").length;
    // A pin at the left/bottom edge: its note popover flips into the viewport.
    var r4=document.getElementById("b4").getBoundingClientRect();
    down(r4.left+r4.width/2,r4.top+r4.height/2);up(r4.left+r4.width/2,r4.top+r4.height/2);
  });
})
.then(function(){
  return step(function(){
    var pin=window.__ptRoot.querySelector(".dup-pin");
    window.__edgeFlip={x:!!(pin&&pin.classList.contains("flip-x")),y:!!(pin&&pin.classList.contains("flip-y"))};
    // Drop the edge pin again, then pin #b3 and type a note without Enter.
    window.__ptRoot.querySelector(".dup-del").click();
    var r3=document.getElementById("b3").getBoundingClientRect();
    down(r3.left+r3.width/2,r3.top+r3.height/2);up(r3.left+r3.width/2,r3.top+r3.height/2);
  });
})
.then(function(){
  return step(function(){
    var note=window.__ptRoot.querySelector(".dup-pin.editing .dup-note");
    if(!note)throw new Error("expected active note editor");
    note.value="Make bigger";
    // Done/Esc commits the note and opens the composer at the host; the page never sends.
    window.__ptRoot.querySelector(".dup-esc").click();
  });
})
.then(function(){
  return step(function(){
    out.textContent=JSON.stringify({
      afterMarquee:window.__afterMarquee,
      afterDupClick:window.__afterDupClick,
      editingAfterSwitch:window.__editingAfterSwitch,
      afterDel:window.__afterDel,
      afterClear:window.__afterClear,
      edgeFlip:window.__edgeFlip,
      hostLeft:!!document.querySelector("#__ducter_point"),
      padOff:document.body.style.paddingBottom,
      wins:wins
    });
  });
})
.catch(function(e){out.textContent="ERR: "+(e&&e.stack||e);});
`;

test("the bridge: marquee selection, no duplicate pin, single delete, clear all, edge flip, and Done", () => {
  if (!CHROME) return;
  const doc = appDocument(
    {
      id: "a1",
      name: "Spending",
      html: `<main class="k-app" id="wrap" style="padding:20px;width:480px">
        <div id="row1" style="display:flex;gap:12px;padding:12px">
          <button id="b1" type="button" style="width:120px;height:40px">First</button>
          <button id="b2" type="button" style="width:120px;height:40px">Second</button>
        </div>
        <button id="b3" type="button" style="width:120px;height:40px;margin-top:24px">Third</button>
        <button id="b4" type="button" style="position:fixed;left:0;bottom:-10px;width:100px;height:40px">Edge</button>
      </main>`,
      data: {},
    },
    { transport: "message", dark: false, lang: "zh-CN" },
  );
  const dir = mkdtempSync(join(tmpdir(), "point294ux-"));
  const file = join(dir, "index.html");
  writeFileSync(file, doc.replace("</body></html>", `<script>${DRIVER_UX}</script></body></html>`));
  const prof = mkdtempSync(join(tmpdir(), "point294uxp-"));
  const run = spawnSync(CHROME, ["--headless=new", "--disable-gpu", "--no-sandbox", "--disable-crash-reporter", "--no-first-run", "--no-default-browser-check", "--hide-scrollbars", `--user-data-dir=${join(prof, "profile")}`, "--virtual-time-budget=8000", "--dump-dom", `file://${file}`], { encoding: "utf8", timeout: 60000, maxBuffer: 64 * 1024 * 1024 });
  try { rmSync(dir, { recursive: true, force: true }); } catch {}
  try { rmSync(prof, { recursive: true, force: true }); } catch {}
  if (run.status !== 0) throw new Error(`chrome: ${run.stderr.slice(0, 800)}`);
  const m = /<pre id="out">([\s\S]*?)<\/pre>/.exec(run.stdout);
  if (!m?.[1] || m[1].startsWith("ERR")) throw new Error(`no result: ${m?.[1] ?? run.stdout.slice(0, 600)}`);
  const r = JSON.parse(m[1]);
  expect(r.afterMarquee).toEqual({ count: 2, beads: ["1", "2"] });
  expect(r.afterDupClick).toBe(2);
  expect(r.editingAfterSwitch).toBe("1");
  expect(r.afterDel).toEqual({ count: 1, beads: ["1"] });
  expect(r.afterClear).toBe(0);
  expect(r.edgeFlip).toEqual({ x: true, y: true });
  expect(r.hostLeft).toBe(false);
  expect(r.padOff).toBe("");
  const dropped = r.wins.filter((w: any) => w.t === "point").map((w: any) => w.point);
  expect(dropped.map((p: any) => p.selector).slice(0, 2)).toEqual(["#b1", "#b2"]);
  expect(dropped.some((p: any) => p.selector === "#b4")).toBe(true);
  expect(r.wins.some((w: any) => w.t === "pointRemove" && w.id === dropped[0].id)).toBe(true);
  expect(r.wins.some((w: any) => w.t === "pointClear")).toBe(true);
  const lastPoint = dropped.at(-1);
  expect(lastPoint.selector).toBe("#b3");
  expect(lastPoint.note).toBe("Make bigger");
  expect(r.wins.at(-1).t).toBe("pointEnd");
  expect(r.wins.some((w: any) => w.t === "pointSend")).toBe(false);
});
