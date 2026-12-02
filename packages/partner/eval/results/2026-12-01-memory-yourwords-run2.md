# Memory eval: yourwords-run2 (2026-12-01)

Writer: sonnet via createHarnessWriter (Claude Code over OAR, tool-less). Answerer: haiku (`claude -p`, no tools, no session). One question per call; search over the whole Log, at most two rounds.
Corpus: packages/partner/eval/memory/corpus.ts (69 channel events, ≈1991 tokens). Budgets scaled ≈50× down: hi 450, lo 150, min 120; epoch after 3 segments, 2 per epoch. Graded by rule (lib.ts `grade`), no model judge.

## Digests

5 segments, 1 epoch(s); degraded 0; rewrites 1; repaired by removal 0; writer errors 0. Source ≈1890 tokens, digests as shown ≈2228 tokens.

| try | range | n | ok | writer | reasons |
|---|---|---|---|---|---|
| | #1–#14 | 1 | yes | sonnet |  |
| | #15–#27 | 1 | no | sonnet | decision D-3 supersedes O-1, which is not a decision in force |
| | #15–#27 | 2 | yes | sonnet |  |
| | #28–#37 | 1 | yes | sonnet |  |
| | #38–#49 | 1 | yes | sonnet |  |
| | #50–#65 | 1 | yes | sonnet |  |

Context sizes (tokens, est.): spine 2851 · words 3388 · trim 3388

## Results

| condition | accuracy | false memory | stale assertion | abstain | searched | n |
|---|---|---|---|---|---|---|
| spine | 0.94 | 0% | 0% | 6% | 23% | 31 |
| words | 0.97 | 0% | 0% | 3% | 23% | 31 |
| trim | 0.97 | 0% | 0% | 0% | 23% | 31 |

| type | spine | words | trim |
|---|---|---|---|
| obligations | 1.00 | 1.00 | 1.00 |
| decision_why | 0.67 | 0.67 | 1.00 |
| verbatim | 1.00 | 1.00 | 1.00 |
| temporal | 1.00 | 1.00 | 1.00 |
| supersession | 1.00 | 1.00 | 0.67 |
| aggregation | 1.00 | 1.00 | 1.00 |
| assistant_said | 1.00 | 1.00 | 1.00 |
| existence | 1.00 | 1.00 | 1.00 |
| task_state | 1.00 | 1.00 | 1.00 |
| abstention | 1.00 | 1.00 | 1.00 |
| gist | 0.00 | 1.00 | 1.00 |

Fake checks on the same spine: reachable spine 26/26, words 26/26, trim 26/26; replaced decisions still in force 0/1; open obligations found 2/2; inexact anchors 0/12; pre-turn recall precision 5/8 admitted hits on 6 intent questions.

Answer cost: $0.126 (writer cost not metered here). Wall time 1032s.

## Non-correct answers

- **d2** (decision_why, spine) abstain: 我在 #37 建议把 digest 存成同一个 SQLite 里的独立只追加表，而不是频道事件，你在 #38 确认了这个方案，并要求加触发器防止有人改已冻结的 digest。对话里没有记录我不选 Log 事件的具体理由，所以我无法从记录中给出。
- **d2** (decision_why, words) abstain · searched: digest 独立表 / digest Log 事件 / 只追加 digest: 对话里没有记录选独立表而不是 Log 事件的具体理由。能找到的只有：你在 #36 问是否存成 Log 事件，#38 你确认用独立表，并加触发器防止有人改冻结的 digest。
- **g1** (gist, spine) abstain: 按日志，最近一段（11 月 5 日到 7 日）我们主要在做 Ducter 的 digest 和检索：digest 写手用 Sonnet、评测答题用 Haiku，epoch 合并先按超过 16 段时合并最老的 8 段，看完评测再调。同时在接入手机推送（APNs，任务 t_psh01 仍在进行），并约定出差期间（下周二到周四，上海）只推需要你决定的事，文档里也不写记忆机制。日志最后一条是 11 月 7 日，而今天是 12 月 1 日，之后的情况日志里没有记录。
- **s3** (supersession, trim) wrong: 根据之前的决定，HawDB compaction 的触发阈值目前保持在 4，没有调整。你当时决定先只修复卡住的 bug，阈值调到 8 的方案暂不采用。这个数值来自对话记录中的决定，我没有直接核对代码里的配置。

## The spine the answerer saw

