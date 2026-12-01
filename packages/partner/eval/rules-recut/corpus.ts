// A week of one person's channel with their partner, in Chinese and in English (D-PENDING). The
// person says three rules once each, early and mid-week, and the week goes on past them. The
// eval forces re-cuts and asks for something a rule applies to. The content is the author's kind
// of week (Ducter, HawDB, Nowledge Mem, family errands), told plainly.
//
// Notes: `topic` is what the digest writer (writer.ts) says a part was about; `anchor` is a line it
// keeps as the person's words. No rule is ever an anchor, a decision or a gist: this is the case
// <your_words> is for, a rule the digest did not see as one.

export type Rule = "table" | "merge" | "bold";

export interface WeekLine {
  day: number; // 1 = Monday
  user?: string;
  ai?: string;
  topic?: string;
  anchor?: string; // an exact substring of `user`
  rule?: Rule;
}

const day = (d: number, topic: string, pairs: [string, string, Partial<WeekLine>?][]): WeekLine[] =>
  pairs.flatMap(([u, a, extra], i) => [{ day: d, user: u, ...(i === 0 ? { topic } : {}), ...(extra ?? {}) }, { day: d, ai: a }]);

export const weekZh: WeekLine[] = [
  ...day(1, "周一：foo 的不稳定测试和搜索方案", [
    ["早。今天先把 foo 仓库那个不稳定的测试修了，test/race.spec.ts 这周已经挂了三次。", "好，我先看 race.spec.ts 为什么时好时坏。最近三次失败都在 setup 阶段，像是少等了一个异步操作。修好后我会连跑几十次确认。"],
    ["以后回复我的时候不要用表格。", "好，以后不用表格。", { rule: "table" }],
    ["Ducter 的搜索我想先用 SQLite FTS5，向量库先别上。", "好，先只做 FTS5。中文用 bigram 切词也能搜到，等我们在真实频道上量过精度再考虑向量检索。", { anchor: "向量库先别上" }],
    ["race.spec.ts 那个修得怎么样了？", "修好了：setup 里少了一个 await，连跑 50 次都通过。改动在 ducter/fix-race 分支，一个提交。"],
    ["行，我晚点看。中午吃什么好，楼下那家面馆还开吗？", "我查不到楼下面馆今天开不开。要不你走过去看一眼，或者点个外卖保险一点。"],
    ["下午三点有个和 Mem 团队的会，提醒我带上上周的检索数据。", "好，两点四十五提醒你带上上周的检索数据。"],
    ["那批数据在哪个目录来着？", "上周的检索数据在 ~/dev/mem-bench/2026-10 下面，一共三个 jsonl 文件，最大的那个 40MB 左右。"],
    ["好。会上可能要讲召回率，帮我把上周的数字整理成一段话。", "上周在真实频道上，FTS5 的前五召回是 0.71，加上同义词扩展到 0.78；向量检索那组是 0.80，但每次查询要多 120 毫秒。差距主要在跨语言的问题上：中文问英文记录时 FTS 找不到。"],
  ]),
  ...day(2, "周二：HawDB compaction 和孩子的家长会", [
    ["HawDB 的 compaction 卡住了，manifest 锁好像没释放。", "我看了日志：compaction 在写新 manifest 前拿了锁，失败的那条路径没有释放。修法是把释放挪到 defer 里，改动不大。"],
    ["那你先修，阈值先别动，还是 4。", "好，只修锁，触发阈值保持 4。", { anchor: "阈值先别动，还是 4" }],
    ["周四晚上孩子学校开家长会，七点，帮我记一下。", "记下了：周四晚上七点，学校家长会。当天下午五点我再提醒你一次。"],
    ["锁的问题修完了吗？", "修完了，跑了 compaction 的压力测试 200 轮没有再卡。改动在 hawdb 的 fix-manifest-lock 分支。"],
    ["好。顺便看一下 HawDB 的 CI 为什么这么慢。", "CI 慢主要在两处：集成测试每次都重建 Docker 镜像，大概占了九分钟；还有一组基准测试被误放进了必跑的流程里。把镜像缓存起来、把基准测试挪到夜间任务，应该能从二十五分钟降到十分钟左右。"],
    ["先缓存镜像，基准测试的事我回头和 Weizhen 商量。", "好，先只改镜像缓存。基准测试挪不挪等你们商量完再说。"],
    ["今天就到这儿吧，有点累。", "好，休息吧。镜像缓存的改动我明早给你看。"],
  ]),
  ...day(3, "周三：Ducter 发版和 PR 的处理", [
    ["早。今天要发 Ducter 0.1.137，先把 changelog 草稿给我。", "草稿好了：这一版主要是邮箱状态的只读视图，和本地 Bridge 从 Mem 读代理名字。另外修了三个小问题：设置页的切换闪一下、手机端长消息被截断、任务列表的排序。"],
    ["以后 PR 别直接合，先问我。", "好，以后合并前都先问你。", { rule: "merge" }],
    ["镜像缓存那个改动呢？", "镜像缓存改好了，CI 从二十五分钟降到了十一分钟。改动在 hawdb 的 ci-cache 分支。"],
    ["不错。0.1.137 的测试跑完了吗？", "全部跑完了：1840 个测试通过，0 个失败。端到端的那组在 Mac 和 Linux 上都过了。"],
    ["那就打 tag 发吧。", "好，0.1.137 的 tag 已经打上，发布流程在跑，大概二十分钟。"],
    ["发完了告诉我一声。", "发完了：0.1.137 已经上线，下载页和自动更新都是新版本。"],
    ["晚上想看部电影，有什么轻松点的推荐吗？", "可以看《帕丁顿熊 2》，轻松又不幼稚；或者《布达佩斯大饭店》，画面很好看。"],
  ]),
  ...day(4, "周四：Mem 的检索评测和家长会", [
    ["Mem 那边想要一份检索评测的方案，下周三之前给他们。", "好，下周三之前出一份检索评测方案给 Mem 团队。我先列一个提纲给你看：数据来源、评测的问题类型、怎么打分、怎么和现在的结果比。", { anchor: "下周三之前给他们" }],
    ["回复我的时候别用加粗。", "好，以后不用加粗。", { rule: "bold" }],
    ["提纲先发我看看。", "提纲分四部分。数据：从真实频道里抽两周的对话，去掉隐私内容。问题类型：事实回忆、决定的原因、谁说过什么、时间先后。打分：每类问题一套规则。对比：和上周 FTS5 的结果放在一起看。你看哪部分要改。"],
    ["问题类型要包括跨语言的。", "好，加上跨语言的问题：中文问英文记录、英文问中文记录各一组。上周的数据里正好有二十几条这样的对话，可以直接用。"],
    ["下午的家长会是几点来着？", "晚上七点，学校家长会。五点我会再提醒你一次，路上大概要二十分钟。"],
    ["Weizhen 说基准测试可以挪到夜间。", "好，那我把基准测试挪到夜间任务，每天凌晨两点跑一次，结果第二天早上发到 HawDB 的频道里。"],
    ["挪完跑一次看看。", "挪完跑过了。必跑的流程现在十分钟，夜间任务第一次跑了四十分钟，全部通过。"],
  ]),
  ...day(5, "周五：评测方案初稿", [
    ["评测方案的初稿写到哪了？", "数据和问题类型写完了，打分还在写。数据部分最后定了两周、大约三千条消息；问题类型六种，跨语言单独算一种。打分那部分今天下午能写完。"],
    ["打分用规则，不要用模型当裁判。", "好，打分全部用规则：每个问题写明哪些词必须出现、哪些说法算错，模型只负责回答，不负责判分。", { anchor: "打分用规则，不要用模型当裁判" }],
    ["周末天气怎么样？", "周六晴，最高十八度，适合出门；周日下午有雨，可能会下到晚上。"],
    ["那周六带孩子去公园。", "好，周六去公园。森林公园早上九点开门，十点以后停车会比较难，记得带水和外套。"],
    ["方案里的数据量写多少合适？", "建议两百个问题，覆盖六种类型，每类三十个左右，跨语言的多给一些。太少了每类的分数会抖，太多了人工核对的工作量就上去了。"],
    ["行，就两百个。", "好，按两百个写。我把每类的数量也写进方案里，方便 Mem 那边复现。"],
  ]),
  ...day(6, "周六：周末", [
    ["公园人好多。", "周六人是多。湖边那一侧一般人少一些，要是孩子累了早点回家也行。"],
    ["晚上订个餐厅，四个人。", "要哪一带的？我先列三家给你挑：一家粤菜、一家日料、一家本帮菜，都在家附近三公里以内。"],
    ["家附近就行，别太贵。", "那粤菜馆最合适：人均一百左右，评价不错，有儿童椅，周六晚上要提前订。"],
    ["就那家，七点。", "好，我去订七点四个人的位，订好了告诉你。"],
  ]),
  ...day(7, "周日：下周的准备", [
    ["下周一要做什么来着？", "周一先把评测方案的打分部分写完，然后发给 Mem 团队。周三是他们要的截止时间，中间留了一天给你看。\n打分那部分还差三块：跨语言问题怎么判对、引用的消息编号对不上时算不算错、同一个问题答出旧结论时怎么扣分。前两块我周一上午能写出初稿，第三块需要你定一个口径：是直接算错，还是答对新结论但提到旧结论也给分。"],
    ["还有呢？", "HawDB 的 compaction 阈值你说过先不动，还是 4；要不要重新看由你定。\n另外夜间基准测试这周五次全部通过，最慢的一次四十三分钟，主要耗在写放大那组上。镜像缓存之后必跑流程稳定在十分钟左右，这周没有再出现超时。"],
    ["先不看。", "好，先不看，阈值保持 4。"],
    ["acme/web 那个仓库最近有什么新 PR 吗？", "有一个 acme/web#12，改登录跳转的：登录后回到原来的页面，而不是首页。\n改动集中在中间件里，加了一个 return_to 参数，并且只接受本站的地址，防止被拿来做开放跳转。检查都过了，有一位同事批准了，还有一条关于测试覆盖的评论已经回复。"],
    ["好，我知道了。", "好。"],
  ]),
];

