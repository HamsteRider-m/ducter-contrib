// The public words gate's code checks for the README (D681, research/251 §3.3): the hero is the
// whole product — a <picture> carrying both `.github/readme/hero-{light,dark}.webp` — the clay art
// is still on the page (at least one `apps/site/public/art/` image), and *How it goes* precedes
// *Get it* (value before specs). `checkReadme()` works on any text, so `readme.test.ts` runs it
// on the real README and on the deliberate-breakage cases.
export function checkReadme(text: string): string[] {
  const problems: string[] = [];
  const picture = /<picture>[\s\S]*?<\/picture>/.exec(text);
  if (!picture) problems.push("no <picture> hero");
  else {
    if (!picture[0].includes(".github/readme/hero-light.webp")) problems.push("the hero <picture> lacks hero-light.webp");
    if (!picture[0].includes(".github/readme/hero-dark.webp")) problems.push("the hero <picture> lacks hero-dark.webp");
  }
  if (!/<img[^>]*src="apps\/site\/public\/art\/[^"]+"/.test(text)) problems.push("no apps/site/public/art/ clay image");
  const how = text.indexOf("## How it goes");
  const get = text.indexOf("## Get it");
  if (how < 0) problems.push('missing "## How it goes"');
  if (get < 0) problems.push('missing "## Get it"');
  if (how >= 0 && get >= 0 && how > get) problems.push('"## How it goes" must come before "## Get it"');
  return problems;
}