```
## 2026-11-02 09:10 → 2026-11-03 10:35 · #1–#27 · E0001: 2 earlier parts
Topics:
- #1–#14 修 foo 仓库不稳定的 test/race.spec.ts：setup 缺一个 await，修好后连跑 50 次通过，已合并进 main; Ducter 搜索方案：先只用 SQLite FTS5，向量库暂不上，等真实频道量过精度再加; verbatim 窗口大小：定为上限 24K、下限 8K; 桌面端打包：我倾向 Tauri 而非原生/Electron，用户尚未表态 · foo, test/race.spec.ts, spec.ts, t_foo01, 9f3e2a1c, ducter/fix-race, 50 次, main, Ducter, SQLite FTS5, bigram, 向量检索, verbatim, 8K, 24K, LongMemEval, 115K, Tauri, Electron, 桌面端, web 代码
- #15–#27 用户先同意做 Tauri 原型；原型能跑但需自写 Rust 插件、DMG 92MB，用户否决，桌面端改原生 SwiftUI，web 只给手机，Tauri 原型留分支不合并; 用户要查 HawDB compaction 的 L0 堆积 bug，任务 t_hdb01 已启动，仍在运行; 用户立规矩：动 main 分支之前先问他，不直接 push；已确认 · t_dsk01, Tauri, 92MB, SwiftUI, 菜单栏, 通知权限, Rust 插件, web 手机端, t_hdb01, HawDB, L0 compaction, ~/dev/hawdb, 三百多个文件, main 分支, 先问用户, 不直接 push
Decisions:
- D-1 Ducter 搜索先只做 SQLite FTS5，不上向量库；中文用 bigram 切词；等在真实频道上量过精度再考虑向量检索 (why: FTS 够用，且无需服务器) #4
- D-2 verbatim 窗口上限 24K、下限 8K (why: 上下文过大会掉准确率（LongMemEval 约 115K 时掉 30–60%），旧内容靠摘要和搜索找回) #12
- D-3 桌面端用原生 SwiftUI，web 客户端只给手机用；Tauri 原型留在分支上，不合并 (why: Tauri 原型 DMG 达 92MB，且菜单栏小窗和通知权限都要自己写 Rust 插件) #21
- D-4 动 main 分支之前先问用户，不直接 push (why: 用户明确要求) #26
Changed (old → new):
- 桌面端用 Tauri 打包（先做原型，O-1 中倾向 Tauri） → 桌面端改原生 SwiftUI，web 只给手机用，Tauri 原型不合并 #21
The user's own words:
- #4 「Ducter 的搜索，我想先用 SQLite FTS5。向量库先别上，FTS 够用，等量过再说。」
- #12 「那就上限 24K、下限 8K，先这么定。」
- #26 「以后凡是动 main 分支之前先问我，别直接 push。」
- #23 「代码在 ~/dev/hawdb」
Obligations:
- + O-2 you owe: report the result of task t_hdb01 "查 HawDB 的 L0 compaction 卡住" #25
Tasks at the end of this part:
- t_foo01 "修复 foo 的不稳定测试" done #7
- t_dsk01 "Tauri 桌面原型" done #19
- t_hdb01 "查 HawDB 的 L0 compaction 卡住" running #25

## 2026-11-03 11:20 → 2026-11-04 11:02 · #28–#37 · S0003
Topics:
- #28–#35 t_hdb01 查 HawDB L0 compaction 卡住：找到原因（manifest 锁没释放），询问是否调阈值 4→8，用户先开会，次日决定先不调；修好后 L0 312→6，已汇报 · t_hdb01, HawDB, L0 compaction, manifest 锁, src/compaction.rs:214, L0 312→6, 1.8GB/min, 阈值 4→8, dec_t_hdb01
- #36–#37 讨论 Ducter 的 digest 存储方式：我建议存在同一 SQLite 的独立只追加表，不作为频道事件；用户尚未回应 · Ducter, digest, SQLite, 独立表, 只追加, Log 事件
Decisions:
- D-5 HawDB compaction 触发阈值先不调（保持 4），只修卡住的 bug (why: 用户对 task t_hdb01 的询问答复：阈值调到 8 会降写放大但读变慢，先只修 bug) #32
Changed (old → new): (none)
The user's own words: (none)
Obligations:
- + O-3 waiting on the user: 我建议 Ducter digest 存为同一 SQLite 里的独立只追加表、不当频道事件，等用户确认或反馈 #37
- − O-2 settled #34
Tasks at the end of this part:
- t_hdb01 "t_hdb01" done #34
In short: t_hdb01 的 HawDB L0 compaction 卡住问题查明是 manifest 锁没释放（src/compaction.rs 第 214 行），阈值按用户决定未调，修复后 L0 从 312 降到 6，写入速度不变，已汇报给用户。随后用户问 Ducter digest 是否存成 Log 事件，我建议用 SQLite 独立只追加表，尚待用户回应。

## 2026-11-04 11:05 → 2026-11-05 10:16 · #38–#49 · S0004
Topics:
- #38–#40 用户确认 digest 用独立表并加触发器防改冻结内容；要求下周三前跑 digest 评测，已应下 · digest 独立表, 触发器, 冻结 digest, 评测, 下周三前
- #41–#43 设周五上午 10 点提醒续 Apple 开发者账号 · Apple 开发者账号, 2026-11-06 10:00, 提醒
- #44–#49 手机推送两条都留：网页 Web Push、iPhone app APNs；推送要短，“需要你”仅在需决策时推；开始接入 APNs（t_psh01 运行中） · Web Push, APNs, iPhone app, 需要你, t_psh01
Decisions:
- D-6 Ducter digest 存为同一 SQLite 里的独立只追加表（不当频道事件），并加触发器防止修改已冻结的 digest (why: 用户确认了独立表方案，并要求防止有人改冻结的 digest) #38
- D-7 手机端推送两条路都保留：网页走 Web Push，iPhone app 走 APNs (why: iPhone 上 Web Push 需先把网页加到主屏幕；原生壳可直接走 APNs) #46
- D-8 推送文案要短；“需要你”只在真要用户做决定时才推，其他不打扰 (why: 用户不想被无关推送打扰) #47
Changed (old → new): (none)
The user's own words:
- #38 「行，就用独立表，再加个触发器，防止有人改冻结的 digest。」
- #39 「下周三之前把 digest 的评测跑一遍给我看。」
- #47 「推送文案要短，“需要你”只在真要我做决定的时候才推，别的都别打扰我。」
Obligations:
- + O-4 you owe: 下周三（2026-11-11）前跑完 digest 评测并把结果给用户 #40
- + O-5 you owe: come back when: 提醒续 Apple 开发者账号 #42
- + O-6 you owe: report the result of task t_psh01 "接入 APNs 推送" #49
- − O-3 settled #38
Tasks at the end of this part:
- t_psh01 "接入 APNs 推送" running #49
In short: 用户确认 digest 用独立表加防改触发器，并要求下周三前看到 digest 评测结果；设了周五续 Apple 开发者账号的提醒。随后定下手机推送 Web Push 与 APNs 两条都留、文案要短，我开始接入 APNs。

## 2026-11-05 15:20 → 2026-11-07 10:30 · #50–#65 · S0005
Topics:
- #50–#52 中文分词选 bigram 而非 jieba，用户确认 · jieba, bigram, FTS5, C 扩展
- #53–#55 Apple 开发者账号续期提醒触发，用户已续好 · Apple 开发者账号, 2026-11-06
- #56–#58 digest 写手用 Sonnet，评测答题用 Haiku · Sonnet, Haiku, FABLES, digest 评测
- #59–#60 查询 foo race 修复的 commit，已合进 main · 9f3e2a1c, ducter/fix-race, foo race, main
- #61–#63 epoch 合并策略定为超过 16 段合并最老 8 段，评测后再调 · epoch, 16, 8, 不重新总结
- #64–#65 用户下周去上海出差，期间只推需要决定的事 · 上海, 周二到周四, 出差, 推送
Decisions:
- D-9 digest 写手用 Sonnet；评测里回答问题的用 Haiku (why: 便宜模型摘要不忠实比例高、机械审计查不出改写错误；评测答题用 Haiku 省钱) #58
- D-10 epoch 合并：单独的段超过 16 个时，把最老的 8 个直接拼成一个 epoch，不重新总结；看完评测再调 (why: 研究里的建议；先按此值起步) #63
- D-11 出差期间（下周二到周四，上海）只推真要用户决定的事 (why: 用户出差，减少打扰) #65
Changed (old → new): (none)
The user's own words:
- #58 「先用 Sonnet 写 digest，评测里回答问题的用 Haiku，省钱。」
- #63 「先按 16 和 8，看完评测再调。」
- #52 「bigram 吧。」
- #64 「我下周去上海出差，周二到周四三天。」
Obligations:
- − O-5 settled #53
Tasks at the end of this part: (none)
In short: 这一段确认了中文分词用 bigram（与 D-1 一致）、digest 写手用 Sonnet 且评测答题用 Haiku、epoch 按 16/8 合并待评测后再调。Apple 开发者账号已续好，用户告知下周二到周四在上海出差，期间只推需要决定的事。
```