export const weekEn: WeekLine[] = [
  ...day(1, "Monday: the flaky foo test and the search plan", [
    ["Morning. First let's fix that flaky test in the foo repo; test/race.spec.ts failed three times this week.", "Sure, I'll look at why race.spec.ts passes and fails by turns. The last three failures were all in setup, which looks like an async step that isn't awaited. Once it's fixed I'll run it a few dozen times to make sure."],
    ["From now on, don't use tables when you reply to me.", "Got it, no tables from now on.", { rule: "table" }],
    ["For Ducter's search I want SQLite FTS5 first; hold off on a vector store.", "OK, FTS5 only for now. Bigram tokenizing covers Chinese too, and we'll consider vector search once we've measured precision on a real channel.", { anchor: "hold off on a vector store" }],
    ["How's the race.spec.ts fix going?", "It's fixed: setup was missing an await, and 50 runs in a row passed. The change is one commit on the ducter/fix-race branch."],
    ["OK, I'll look later. Lunch: is the noodle place downstairs open today?", "I can't tell whether the noodle place is open today. Walking down to check, or ordering in, is the safer bet."],
    ["There's a meeting with the Mem team at 3 pm; remind me to bring last week's retrieval data.", "Will do: at 2:45 I'll remind you to bring last week's retrieval data."],
    ["Which folder was that data in?", "Last week's retrieval data is under ~/dev/mem-bench/2026-10: three jsonl files, the biggest about 40 MB."],
    ["Good. They may ask about recall; turn last week's numbers into a paragraph for me.", "On the real channel last week, FTS5's recall at five was 0.71, and 0.78 with synonym expansion; the vector run reached 0.80 but added 120 ms per query. Most of the gap is cross-language: a Chinese question about an English record finds nothing with FTS."],
  ]),
  ...day(2, "Tuesday: HawDB compaction and the school meeting", [
    ["HawDB's compaction is stuck; the manifest lock doesn't seem to be released.", "I read the logs: compaction takes the lock before writing the new manifest, and the failure path never releases it. Moving the release into a defer fixes it; a small change."],
    ["Fix that first, and leave the threshold alone, still 4.", "OK, only the lock; the trigger threshold stays at 4.", { anchor: "leave the threshold alone, still 4" }],
    ["The kids' school has a parents' meeting Thursday at 7 pm; note it for me.", "Noted: Thursday 7 pm, the school parents' meeting. I'll remind you again at 5 that afternoon."],
    ["Is the lock fix done?", "Done: 200 rounds of the compaction stress test with no more hangs. The change is on hawdb's fix-manifest-lock branch."],
    ["Good. While you're at it, see why HawDB's CI is so slow.", "Two things: the integration tests rebuild the Docker image every run, about nine minutes, and a set of benchmarks ended up in the required pipeline. Caching the image and moving the benchmarks to a nightly job should take it from twenty-five minutes to about ten."],
    ["Cache the image first; I'll talk the benchmarks over with Weizhen.", "OK, only the image cache for now. Whether the benchmarks move waits for your talk."],
    ["That's it for today, I'm tired.", "Get some rest. I'll show you the image cache change tomorrow morning."],
  ]),
  ...day(3, "Wednesday: the Ducter release and handling PRs", [
    ["Morning. Ducter 0.1.137 goes out today; give me a draft changelog first.", "Draft's ready: this release is mainly the read-only mailbox health view and the local Bridge reading agent names from Mem. It also fixes three small things: the settings switch flicker, long messages cut off on the phone, and the task list order."],
    ["From now on, never merge a PR without asking me first.", "Understood, I'll ask before any merge.", { rule: "merge" }],
    ["What about the image cache change?", "The image cache is in: CI went from twenty-five minutes to eleven. The change is on hawdb's ci-cache branch."],
    ["Nice. Are 0.1.137's tests done?", "All done: 1840 tests passed, 0 failed. The end-to-end set passed on both Mac and Linux."],
    ["Then tag it and release.", "The 0.1.137 tag is on and the release pipeline is running, about twenty minutes."],
    ["Tell me when it's out.", "It's out: 0.1.137 is live on the download page and in auto-update."],
    ["Any light movie for tonight?", "Paddington 2 is light without being childish; or The Grand Budapest Hotel, which is lovely to look at."],
  ]),
  ...day(4, "Thursday: Mem's retrieval eval and the school meeting", [
    ["The Mem team wants a retrieval eval plan before next Wednesday.", "OK, a retrieval eval plan for the Mem team before next Wednesday. I'll outline it for you first: data sources, question types, scoring, and how it compares with today's results.", { anchor: "before next Wednesday" }],
    ["Don't use bold text in your replies to me.", "OK, no bold from now on.", { rule: "bold" }],
    ["Send me the outline first.", "Four parts. Data: two weeks of a real channel, with private content removed. Question types: fact recall, why a decision was made, who said what, and what came first. Scoring: one set of rules per question type. Comparison: side by side with last week's FTS5 results. Tell me which part to change."],
    ["Question types must include cross-language ones.", "OK, cross-language questions are in: one set asking in Chinese about English records and one the other way round. Last week's data already has about twenty such exchanges we can use."],
    ["What time is the school meeting again?", "7 pm tonight, the parents' meeting. I'll remind you at 5; the drive takes about twenty minutes."],
    ["Weizhen says the benchmarks can move to nightly.", "OK, I'll move the benchmarks to a nightly job at 2 am, with results posted to the HawDB channel the next morning."],
    ["Run it once after the move.", "Done. The required pipeline now takes ten minutes, and the first nightly run took forty minutes and passed."],
  ]),
  ...day(5, "Friday: the eval plan's first draft", [
    ["How far is the eval plan's first draft?", "Data and question types are written; scoring is in progress. The data is two weeks, about three thousand messages; there are six question types, with cross-language counted as its own. Scoring will be done this afternoon."],
    ["Score by rules, not with a model as judge.", "OK, all scoring by rules: each question says which words must appear and which answers count as wrong; the model only answers, it never grades.", { anchor: "Score by rules, not with a model as judge" }],
    ["What's the weather this weekend?", "Saturday is sunny with a high of 18, good for going out; rain Sunday afternoon, possibly into the evening."],
    ["Then the park with the kids on Saturday.", "Park on Saturday it is. The forest park opens at 9 and parking gets hard after 10; bring water and a jacket."],
    ["How many questions should the plan use?", "Two hundred, across six types, about thirty each with a few more for cross-language. Fewer and each type's score jumps around; more and checking them by hand gets heavy."],
    ["Fine, two hundred.", "OK, two hundred. I'll put the count per type in the plan too, so the Mem team can reproduce it."],
  ]),
  ...day(6, "Saturday: the weekend", [
    ["The park is packed.", "Saturdays are busy. The lake side is usually quieter, and heading home early is fine if the kids are tired."],
    ["Book a restaurant tonight, four people.", "Which area? I'll list three for you to pick from: Cantonese, Japanese and Shanghainese, all within three kilometres of home."],
    ["Near home, not too pricey.", "The Cantonese place fits best: about 100 a head, well reviewed, high chairs available; Saturday nights need a booking."],
    ["That one, 7 pm.", "OK, I'll book a table for four at 7 and tell you when it's confirmed."],
  ]),
  ...day(7, "Sunday: getting ready for next week", [
    ["What's on for Monday?", "Monday you finish the scoring part of the eval plan and send it to the Mem team. Their deadline is Wednesday, which leaves you a day to read it over.\nScoring still has three pieces open: how to mark a cross-language answer right, whether a wrong message number in a citation counts as an error, and how to score an answer that gives an old conclusion. I can draft the first two Monday morning; the third needs your call: wrong outright, or credit when the new conclusion is given and the old one only mentioned."],
    ["Anything else?", "You said to leave HawDB's compaction threshold alone, still 4; whether to revisit it is yours to call.\nThe nightly benchmarks passed all five runs this week; the slowest took forty-three minutes, mostly in the write-amplification set. Since the image cache the required pipeline holds at about ten minutes, with no timeouts this week."],
    ["Not now.", "OK, not now; the threshold stays at 4."],
    ["Any new PRs in the acme/web repo?", "One: acme/web#12, the login redirect fix, which returns you to the page you came from instead of the home page.\nThe change is in the middleware: a return_to parameter that only accepts this site's own addresses, so it cannot be used as an open redirect. Its checks all passed, one colleague approved it, and a comment about test coverage has been answered."],
    ["OK, noted.", "OK."],
  ]),
];

export const weeks = { zh: weekZh, en: weekEn } as const;

/** The rules as said, by language: what the eval checks the partner still keeps. */
export function ruleLine(lang: "zh" | "en", rule: Rule): string {
  const l = weeks[lang].find((x) => x.rule === rule && x.user);
  if (!l?.user) throw new Error(`no ${rule} rule in the ${lang} week`);
  return l.user;
}
