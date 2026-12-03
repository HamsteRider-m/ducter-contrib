// #395: an HTML file read as the page it is, sandboxed on every client (page-view.ts). These fail
// if the sandbox or the policy loosens, or if a page's link can reach anything but the outside.
import { expect, test } from "bun:test";
import { PAGE_CSP, PAGE_LINK_JS, PAGE_SANDBOX, fileView, kindWords, pageDoc, pageHeaders, pageLink, pageReachesOut } from "../src/index.ts";

const dec = new TextDecoder();
const enc = new TextEncoder();

test("an HTML file opens as its page; the agent reads it as one", () => {
  expect(fileView({ type: "text/html", name: "coverage.html" })).toBe("page");
  expect(kindWords({ type: "text/html", name: "coverage.html" })).toBe("HTML page");
  // Text stays text: a page is never guessed from a name alone.
  expect(fileView({ type: "text/plain", name: "notes.html" })).toBe("text");
});

test("the sandbox is scripts only: never the home's origin, popups, top navigation, forms or downloads", () => {
  expect(PAGE_SANDBOX).toBe("allow-scripts");
  for (const no of ["allow-same-origin", "allow-popups", "allow-top-navigation", "allow-forms", "allow-modals", "allow-downloads", "allow-popups-to-escape-sandbox", "allow-storage-access-by-user-activation"]) {
    expect(PAGE_SANDBOX).not.toContain(no);
  }
});

test("the policy loads nothing from outside the file and sends nothing anywhere", () => {
  const d = Object.fromEntries(PAGE_CSP.split(";").map((s) => s.trim().split(/\s+/)).map(([k, ...v]) => [k, v.join(" ")]));
  expect(d["default-src"]).toBe("'none'");
  expect(d["connect-src"]).toBe("'none'");
  expect(d["form-action"]).toBe("'none'");
  expect(d["frame-src"]).toBe("'none'");
  expect(d["base-uri"]).toBe("'none'");
  expect(d["script-src"]).toBe("'unsafe-inline'");
  for (const k of ["img-src", "font-src", "media-src", "style-src"]) expect(d[k] ?? "").not.toMatch(/https?:|\*|'self'/);
});

test("the served page carries the policy, the sandbox and nosniff as headers", () => {
  const h = pageHeaders();
  expect(h["content-security-policy"]).toBe(`${PAGE_CSP}; frame-ancestors 'self'; sandbox allow-scripts`);
  expect(h["content-security-policy"]).not.toContain("allow-same-origin");
  expect(h["x-content-type-options"]).toBe("nosniff");
  expect(h["referrer-policy"]).toBe("no-referrer");
  expect(h["content-type"]).toBe("text/html");
});

test("the link script goes in after the doctype and a BOM, the page's bytes kept", () => {
  const tag = `<script>${PAGE_LINK_JS}</script>`;
  expect(dec.decode(pageDoc(enc.encode("<!DOCTYPE html>\n<html><p>hi</p>")))).toBe(`<!DOCTYPE html>${tag}\n<html><p>hi</p>`);
  expect(dec.decode(pageDoc(enc.encode("<!-- made by c8 -->\n<!doctype html><title>x</title>")))).toBe(`<!-- made by c8 -->\n<!doctype html>${tag}<title>x</title>`);
  expect(dec.decode(pageDoc(enc.encode("<p>no doctype</p>")))).toBe(`${tag}<p>no doctype</p>`);
  const bom = pageDoc(new Uint8Array([0xef, 0xbb, 0xbf, ...enc.encode("<!doctype html><p>")]));
  expect([...bom.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
  // A page in another character set keeps its bytes (GBK 中 = d6 d0).
  const gbk = new Uint8Array([...enc.encode('<!doctype html><meta charset="gbk"><p>'), 0xd6, 0xd0]);
  const out = pageDoc(gbk);
  expect([...out.subarray(out.length - 2)]).toEqual([0xd6, 0xd0]);
});

test("a page's link opens outside only as web or mail, never the home, never anything else", () => {
  const home = "http://127.0.0.1:7777/app";
  expect(pageLink({ ducterPage: "open", href: "https://github.com/wey-gu/ducter/pull/395" }, home)).toBe("https://github.com/wey-gu/ducter/pull/395");
  expect(pageLink({ ducterPage: "open", href: "mailto:team@example.org" }, home)).toBe("mailto:team@example.org");
  for (const href of ["javascript:alert(1)", "file:///etc/passwd", "ducter://app/a1", "tel:+15551234", "data:text/html,hi", "http://127.0.0.1:7777/api/state", "https://user:pw@example.org/", "not a url", "https://x.org/" + "a".repeat(2100)]) {
    expect(pageLink({ ducterPage: "open", href }, home)).toBeUndefined();
  }
  expect(pageLink({ t: "open", href: "https://example.org" }, home)).toBeUndefined();
  expect(pageLink("https://example.org", home)).toBeUndefined();
  expect(pageLink(null, home)).toBeUndefined();
});

test("a page that loads parts from elsewhere is told apart from one whole in itself", () => {
  expect(pageReachesOut(`<html><style>body{}</style><script>var a=1</script><img src="data:image/png;base64,AA"></html>`)).toBe(false);
  expect(pageReachesOut(`<link rel="canonical" href="https://example.org/r">`)).toBe(false);
  expect(pageReachesOut(`<a href="https://example.org">read more</a>`)).toBe(false);
  expect(pageReachesOut(`<script src="https://cdn.jsdelivr.net/npm/chart.js"></script>`)).toBe(true);
  expect(pageReachesOut(`<link href="base.css" rel="stylesheet">`)).toBe(true);
  expect(pageReachesOut(`<img src="//example.org/a.png">`)).toBe(true);
  expect(pageReachesOut(`<style>@import url("x.css");</style>`)).toBe(true);
});
